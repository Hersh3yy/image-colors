import { describe, it, expect } from 'vitest'
import chroma from 'chroma-js'
import {
  matchColors,
  legacyProblematicRule,
  marginProblematicRule,
  findClosestReferenceColor,
  createReferenceIndex,
  css32,
} from 'image-colors-core'

// A made-up reference list in the format the apps hand in: { pantone, name, hex }.
const referenceColors = [
  { pantone: 'T-001', name: 'paper', hex: 'f3ece0' },
  { pantone: 'T-002', name: 'ink', hex: '#1b2a6b' },
  { pantone: 'T-003', name: 'bark', hex: '8a5a2c' },
  { pantone: 'T-004', name: 'moss', hex: '5c7a3a' },
  { pantone: 'T-005', name: 'brick', hex: 'a8452e' },
]

const analyzed = [{ color: '#F5F5F5', percentage: 60 }, { color: '#1A2A6C', percentage: 30 }, { color: '#8B5A2B', percentage: 10 }]

describe('matchColors', () => {
  it('keeps the shape the UI and saved presets use, and adds id, margin and alternatives', () => {
    const { colors, problematicMatches, averageConfidence, parentSet, comparer } = matchColors(analyzed, css32, { referenceColors })
    expect(colors).toHaveLength(3)
    expect(colors[0]).toMatchObject({ color: '#F5F5F5', percentage: 60 })
    expect(colors[0].pantone).toEqual(expect.objectContaining({ name: expect.any(String), code: expect.any(String), hex: expect.stringMatching(/^#/), distance: expect.any(Number), confidence: expect.any(Number) }))
    expect(colors[0].pantone).toMatchObject({ name: 'paper', code: 'T-001', hex: '#f3ece0' })
    expect(colors[1].pantone).toMatchObject({ name: 'ink', code: 'T-002', hex: '#1b2a6b' })
    expect(colors[0].parent).toMatchObject({ id: 'white', name: 'White', hex: '#FFFFFF' })
    expect(colors[0].parent.alternatives).toHaveLength(3)
    expect(typeof colors[0].parent.margin).toBe('number')
    expect(Array.isArray(problematicMatches)).toBe(true)
    expect(typeof averageConfidence).toBe('number')
    expect(parentSet).toEqual({ id: 'css-32', version: 0 })
    expect(comparer).toEqual({ id: 'deltaE2000', version: 1 })
  })

  it('accepts the legacy [{ name, hex }] list and reports the plain ΔE₀₀ to the chosen parent', () => {
    const parents = [{ name: 'White', hex: '#FFFFFF' }, { name: 'Navy', hex: '#000080' }]
    const { colors } = matchColors(analyzed, parents)
    expect(colors[1].parent.name).toBe('Navy')
    expect(colors[1].parent.distance).toBeCloseTo(chroma.deltaE('#1A2A6C', '#000080'), 10)
  })

  it('without parents every colour still gets its reference name and an empty parent', () => {
    const { colors, parentSet } = matchColors(analyzed, [], { referenceColors })
    expect(colors[0].parent).toMatchObject({ id: null, name: null, confidence: 0 })
    expect(colors[0].pantone.name).toBeTruthy()
    expect(parentSet).toBeNull()
  })

  it('problematic rules: distance-and-margin by default, legacy confidence threshold on request', () => {
    const byDefault = matchColors(analyzed, css32, { problematic: { maxDistance: 1, minMargin: 0 } })
    expect(byDefault.problematicMatches.length).toBe(byDefault.colors.filter((c) => c.parent.problematic).length)
    const legacy = matchColors(analyzed, css32, { isProblematic: legacyProblematicRule(99) })
    expect(legacy.problematicMatches).toHaveLength(3)
    const margin = matchColors(analyzed, css32, { problematic: { maxDistance: 1, minMargin: 0 }, isProblematic: marginProblematicRule() })
    expect(margin.problematicMatches.length).toBeGreaterThan(0)
    expect(margin.problematicMatches.every((m) => m.parent.reasons.includes('distance'))).toBe(true)
  })
})

describe('matchColors learning from corrections', () => {
  it('hands the corrections to the comparer: a near-tie the person already settled is not listed for review', () => {
    const set = [{ name: 'Light', hex: '#C0C0C0' }, { name: 'Dark', hex: '#404040' }]
    const grey = [{ color: '#787878', percentage: 100 }] // Dark by 2.5 ΔE
    const plain = matchColors(grey, set, { problematic: { maxDistance: 100, minMargin: 3 } })
    expect(plain.colors[0].parent).toMatchObject({ id: 'dark', problematic: true, reasons: ['margin'] })
    const learning = matchColors(grey, set, {
      comparerOptions: { judgements: [{ hex: '#797979', parentId: 'light' }, { hex: '#777777', parentId: 'light' }] },
      problematic: { maxDistance: 100, minMargin: 3 },
    })
    expect(learning.comparer).toEqual({ id: 'deltaE2000+corrections', version: 1 })
    expect(learning.colors[0].parent).toMatchObject({ id: 'light', decidedBy: 'judgements', problematic: false })
    expect(learning.problematicMatches).toEqual([])
  })
})

describe('reference list', () => {
  it('names a colour from the list it is handed, by ΔE₀₀, with or without a # on the hex', () => {
    const index = createReferenceIndex(referenceColors)
    expect(index.size).toBe(5)
    const { color, distance, confidence } = findClosestReferenceColor('#F3ECE0', index)
    expect(color).toEqual({ pantone: 'T-001', name: 'paper', hex: 'f3ece0' })
    expect(distance).toBeCloseTo(0, 5)
    expect(confidence).toBe(100)
    expect(findClosestReferenceColor('#1A2A6C', referenceColors).color.name).toBe('ink') // a plain list works too
    expect(index.hexes()).toContain('#1B2A6B')
  })

  it('prepares a list once, and leaves out entries it cannot read instead of throwing', () => {
    expect(createReferenceIndex(referenceColors)).toBe(createReferenceIndex(referenceColors))
    const index = createReferenceIndex([{ name: 'ok', hex: '112233' }, { name: 'no hex' }, { name: 'not a colour', hex: 'zzzzzz' }, null])
    expect(index).toMatchObject({ size: 1, skipped: 3 })
    expect(() => createReferenceIndex('not a list')).toThrow(/reference list/)
  })

  it('another list in the same format takes its place', () => {
    const other = [{ name: 'night', hex: '#101830', pantone: 'X-9' }]
    const { colors } = matchColors(analyzed, css32, { referenceColors: other })
    expect(colors.every((c) => c.pantone.name === 'night' && c.pantone.code === 'X-9')).toBe(true)
  })

  it('without a list the pantone field stays empty and the parent match is unaffected', () => {
    expect(findClosestReferenceColor('#F3ECE0')).toEqual({ color: null, distance: Infinity, confidence: 0 })
    const { colors } = matchColors(analyzed, css32)
    expect(colors[0].pantone).toEqual({ name: null, code: null, hex: '#F5F5F5', distance: Infinity, confidence: 0 })
    expect(colors[0].parent).toMatchObject({ id: 'white', name: 'White' })
  })
})
