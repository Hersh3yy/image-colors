import { describe, it, expect } from 'vitest'
import chroma from 'chroma-js'
import { matchColors, legacyProblematicRule, marginProblematicRule } from '@/color/match'
import { findClosestReferenceColor, referenceListSize } from '@/color/reference'
import { css32 } from '@/color/parentSets/css32'

const analyzed = [{ color: '#F5F5F5', percentage: 60 }, { color: '#1A2A6C', percentage: 30 }, { color: '#8B5A2B', percentage: 10 }]

describe('matchColors', () => {
  it('keeps the shape the UI and saved presets use, and adds id, margin and alternatives', () => {
    const { colors, problematicMatches, averageConfidence, parentSet, comparer } = matchColors(analyzed, css32)
    expect(colors).toHaveLength(3)
    expect(colors[0]).toMatchObject({ color: '#F5F5F5', percentage: 60 })
    expect(colors[0].pantone).toEqual(expect.objectContaining({ name: expect.any(String), code: expect.any(String), hex: expect.stringMatching(/^#/), distance: expect.any(Number), confidence: expect.any(Number) }))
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
    const { colors, parentSet } = matchColors(analyzed, [])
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

describe('matchColors with another Comparer', () => {
  it('uses the comparer it is asked for and stamps the result with it', () => {
    const { comparer, colors } = matchColors(analyzed, css32, { comparerId: 'oklab' })
    expect(comparer).toEqual({ id: 'oklab', version: 1 })
    expect(colors[0].parent.id).toBe('white')
  })

  it('hands judgements to a comparer that uses them: a near-tie settled by people is not listed for review', () => {
    const set = [{ name: 'Light', hex: '#C0C0C0' }, { name: 'Dark', hex: '#404040' }]
    const grey = [{ color: '#787878', percentage: 100 }] // Dark by 2.5 ΔE
    const plain = matchColors(grey, set, { problematic: { maxDistance: 100, minMargin: 3 } })
    expect(plain.colors[0].parent).toMatchObject({ id: 'dark', problematic: true, reasons: ['margin'] })
    const judged = matchColors(grey, set, {
      comparerId: 'deltaE2000+judgements',
      comparerOptions: { judgements: [{ hex: '#797979', parentId: 'light' }, { hex: '#777777', parentId: 'light' }] },
      problematic: { maxDistance: 100, minMargin: 3 },
    })
    expect(judged.comparer).toEqual({ id: 'deltaE2000+judgements', version: 1 })
    expect(judged.colors[0].parent).toMatchObject({ id: 'light', decidedBy: 'judgements', problematic: false })
    expect(judged.problematicMatches).toEqual([])
  })
})

describe('reference list', () => {
  it('names a colour from the shipped reference list by ΔE₀₀', () => {
    expect(referenceListSize()).toBe(2310)
    const { color, distance } = findClosestReferenceColor('#F3ECE0')
    expect(color.name).toBe('egret')
    expect(distance).toBeCloseTo(0, 5)
  })
})
