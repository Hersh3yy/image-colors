import { describe, it, expect } from 'vitest'
import { evaluateComparer, interRaterAgreement, compareComparers } from '@/color/evaluate'
import { createComparer } from '@/color/comparers'
import { css32 } from '@/color/parentSets/css32'

const de = createComparer('deltaE2000', css32)
const ok = createComparer('oklab', css32)

describe('evaluateComparer', () => {
  it('counts top-1 and top-3 agreement and fills the confusion table', () => {
    const judgements = [
      { hex: '#FFFFFF', parentId: 'white', participant: 'a' },
      { hex: '#000000', parentId: 'black', participant: 'a' },
      { hex: '#FF0000', parentId: 'dark-red', participant: 'a' }, // the comparer says red
    ]
    const r = evaluateComparer(de, judgements)
    expect(r.n).toBe(3)
    expect(r.agreement).toBeCloseTo(2 / 3, 3)
    expect(r.confusion['dark-red'].red).toBe(1)
    expect(r.perParent.white.agreement).toBe(1)
    expect(evaluateComparer(de, []).agreement).toBeNull()
  })
})

describe('interRaterAgreement', () => {
  it('pairs judgements on the same colour by different people', () => {
    const judgements = [
      { hex: '#808080', parentId: 'gray', participant: 'a' },
      { hex: '#808080', parentId: 'gray', participant: 'b' },
      { hex: '#808080', parentId: 'silver', participant: 'c' },
      { hex: '#808080', parentId: 'gray', participant: 'a' }, // same person twice: not a pair with themselves
    ]
    const r = interRaterAgreement(judgements)
    expect(r.pairs).toBe(5)
    expect(r.agreement).toBeCloseTo(2 / 5, 3) // (a,b) and (b,a) agree; (a,c), (b,c), (c,a) do not
  })
})

describe('compareComparers', () => {
  it('reports disagreement with the baseline, mean distance and near-tie share', () => {
    const hexes = ['#F5F5F5', '#1A2A6C', '#8B5A2B', '#808080', '#C03030']
    const [base, other] = compareComparers([de, ok], hexes)
    expect(base.disagreementWithBaseline).toBe(0)
    expect(other.comparer.id).toBe('oklab')
    expect(other.n).toBe(5)
    expect(other.nearTieShare).toBeGreaterThanOrEqual(0)
  })
})
