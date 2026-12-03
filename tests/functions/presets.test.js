import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const auth = require('../../netlify/functions/shared/auth.js')
const { handler } = require('../../netlify/functions/presets/presets.js')

const env = { ...process.env }
const loggedIn = (extra = {}) => ({ headers: { host: 'localhost:8899', cookie: `ic_session=${auth.createSessionToken()}` }, ...extra })
const message = (response) => JSON.parse(response.body).message

describe('presets function', () => {
  beforeEach(() => { process.env.APP_PASSWORD = 'correct horse'; process.env.APP_SESSION_SECRET = 'a-secret-of-sixteen+chars' })
  afterEach(() => { process.env = { ...env } })

  it('runs on VAMS only: without CMS_SOURCE=vams it says so instead of reading or writing somewhere else', async () => {
    delete process.env.CMS_SOURCE
    for (const httpMethod of ['GET', 'POST', 'PUT', 'DELETE']) {
      const response = await handler(loggedIn({ httpMethod, path: '/.netlify/functions/presets/abc', body: '{}', queryStringParameters: { presetId: 'abc' } }))
      expect(response.statusCode).toBe(501)
      expect(message(response)).toBe('Presets need CMS_SOURCE=vams')
    }
  })

  it('refuses a request it cannot act on before anything is sent to VAMS', async () => {
    process.env.CMS_SOURCE = 'vams'
    const noName = await handler(loggedIn({ httpMethod: 'POST', body: JSON.stringify({ data: { processed_images: [] } }) }))
    expect([noName.statusCode, message(noName)]).toEqual([400, 'A preset needs a name'])
    const noId = await handler(loggedIn({ httpMethod: 'PUT', path: '/.netlify/functions/presets', body: JSON.stringify({ data: { Name: 'Room' } }) }))
    expect(noId.statusCode).toBe(400)
    const noDeleteId = await handler(loggedIn({ httpMethod: 'DELETE', queryStringParameters: {} }))
    expect([noDeleteId.statusCode, message(noDeleteId)]).toEqual([400, 'Which preset? Pass presetId'])
    expect((await handler(loggedIn({ httpMethod: 'PATCH' }))).statusCode).toBe(405)
  })

  it('still needs a session first', async () => {
    process.env.CMS_SOURCE = 'vams'
    expect((await handler({ httpMethod: 'GET', headers: {} })).statusCode).toBe(401)
  })
})
