import { describe, it, expect } from 'vitest'
import chroma from 'chroma-js'
import { createComparer, listComparers, DEFAULT_COMPARER_ID } from '@/color/comparers'
import { css32 } from '@/color/parentSets/css32'

describe('comparers', () => {
  it('registers ΔE₀₀ (default), OKLab and the judgement-aware comparer', () => {
    expect(DEFAULT_COMPARER_ID).toBe('deltaE2000')
    expect(listComparers().map((c) => c.id).sort()).toEqual(['deltaE2000', 'deltaE2000+judgements', 'oklab'])
    expect(() => createComparer('nope', css32)).toThrow(/Unknown comparer/)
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

  it('oklab ranks ascending and carries the set it was built for', () => {
    const comparer = createComparer('oklab', css32)
    const ranked = comparer.rank('#FFFFFF')
    expect(ranked[0].parentId).toBe('white')
    expect(ranked[0].distance).toBe(0)
    expect(comparer).toMatchObject({ id: 'oklab', parentSetId: 'css-32', parentSetVersion: 0 })
  })
})
