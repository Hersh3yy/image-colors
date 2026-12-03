import { describe, it, expect } from 'vitest'
import chroma from 'chroma-js'
import { createComparer, listComparers, registerComparer, isComparerId, buildEvaluationReport, DEFAULT_COMPARER_ID, css32 } from 'image-colors-core'

describe('comparers', () => {
  it('registers one metric, CIEDE2000, as the default', () => {
    expect(DEFAULT_COMPARER_ID).toBe('deltaE2000')
    expect(listComparers()).toEqual([{ id: 'deltaE2000', version: 1, label: 'CIEDE2000 nearest prototype' }])
    expect(() => createComparer('oklab', css32)).toThrow(/Unknown comparer/)
    expect(() => createComparer('deltaE2000', { parents: [] })).toThrow()
  })

  it('deltaE2000 ranks every parent best-first, exactly as a brute-force chroma.deltaE would', () => {
    const comparer = createComparer('deltaE2000', css32)
    for (const hex of ['#F5F5F5', '#111111', '#1A2A6C', '#808080', '#8B5A2B']) {
      const ranked = comparer.rank(hex)
      expect(ranked).toHaveLength(32)
      const brute = css32.parents.map((p) => ({ id: p.id, d: chroma.deltaE(hex, p.hex) })).sort((a, b) => a.d - b.d)
      expect(ranked[0].parentId).toBe(brute[0].id)
      expect(ranked[0].distance).toBeCloseTo(brute[0].d, 10)
      expect(ranked.every((r, i) => i === 0 || r.distance >= ranked[i - 1].distance)).toBe(true)
    }
  })
})

// Last in this file: the registry is shared, so what is registered here stays registered.
describe('registerComparer', () => {
  // A dummy metric: plain Euclidean distance in RGB.
  const rgbDistance = (a, b) => Math.hypot(...chroma(a).rgb().map((v, i) => v - chroma(b).rgb()[i]))
  const createRgbComparer = (parentSet) => ({
    id: 'rgb', version: 1, label: 'RGB nearest prototype',
    rank: (hex) => parentSet.parents
      .map((p) => ({ parentId: p.id, name: p.name, hex: p.hex, distance: rgbDistance(hex, p.hex) }))
      .sort((a, b) => a.distance - b.distance),
  })

  it('adds a metric an app brings along, and it is then picked by id like the built-in one', () => {
    expect(isComparerId('rgb')).toBe(false)
    expect(registerComparer({ id: 'rgb', label: 'RGB nearest prototype' }, createRgbComparer)).toEqual({ id: 'rgb', version: 1, label: 'RGB nearest prototype' })
    expect(isComparerId('rgb')).toBe(true)
    expect(listComparers().map((c) => c.id)).toEqual(['deltaE2000', 'rgb'])
    expect(DEFAULT_COMPARER_ID).toBe('deltaE2000')
    expect(createComparer('rgb', css32).rank('#FE0000')[0].parentId).toBe('red')
  })

  it('the corrections Decorator wraps a registered metric too, unless the metric uses judgements itself', () => {
    const judgements = [{ hex: '#FE0000', parentId: 'dark-red' }]
    expect(createComparer('rgb', css32, { judgements }).id).toBe('rgb+corrections')

    let received = null
    registerComparer({ id: 'rgb+own-judgements', usesJudgements: true }, (parentSet, options) => {
      received = options
      return createRgbComparer(parentSet)
    })
    expect(createComparer('rgb+own-judgements', css32, { judgements }).id).toBe('rgb')
    expect(received.judgements).toBe(judgements)
    expect(listComparers().find((c) => c.id === 'rgb+own-judgements')).toMatchObject({ usesJudgements: true, label: 'rgb+own-judgements' })
  })

  it('refuses a taken id, a missing id and a missing factory', () => {
    expect(() => registerComparer({ id: 'deltaE2000' }, createRgbComparer)).toThrow(/already registered/)
    expect(() => registerComparer({}, createRgbComparer)).toThrow(/needs an id/)
    expect(() => registerComparer({ id: 'nothing' })).toThrow(/create/)
  })

  it('the evaluation report scores registered metrics: plain and learning for a metric, held out only for one that uses judgements', () => {
    const judgements = [{ hex: '#FE0000', parentId: 'red' }, { hex: '#000081', parentId: 'navy' }]
    const report = buildEvaluationReport({ parentSet: css32, judgements, hexes: ['#FE0000', '#123456'] })
    expect(report.rows.map((r) => [r.id, r.heldOut])).toEqual([
      ['deltaE2000', false], ['deltaE2000+corrections', true],
      ['rgb', false], ['rgb+corrections', true],
      ['rgb+own-judgements', true],
    ])
    expect(report.onScreen).toHaveLength(5)
  })
})
