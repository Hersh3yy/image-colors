import { describe, it, expect } from 'vitest'
import { createParentSet, parentSetFromList, validateParentSet, deriveParentSet, parentById, slugify } from '@/color/parentSet'
import { css32 } from '@/color/parentSets/css32'
import { human32 } from '@/color/parentSets/human32'

describe('createParentSet', () => {
  it('gives every parent a stable slug id, unique even when names repeat', () => {
    const set = createParentSet({ id: 't', name: 't', parents: [
      { name: 'Dark Gray', hex: '#404040' }, { name: 'Gray', hex: '#808080' }, { name: 'Gray', hex: '#909090' },
    ] })
    expect(set.parents.map((p) => p.id)).toEqual(['dark-gray', 'gray', 'gray-2'])
    expect(slugify(' Forest  Green! ')).toBe('forest-green')
  })

  it('keeps a given id, normalises hex, computes Lab, and is frozen', () => {
    const set = createParentSet({ id: 't', version: 3, name: 't', parents: [{ id: 'custom', name: 'X', hex: '#abc' }] })
    expect(set.parents[0]).toMatchObject({ id: 'custom', hex: '#AABBCC' })
    expect(set.parents[0].lab).toHaveLength(3)
    expect(Object.isFrozen(set)).toBe(true)
    expect(Object.isFrozen(set.parents[0])).toBe(true)
    expect(set.version).toBe(3)
    expect(parentById(set, 'custom').name).toBe('X')
    expect(parentById(set, 'nope')).toBeNull()
  })

  it('rejects empty sets, missing names and invalid colours', () => {
    expect(() => createParentSet({ id: 't', name: 't', parents: [] })).toThrow()
    expect(() => createParentSet({ id: 't', name: 't', parents: [{ hex: '#fff' }] })).toThrow(/name/)
    expect(() => createParentSet({ id: 't', name: 't', parents: [{ name: 'Bad', hex: 'zzz' }] })).toThrow(/invalid hex/)
  })

  it('wraps the legacy [{ name, hex }] list as a version-0 set', () => {
    const set = parentSetFromList([{ name: 'Red', hex: '#ff0000' }, { id: 'kept', name: 'Blue', hex: '#0000ff' }])
    expect(set.version).toBe(0)
    expect(set.parents.map((p) => p.id)).toEqual(['red', 'kept'])
  })
})

describe('validateParentSet', () => {
  it('flags anchors closer than the minimum neighbour distance and duplicate names', () => {
    const { ok, problems } = validateParentSet(css32)
    expect(ok).toBe(false)
    const close = problems.filter((p) => p.type === 'too-close').map((p) => p.parents.join('~'))
    expect(close).toContain('green~forest-green') // 4.6 ΔE₀₀
    expect(close).toContain('sky-blue~light-blue') // 6.4 ΔE₀₀
    const dup = validateParentSet(createParentSet({ id: 't', name: 't', parents: [{ name: 'Gray', hex: '#808080' }, { name: 'gray', hex: '#101010' }] }))
    expect(dup.problems.some((p) => p.type === 'duplicate-name')).toBe(true)
  })

  it('the shipped sets have 32 parents with stable ids', () => {
    expect(css32.parents).toHaveLength(32)
    expect(human32.parents).toHaveLength(32)
    expect(human32.parents.map((p) => p.id)).toEqual(css32.parents.map((p) => p.id))
  })
})

describe('deriveParentSet', () => {
  const cluster = (hex, n, share) => Array.from({ length: n }, () => ({ hex, share }))
  const swatches = [...cluster('#202020', 10, 10), ...cluster('#E0E0E0', 10, 5), ...cluster('#C03030', 10, 2)]

  it('finds the clusters that are there, share-weighted and sorted by share, reproducibly', () => {
    const set = deriveParentSet({ swatches, k: 3, seed: 7, id: 'd', namer: (hex, i) => `P${i + 1} ${hex}` })
    expect(set.parents).toHaveLength(3)
    expect(set.parents.map((p) => p.share).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 0)
    expect(set.parents[0].share).toBeGreaterThan(set.parents[1].share)
    expect(new Set(set.parents.map((p) => p.id)).size).toBe(3)
    const again = deriveParentSet({ swatches, k: 3, seed: 7, id: 'd', namer: (hex, i) => `P${i + 1} ${hex}` })
    expect(again.parents.map((p) => p.hex)).toEqual(set.parents.map((p) => p.hex))
  })

  it('refuses to derive more parents than there are swatches', () => {
    expect(() => deriveParentSet({ swatches: swatches.slice(0, 2), k: 3 })).toThrow()
  })
})
