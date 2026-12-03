import { describe, it, expect } from 'vitest'
import chroma from 'chroma-js'
import { analyzePixels, settingsToAnalysisOptions, REPRODUCIBLE_SEED, human32 } from 'image-colors-core'

// The synthetic painting: 60 % navy, 30 % ochre, 10 % off-white.
const PAINTING = [['#141E5A', 600], ['#C89628', 300], ['#F5F5F0', 100]]
const pixels = PAINTING.flatMap(([hex, n]) => Array(n).fill(chroma(hex).rgb()))
const referenceColors = [
  { pantone: 'T-001', name: 'paper', hex: 'f3ece0' },
  { pantone: 'T-002', name: 'ink', hex: '1b2a6b' },
  { pantone: 'T-003', name: 'honey', hex: 'c9952a' },
]
const settings = { k: 3, reproducibleRuns: true }

describe('settingsToAnalysisOptions', () => {
  it('fills in the defaults, keeps what is given and turns reproducibleRuns into the fixed seed', () => {
    expect(settingsToAnalysisOptions()).toEqual({ sampleSize: 10000, k: 13, maxImageSize: 800, maxIterations: 30, maxParentDistance: 15, minParentMargin: 2, comparerId: 'deltaE2000', learnFromCorrections: false })
    expect(settingsToAnalysisOptions({ k: 5, minParentMargin: 0, reproducibleRuns: true })).toMatchObject({ k: 5, minParentMargin: 0, seed: REPRODUCIBLE_SEED })
    expect(settingsToAnalysisOptions({ comparerId: 'not-registered' }).comparerId).toBe('deltaE2000')
  })
})

describe('analyzePixels: extract and match in one call', () => {
  it('returns the Processed Image result: colours with their share, a reference name and a parent', async () => {
    const result = await analyzePixels(pixels, { parentSet: human32, referenceColors }, settings)

    expect(result.colors.map((c) => [c.color, c.percentage])).toEqual([['#141E5A', 60], ['#C89628', 30], ['#F5F5F0', 10]])
    expect(result.colors.map((c) => c.pantone.name)).toEqual(['ink', 'honey', 'paper'])
    expect(result.colors.map((c) => c.parent.id)).toEqual(['navy', 'gold', 'white'])
    expect(result.colors[1].parent.alternatives.slice(0, 2).map((a) => a.parentId)).toEqual(['gold', 'tan'])
    expect(result.analysisSettings).toEqual({
      colorSpace: 'lab', distanceMethod: 'deltaE', sampleSize: 10000, k: 3, maxImageSize: 800, maxIterations: 30,
      maxParentDistance: 15, minParentMargin: 2, comparerId: 'deltaE2000', learnFromCorrections: false,
      reproducibleRuns: true, seed: REPRODUCIBLE_SEED,
    })
    expect(result.metadata).toMatchObject({ parentSet: { id: 'human-32', version: 1 }, comparer: { id: 'deltaE2000', version: 1 } })
    expect(result.metadata.problematicMatches.map((m) => m.color)).toEqual(['#C89628']) // gold or tan: a near-tie
    expect(new Date(result.metadata.timestamp).toISOString()).toBe(result.metadata.timestamp)
  })

  it('takes RGBA image data too, and the legacy [{ name, hex }] parent list', async () => {
    const rgba = { data: Uint8ClampedArray.from(pixels.flatMap((p) => [...p, 255])), width: 1000, height: 1 }
    const result = await analyzePixels(rgba, { parentSet: [{ name: 'Dark', hex: '#101040' }, { name: 'Light', hex: '#F0F0F0' }, { name: 'Warm', hex: '#C09030' }] }, settings)
    expect(result.colors.map((c) => c.parent.name)).toEqual(['Dark', 'Warm', 'Light'])
    expect(result.metadata.parentSet).toEqual({ id: 'local', version: 0 })
  })

  it('every list is optional: without parents colours are only extracted and named, without a reference list only grouped', async () => {
    const bare = await analyzePixels(pixels, {}, settings)
    expect(bare.colors).toHaveLength(3)
    expect(bare.colors[0]).toMatchObject({ color: '#141E5A', percentage: 60, pantone: { name: null, code: null }, parent: { id: null, name: null } })
    expect(bare.metadata).toMatchObject({ parentSet: null, comparer: null, problematicMatches: [] })
  })

  it('learns from corrections only when the settings say so', async () => {
    const judgements = [{ hex: '#C89628', parentId: 'tan' }]
    const lists = { parentSet: human32, referenceColors, judgements }
    const off = await analyzePixels(pixels, lists, settings)
    const on = await analyzePixels(pixels, lists, { ...settings, learnFromCorrections: true })
    expect(off.colors[1].parent).toMatchObject({ id: 'gold' })
    expect(on.colors[1].parent).toMatchObject({ id: 'tan', decidedBy: 'judgements', problematic: false })
    expect(on.metadata.comparer).toEqual({ id: 'deltaE2000+corrections', version: 1 })
    expect(on.analysisSettings.learnFromCorrections).toBe(true)
  })

  it('runtime options change how it runs, not what it finds', async () => {
    const messages = []
    const now = () => new Date('2026-12-03T10:00:00.000Z')
    const plain = await analyzePixels(pixels, { parentSet: human32 }, settings, { now })
    const paused = await analyzePixels(pixels, { parentSet: human32 }, settings, { now, yieldToUi: true, logger: { log: (m) => messages.push(m) } })
    expect(paused).toEqual(plain)
    expect(plain.metadata.timestamp).toBe('2026-12-03T10:00:00.000Z')
    expect(messages).toEqual(['k-means done', 'Image analysis complete'])
  })
})
