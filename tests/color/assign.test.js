import { describe, it, expect } from 'vitest'
import { assignColor } from '@/color/assign'
import { createComparer } from '@/color/comparers'
import { createParentSet } from '@/color/parentSet'

const set = createParentSet({ id: 't', name: 't', parents: [
  { name: 'White', hex: '#FFFFFF' }, { name: 'Silver', hex: '#C0C0C0' }, { name: 'Black', hex: '#000000' }, { name: 'Navy', hex: '#000080' },
] })
const comparer = createComparer('deltaE2000', set)

describe('assignColor', () => {
  it('returns the best parent with distance, confidence, margin and the top-3 alternatives', () => {
    const a = assignColor(comparer, '#F5F5F5')
    expect(a.parentId).toBe('white')
    expect(a.alternatives).toHaveLength(3)
    expect(a.alternatives.slice(0, 2).map((x) => x.parentId)).toEqual(['white', 'silver'])
    expect(a.margin).toBeCloseTo(a.alternatives[1].distance - a.alternatives[0].distance, 10)
    expect(a.confidence).toBeGreaterThan(80)
    expect(a.problematic).toBe(false)
    expect(a.comparer).toEqual({ id: 'deltaE2000', version: 1 })
  })

  it('marks a far colour problematic by distance, and a near-tie by margin', () => {
    const far = assignColor(comparer, '#FF0000', { maxDistance: 20, minMargin: 0 })
    expect(far.problematic).toBe(true)
    expect(far.reasons).toEqual(['distance'])
    const grey = assignColor(comparer, '#E0E0E0', { maxDistance: 100, minMargin: 15 }) // between White and Silver
    expect(grey.problematic).toBe(true)
    expect(grey.reasons).toEqual(['margin'])
  })

  it('margin is infinite with a single parent', () => {
    const one = createComparer('deltaE2000', createParentSet({ id: 'o', name: 'o', parents: [{ name: 'Only', hex: '#123456' }] }))
    expect(assignColor(one, '#000000').margin).toBe(Infinity)
  })
})
