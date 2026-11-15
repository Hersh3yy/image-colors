import { describe, it, expect } from 'vitest'
import { evaluateComparer, interRaterAgreement, compareComparers, buildEvaluationReport, margin95 } from '@/color/evaluate'
import { createComparer } from '@/color/comparers'
import { css32 } from '@/color/parentSets/css32'

const de = createComparer('deltaE2000', css32)
const learning = createComparer('deltaE2000', css32, { judgements: [{ hex: '#808080', parentId: 'silver' }] })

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
    const [base, other] = compareComparers([de, learning], hexes)
    expect(base.disagreementWithBaseline).toBe(0)
    expect(other.comparer.id).toBe('deltaE2000+corrections')
    expect(other.n).toBe(5)
    expect(other.nearTieShare).toBeGreaterThanOrEqual(0)
  })
})

describe('buildEvaluationReport', () => {
  it('scores every registered comparer against the judgements of one set and holds the judgement-built one out', () => {
    const judgements = [
      { hex: '#FFFFFF', parentId: 'white', participant: 'a', source: 'play' },
      { hex: '#000000', parentId: 'black', participant: 'a', source: 'play' },
      { hex: '#FF0000', parentId: 'dark-red', participant: 'b', source: 'review' },
    ]
    const report = buildEvaluationReport({ parentSet: css32, judgements, hexes: ['#F5F5F5', '#1A2A6C'] })
    expect(report).toMatchObject({ parentSet: { id: 'css-32', version: 0 }, judgementCount: 3, participants: 2, bySource: { play: 2, review: 1 } })
    expect(report.rows.map((r) => r.id)).toEqual(['deltaE2000', 'deltaE2000+corrections'])
    expect(report.rows[0]).toMatchObject({ baseline: true, heldOut: false, learns: false, n: 3 })
    expect(report.rows[0].agreement).toBeCloseTo(2 / 3, 3)
    expect(report.rows[1]).toMatchObject({ baseline: false, heldOut: true, learns: true, n: 3 })
    expect(report.verdict).toEqual({ state: 'too-few', comparerId: null })
    expect(report.confusions[0]).toMatchObject({ human: { id: 'dark-red' }, machine: { id: 'red' }, count: 1 })
    expect(report.onScreen).toHaveLength(2)
    expect(report.onScreen[0]).toMatchObject({ disagreementWithBaseline: 0, label: 'CIEDE2000 nearest prototype' })
  })

  it('with no judgements it still compares the comparers on the colours given, and says nothing about people', () => {
    const report = buildEvaluationReport({ parentSet: css32, hexes: ['#808080'] })
    expect(report.judgementCount).toBe(0)
    expect(report.verdict.state).toBe('none')
    expect(report.rows.every((r) => r.agreement === null)).toBe(true)
    expect(report.confusions).toEqual([])
    expect(report.onScreen).toHaveLength(2)
  })

  it('names learning only when it is ahead of the plain metric by more than the noise', () => {
    // 40 near-white colours that people call Silver although CIEDE2000 says White,
    // each judged once: the judgement-built comparer learns it, the baseline cannot.
    const judgements = Array.from({ length: 40 }, (_, i) => ({ hex: `#E${(i % 4).toString(16)}E${(i % 8).toString(16)}E${(i % 5).toString(16)}`, parentId: 'silver', participant: 'a', source: 'play' }))
    const report = buildEvaluationReport({ parentSet: css32, judgements })
    const base = report.rows.find((r) => r.baseline)
    const learned = report.rows.find((r) => r.heldOut)
    expect(learned.agreement).toBeGreaterThan(base.agreement)
    expect(report.verdict).toEqual({ state: 'ahead', comparerId: 'deltaE2000+corrections' })
    expect(margin95(0.5, 100)).toBeCloseTo(0.096, 3)
    expect(margin95(0, 4)).toBeCloseTo(0.3, 2) // 0 of 4 is not "0 % ± 0"
    expect(margin95(null, 0)).toBeNull()
  })
})
