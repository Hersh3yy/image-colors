import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const auth = require('../../netlify/functions/shared/auth.js')
const { handler } = require('../../netlify/functions/auth/auth.js')
const { handler: presets } = require('../../netlify/functions/presets/presets.js')
const { handler: upload } = require('../../netlify/functions/upload/upload.js')
const { detectImageType, safeName, planUpload, MAX_BYTES } = require('../../netlify/functions/upload/uploadRules.js')

const env = { ...process.env }
const withCookie = (cookie, extra = {}) => ({ headers: { host: 'localhost:8899', cookie }, ...extra })
const cookieFrom = (response) => response.headers['Set-Cookie'].split(';')[0]

describe('login', () => {
  beforeEach(() => { process.env.APP_PASSWORD = 'correct horse'; process.env.APP_SESSION_SECRET = 'a-secret-of-sixteen+chars'; delete process.env.CMS_SOURCE })
  afterEach(() => { process.env = { ...env } })

  it('a right password sets an HttpOnly, SameSite session cookie that the functions accept', async () => {
    const bad = await handler({ httpMethod: 'POST', headers: { host: 'localhost:8899' }, body: JSON.stringify({ password: 'nope' }) })
    expect(bad.statusCode).toBe(401)
    expect(bad.headers['Set-Cookie']).toBeUndefined()

    const ok = await handler({ httpMethod: 'POST', headers: { host: 'localhost:8899' }, body: JSON.stringify({ password: 'correct horse' }) })
    expect(ok.statusCode).toBe(200)
    expect(ok.headers['Set-Cookie']).toMatch(/^ic_session=.+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+$/) // no Secure on localhost
    const cookie = cookieFrom(ok)
    expect(JSON.parse((await handler({ httpMethod: 'GET', ...withCookie(cookie) })).body)).toEqual({ authenticated: true, configured: true })

    const onSite = await handler({ httpMethod: 'POST', headers: { host: 'image-colors.netlify.app' }, body: JSON.stringify({ password: 'correct horse' }) })
    expect(onSite.headers['Set-Cookie']).toMatch(/; Secure$/)
  })

  it('a forged, tampered or expired cookie is refused, and logging out clears it', async () => {
    const token = auth.createSessionToken()
    expect(auth.verifySessionToken(token)).toBe(true)
    const [payload] = token.split('.')
    expect(auth.verifySessionToken(`${payload}.forged`)).toBe(false)
    expect(auth.verifySessionToken(auth.createSessionToken(Date.now() - (auth.MAX_AGE_SECONDS + 10) * 1000))).toBe(false)
    process.env.APP_SESSION_SECRET = 'another-secret-sixteen+'
    expect(auth.verifySessionToken(token)).toBe(false) // rotating the secret logs everyone out
    const out = await handler({ httpMethod: 'DELETE', headers: { host: 'localhost' } })
    expect(out.headers['Set-Cookie']).toMatch(/^ic_session=; .*Max-Age=0/)
  })

  it('without a session the data functions answer 401, and without configuration 500 — the old ?access token opens nothing', async () => {
    process.env.PRESET_ACCESS_TOKEN = 'old'
    const noSession = await presets({ httpMethod: 'GET', headers: {}, queryStringParameters: { access: 'old' } })
    expect(noSession.statusCode).toBe(401)
    const uploadNoSession = await upload({ httpMethod: 'POST', headers: {}, queryStringParameters: { access: 'old' } })
    expect(uploadNoSession.statusCode).toBe(401)
    delete process.env.APP_PASSWORD
    expect((await presets({ httpMethod: 'GET', headers: {} })).statusCode).toBe(500)
  })
})

describe('upload rules', () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)])
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)])
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(16)])
  const html = Buffer.from('<html><script>alert(1)</script></html>')

  it('recognises images by their bytes, not their claimed type', () => {
    expect(detectImageType(png)).toEqual({ type: 'image/png', ext: 'png' })
    expect(detectImageType(jpg)).toEqual({ type: 'image/jpeg', ext: 'jpg' })
    expect(detectImageType(webp)).toEqual({ type: 'image/webp', ext: 'webp' })
    expect(detectImageType(html)).toBeNull()
  })

  it('makes names safe for a storage key', () => {
    expect(safeName('../../etc/Passwd Ünïcode!!.JPG')).toBe('passwd-unicode-.jpg')
    expect(safeName('')).toBe('file')
    expect(safeName('a'.repeat(200))).toHaveLength(80)
  })

  it('stores an image under a clean key with its real type, and refuses anything else', () => {
    expect(planUpload({ file: png, filename: 'My Painting.html', folder: 'Room 1/../x' }, 1000)).toEqual({ ok: true, key: 'image-colors/x/1000-my-painting.png', contentType: 'image/png' })
    expect(planUpload({ file: html, filename: 'evil.png' })).toMatchObject({ ok: false, statusCode: 415 })
    expect(planUpload({ file: Buffer.alloc(0) })).toMatchObject({ ok: false, statusCode: 400 })
    expect(planUpload({ file: Buffer.concat([png, Buffer.alloc(MAX_BYTES)]) })).toMatchObject({ ok: false, statusCode: 413 })
  })
})
