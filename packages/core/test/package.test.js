// The package is reachable by its name, the way the apps import it, and each
// entry point carries what it says.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const sources = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.js') ? [join(dir, e.name)] : [])

describe('image-colors-core entry points', () => {
  it('loads by name in plain Node', async () => {
    const core = await import('image-colors-core')
    expect(Object.keys(core).length).toBeGreaterThan(0)
  })

  it('/match is everything about matching', async () => {
    const match = await import('image-colors-core/match')
    for (const name of ['matchColors', 'createComparer', 'registerComparer', 'createParentSet', 'createReferenceIndex', 'rematchImage', 'buildEvaluationReport', 'human32'])
      expect(match[name], name).toBeDefined()
  })

  it('/extract, /play and /browser carry their own part; /browser loads in Node because it only touches the DOM when called', async () => {
    const extract = await import('image-colors-core/extract')
    const play = await import('image-colors-core/play')
    const browser = await import('image-colors-core/browser')
    expect(Object.keys(extract)).toEqual(expect.arrayContaining(['extractColors', 'rgbToLab', 'performKMeans']))
    expect(Object.keys(play)).toEqual(expect.arrayContaining(['buildPlayPool', 'drawFromPool', 'playTiles']))
    expect(Object.keys(browser).sort()).toEqual(['analyzeBlob', 'blobToPixels'])
    const core = await import('image-colors-core')
    expect(core.analyzePixels).toBeTypeOf('function')
    expect(core.blobToPixels).toBeUndefined() // the main entry stays free of browser code
  })

  it('ships no reference list: the app hands one in, and any list in the same shape works', async () => {
    const core = await import('image-colors-core')
    expect(core.REFERENCE_COLORS).toBeUndefined()

    const list = [
      { pantone: 'X-01', name: 'made-up cream', hex: 'f3ece0' },
      { pantone: 'X-02', name: 'made-up navy', hex: '141e5a' },
    ]
    const index = core.createReferenceIndex(list)
    expect(index).toMatchObject({ size: 2, skipped: 0 })
    expect(core.findClosestReferenceColor('#F3ECE0', index)).toMatchObject({ color: { name: 'made-up cream', pantone: 'X-01' }, distance: 0 })
  })

  it('stands alone: its source imports only itself, chroma-js and ml-kmeans, and carries no app or client data', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    expect(Object.keys(pkg.exports)).not.toContain('./reference-list')
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['chroma-js', 'ml-kmeans'])
    for (const file of sources(join(root, 'src'))) {
      const text = readFileSync(file, 'utf8')
      for (const [, spec] of text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g))
        expect(spec.startsWith('./') || spec.startsWith('../') || ['chroma-js', 'ml-kmeans'].includes(spec), `${file}: ${spec}`).toBe(true)
      expect(text, file).not.toMatch(/digitaloceanspaces|bengijzel|itamar|gilboa|pantone:\s*["']\d{2}-\d{4}/i)
    }
  })
})
