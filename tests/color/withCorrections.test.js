import { describe, it, expect } from 'vitest'
import { createComparer, withCorrections } from '@/color/comparers'
import { assignColor } from '@/color/assign'
import { evaluateComparer, leaveOneColourOut, topConfusions } from '@/color/evaluate'
import { createParentSet } from '@/color/parentSet'

// Two greys with a border between them. Measured with CIEDE2000: #787878 and
// #7A7A7A fall to Dark by 2.5 and 1.0 ΔE (near-ties); from #7C7C7C up it is Light.
const set = createParentSet({ id: 't', version: 1, name: 't', parents: [
  { name: 'Light', hex: '#C0C0C0' }, { name: 'Dark', hex: '#404040' }, { name: 'Red', hex: '#E50000' },
] })
const base = createComparer('deltaE2000', set)

describe('learning from corrections (Decorator)', () => {
  it('createComparer wraps the metric only when there are corrections to learn from', () => {
    expect(base.id).toBe('deltaE2000')
    const learning = createComparer('deltaE2000', set, { judgements: [{ hex: '#797979', parentId: 'light' }] })
    expect(learning).toMatchObject({ id: 'deltaE2000+corrections', decorates: { id: 'deltaE2000', version: 1 }, judgementCount: 1 })
    expect(learning.label).toMatch(/learning from corrections/)
    expect(withCorrections(base, set).rank('#787878').map((r) => r.parentId)).toEqual(base.rank('#787878').map((r) => r.parentId))
  })

  it('settles a near-tie the way the person corrected nearby colours, and says so', () => {
    const hex = '#787878' // the metric says Dark, but only by 2.5 ΔE
    const before = base.rank(hex)
    expect(before[0].parentId).toBe('dark')
    const learning = createComparer('deltaE2000', set, { judgements: [{ hex: '#797979', parentId: 'light' }, { hex: '#777777', parentId: 'light' }] })
    const after = learning.rank(hex)
    expect(after[0]).toMatchObject({ parentId: 'light', decidedBy: 'judgements' })
    expect(after[0].distance).toBeCloseTo(before[1].distance, 10) // the Distance is not rewritten
    const a = assignColor(learning, hex, { maxDistance: 100, minMargin: 3 })
    expect(a).toMatchObject({ parentId: 'light', decidedBy: 'judgements', problematic: false })
    expect(a.comparer).toEqual({ id: 'deltaE2000+corrections', version: 1 })
  })

  it('never overrides the Distance: far parents stay far, distant corrections have no say, unknown parents are ignored', () => {
    const toRed = createComparer('deltaE2000', set, { judgements: [{ hex: '#787878', parentId: 'red' }, { hex: '#787878', parentId: 'red' }] })
    expect(toRed.rank('#787878')[0].parentId).toBe('dark')
    const farAway = createComparer('deltaE2000', set, { judgements: [{ hex: '#101010', parentId: 'light' }] })
    expect(farAway.rank('#787878')[0].decidedBy).toBeUndefined()
    const unknown = createComparer('deltaE2000', set, { judgements: [{ hex: '#787878', parentId: 'gone' }] })
    expect(unknown.judgementCount).toBe(0)
  })
})

describe('leaveOneColourOut', () => {
  const judgements = ['#787878', '#7A7A7A', '#7C7C7C', '#7E7E7E', '#808080'].map((hex) => ({ hex, parentId: 'light', participant: 'a' }))

  it('scores learning on colours it has not seen, against the plain metric', () => {
    const plain = evaluateComparer(base, judgements)
    const heldOut = leaveOneColourOut((training) => createComparer('deltaE2000', set, { judgements: training }), judgements)
    expect(heldOut).toMatchObject({ n: 5, colours: 5, totalColours: 5 })
    expect(heldOut.agreement).toBeGreaterThan(plain.agreement)
    expect(heldOut.decidedByJudgements).toBeGreaterThan(0)
  })

  it('a colour corrected twice never predicts itself', () => {
    const twice = [{ hex: '#7A7A7A', parentId: 'light' }, { hex: '#7a7a7a', parentId: 'light' }]
    const heldOut = leaveOneColourOut((training) => { expect(training).toHaveLength(0); return createComparer('deltaE2000', set, { judgements: training }) }, twice)
    expect(heldOut).toMatchObject({ n: 2, colours: 1, agreement: 0 })
  })
})

describe('topConfusions', () => {
  it('lists the pairs where the person and the metric differ, most frequent first, with names', () => {
    const judgements = [
      { hex: '#787878', parentId: 'light' }, { hex: '#7A7A7A', parentId: 'light' },
      { hex: '#C0C0C0', parentId: 'light' },
      { hex: '#404040', parentId: 'red' },
    ]
    const confusions = topConfusions(evaluateComparer(base, judgements), set)
    expect(confusions).toHaveLength(2)
    expect(confusions[0]).toMatchObject({ human: { id: 'light', name: 'Light' }, machine: { id: 'dark', name: 'Dark' }, count: 2 })
  })
})
