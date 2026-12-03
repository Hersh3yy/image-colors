// The golden test: one fixed image through the whole pipeline, and the exact
// result it must give. It freezes the result shape the apps show and VAMS
// stores — renaming or dropping a field, or changing what the pipeline finds,
// turns this red. Everything in it is made up: no painting, no client data.
//
// When a change to the result is meant, regenerate the expected file and
// review its diff like code:  UPDATE_GOLDEN=1 npm test --prefix packages/core
import { describe, it, expect } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { analyzePixels, human32 } from 'image-colors-core'

const EXPECTED_FILE = fileURLToPath(new URL('./golden/expected.json', import.meta.url))

// A 40 × 32 "painting": five noisy colour fields and a see-through strip.
const FIELDS = [
  { rgb: [20, 30, 90], pixels: 480 },    // navy
  { rgb: [200, 150, 40], pixels: 300 },  // ochre: a near-tie between Gold and Tan
  { rgb: [245, 245, 240], pixels: 180 }, // off-white
  { rgb: [168, 69, 46], pixels: 144 },   // brick
  { rgb: [110, 130, 105], pixels: 96 },  // grey-green
]
const TRANSPARENT_PIXELS = 80
const WIDTH = 40, HEIGHT = 32

const fixture = () => {
  let seed = 20261203
  const noise = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return Math.round((seed / 4294967296 - 0.5) * 12) }
  const clamp = (v) => Math.max(0, Math.min(255, v))
  const data = []
  for (const { rgb, pixels } of FIELDS)
    for (let i = 0; i < pixels; i++) data.push(...rgb.map((c) => clamp(c + noise())), 255)
  for (let i = 0; i < TRANSPARENT_PIXELS; i++) data.push(255, 0, 255, 0) // must not become a colour
  return { data: Uint8ClampedArray.from(data), width: WIDTH, height: HEIGHT }
}

const referenceColors = [
  { pantone: 'G-001', name: 'paper', hex: 'f3ece0' },
  { pantone: 'G-002', name: 'ink', hex: '1b2a6b' },
  { pantone: 'G-003', name: 'honey', hex: 'c9952a' },
  { pantone: 'G-004', name: 'brick', hex: 'a8452e' },
  { pantone: 'G-005', name: 'lichen', hex: '6e8269' },
]

// Two corrections: one settles the ochre near-tie for Tan, one agrees with the metric.
const judgements = [
  { hex: '#C89628', parentId: 'tan' },
  { hex: '#141E5A', parentId: 'navy' },
]

const settings = { k: 5, sampleSize: 10000, maxIterations: 30, maxParentDistance: 15, minParentMargin: 2, reproducibleRuns: true, learnFromCorrections: true }

// Compared to six decimals: the result must be the same on every machine, and
// the last bits of a cube root are not.
const rounded = (value) => JSON.parse(JSON.stringify(value, (key, v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)))

describe('golden: the fixed image gives exactly the frozen result', () => {
  it('matches test/golden/expected.json field for field', async () => {
    expect(fixture().data.length).toBe(WIDTH * HEIGHT * 4)
    const result = await analyzePixels(fixture(), { parentSet: human32, referenceColors, judgements }, settings, { now: () => new Date('2026-12-03T12:00:00.000Z') })
    const actual = rounded(result)

    if (process.env.UPDATE_GOLDEN) writeFileSync(EXPECTED_FILE, `${JSON.stringify(actual, null, 2)}\n`)
    const expected = JSON.parse(readFileSync(EXPECTED_FILE, 'utf8'))
    expect(actual).toStrictEqual(expected)
  })

  it('the frozen result is what a person would expect from the image', () => {
    const { colors, metadata } = JSON.parse(readFileSync(EXPECTED_FILE, 'utf8'))
    expect(colors.map((c) => [c.pantone.name, c.parent.id, c.percentage])).toEqual([
      ['ink', 'navy', 40], ['honey', 'tan', 25], ['paper', 'white', 15], ['brick', expect.any(String), 12], ['lichen', expect.any(String), 8],
    ])
    expect(colors[1].parent.decidedBy).toBe('judgements') // the correction settled the near-tie
    expect(metadata.comparer).toEqual({ id: 'deltaE2000+corrections', version: 1 })
    expect(metadata.parentSet).toEqual({ id: 'human-32', version: 1 })
  })
})
