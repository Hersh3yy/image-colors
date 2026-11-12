import { describe, it, expect } from 'vitest'
import { createComparer, listComparers, isComparerId } from '@/color/comparers'
import { assignColor } from '@/color/assign'
import { evaluateComparer, leaveOneColourOut, topConfusions } from '@/color/evaluate'
import { createParentSet } from '@/color/parentSet'

// Two greys with a border between them. Measured with CIEDE2000: #787878 and
// #7A7A7A fall to Dark by 2.5 and 1.0 ΔE (near-ties); from #7C7C7C up it is Light.
const set = createParentSet({ id: 't', version: 1, name: 't', parents: [
  { name: 'Light', hex: '#C0C0C0' }, { name: 'Dark', hex: '#404040' }, { name: 'Red', hex: '#E50000' },
] })
const base = createComparer('deltaE2000', set)

describe('deltaE2000+judgements', () => {
  it('is registered as a comparer that uses judgements, and equals deltaE2000 without them', () => {
    expect(listComparers().find((c) => c.id === 'deltaE2000+judgements')).toMatchObject({ usesJudgements: true })
    expect(isComparerId('deltaE2000+judgements')).toBe(true)
    expect(isComparerId('nope')).toBe(false)
    const plain = createComparer('deltaE2000+judgements', set)
    expect(plain.rank('#7A7A7A').map((r) => r.parentId)).toEqual(base.rank('#7A7A7A').map((r) => r.parentId))
  })

  it('settles a near-tie the way people did for nearby colours, and says so', () => {
    const hex = '#787878' // the metric says Dark, but only by 2.5 ΔE
    const before = base.rank(hex)
    expect(before[0].parentId).toBe('dark')
    expect(before[1].distance - before[0].distance).toBeLessThan(5)
    const judged = createComparer('deltaE2000+judgements', set, { judgements: [{ hex: '#797979', parentId: 'light' }, { hex: '#777777', parentId: 'light' }] })
    const after = judged.rank(hex)
    expect(after[0]).toMatchObject({ parentId: 'light', decidedBy: 'judgements' })
    expect(after[0].distance).toBeCloseTo(before[1].distance, 10) // the Distance is not rewritten
    expect(after.map((r) => r.parentId).sort()).toEqual(before.map((r) => r.parentId).sort())

    const a = assignColor(judged, hex, { maxDistance: 100, minMargin: 3 })
    expect(a).toMatchObject({ parentId: 'light', decidedBy: 'judgements', problematic: false }) // settled by people: no second look
    expect(a.margin).toBeLessThan(0)
  })

  it('does not let votes override the Distance: far parents stay far, distant judgements have no say, unknown parents are ignored', () => {
    const toRed = createComparer('deltaE2000+judgements', set, { judgements: [{ hex: '#787878', parentId: 'red' }, { hex: '#787878', parentId: 'red' }] })
    expect(toRed.rank('#787878')[0].parentId).toBe('dark') // Red is nowhere near a mid-grey
    const farAway = createComparer('deltaE2000+judgements', set, { judgements: [{ hex: '#101010', parentId: 'light' }] })
    expect(farAway.rank('#787878')[0].decidedBy).toBeUndefined()
    const unknown = createComparer('deltaE2000+judgements', set, { judgements: [{ hex: '#787878', parentId: 'gone' }] })
    expect(unknown.judgementCount).toBe(0)
  })
})

describe('leaveOneColourOut', () => {
  // People consistently call these mid-greys Light; the metric calls the two darkest ones Dark.
  const judgements = ['#787878', '#7A7A7A', '#7C7C7C', '#7E7E7E', '#808080'].map((hex) => ({ hex, parentId: 'light', participant: 'a' }))

  it('scores a judgement-built comparer on colours it has not seen, against the plain baseline', () => {
    const plain = evaluateComparer(base, judgements)
    const heldOut = leaveOneColourOut((training) => createComparer('deltaE2000+judgements', set, { judgements: training }), judgements)
    expect(heldOut).toMatchObject({ n: 5, colours: 5, totalColours: 5 })
    expect(heldOut.agreement).toBeGreaterThan(plain.agreement)
    expect(heldOut.decidedByJudgements).toBeGreaterThan(0)
  })

  it('a colour judged twice never predicts itself', () => {
    const twice = [{ hex: '#7A7A7A', parentId: 'light' }, { hex: '#7a7a7a', parentId: 'light' }] // the metric alone says Dark
    const heldOut = leaveOneColourOut((training) => { expect(training).toHaveLength(0); return createComparer('deltaE2000+judgements', set, { judgements: training }) }, twice)
    expect(heldOut).toMatchObject({ n: 2, colours: 1, agreement: 0 })
  })
})

describe('topConfusions', () => {
  it('lists the pairs where people and the comparer differ, most frequent first, with names', () => {
    const judgements = [
      { hex: '#787878', parentId: 'light' }, { hex: '#7A7A7A', parentId: 'light' }, // machine: Dark
      { hex: '#C0C0C0', parentId: 'light' },                                         // agreement: not listed
      { hex: '#404040', parentId: 'red' },                                           // machine: Dark
    ]
    const confusions = topConfusions(evaluateComparer(base, judgements), set)
    expect(confusions).toHaveLength(2)
    expect(confusions[0]).toMatchObject({ human: { id: 'light', name: 'Light' }, machine: { id: 'dark', name: 'Dark' }, count: 2 })
    expect(confusions[1]).toMatchObject({ human: { id: 'red' }, machine: { id: 'dark' }, count: 1 })
  })
})
