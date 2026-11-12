import { describe, it, expect } from 'vitest'
import { buildPlayPool, drawFromPool, remainingInPool, playTiles, seededShuffle } from '@/color/play'
import { createComparer } from '@/color/comparers'
import { human32 } from '@/color/parentSets/human32'

const comparer = createComparer('deltaE2000', human32)
const images = [
  { name: 'a.jpg', colors: [{ color: '#826644', percentage: 40 }, { color: '#ffffff', percentage: 30 }, { color: '#000000', percentage: 30 }] },
  { name: 'b.jpg', colors: [{ color: '#FFFFFF', percentage: 55 }, { color: '#5A98C2', percentage: 45 }] },
]

describe('buildPlayPool', () => {
  it('lists each distinct colour once with its assignment, and separates the near-ties', () => {
    const pool = buildPlayPool(images, comparer, { tieMargin: 3 })
    expect(pool.size).toBe(4)
    const all = [...pool.ties, ...pool.rest]
    const white = all.find((i) => i.hex === '#FFFFFF')
    expect(white.share).toBe(55) // the larger share of the two images
    expect(white.assignment.parentId).toBe('white')
    expect(white.tie).toBe(false)
    expect(pool.ties.every((i) => i.assignment.margin < 3)).toBe(true)
    expect(pool.rest.every((i) => i.assignment.margin >= 3)).toBe(true)
    expect(buildPlayPool([], comparer)).toEqual({ ties: [], rest: [], size: 0 })
  })
})

describe('drawFromPool', () => {
  const pool = { ties: [{ hex: '#111111' }, { hex: '#222222' }], rest: [{ hex: '#333333' }] }

  it('prefers near-ties, never repeats, and ends with null', () => {
    const seen = new Set()
    expect(drawFromPool(pool, seen, () => 0).hex).toBe('#111111')   // 0 < tieShare: a tie
    expect(drawFromPool(pool, seen, () => 0.99).hex).toBe('#333333') // above tieShare: the rest
    seen.add('#111111'); seen.add('#333333')
    expect(drawFromPool(pool, seen, () => 0.99).hex).toBe('#222222') // only a tie is left
    expect(remainingInPool(pool, seen)).toBe(1)
    seen.add('#222222')
    expect(drawFromPool(pool, seen)).toBeNull()
  })
})

describe('playTiles', () => {
  it('shows the top three in an order that is fixed per colour but not always best-first', () => {
    const pool = buildPlayPool(images, comparer)
    const item = [...pool.ties, ...pool.rest].find((i) => i.hex === '#826644')
    const tiles = playTiles(item)
    expect(tiles.map((t) => t.parentId).sort()).toEqual(item.assignment.alternatives.map((a) => a.parentId).sort())
    expect(playTiles(item).map((t) => t.parentId)).toEqual(tiles.map((t) => t.parentId))
    const firstIsBest = Array.from({ length: 40 }, (_, i) => seededShuffle(['best', 'second', 'third'], i + 1)[0] === 'best').filter(Boolean).length
    expect(firstIsBest).toBeGreaterThan(4)
    expect(firstIsBest).toBeLessThan(30) // roughly a third, not always
  })
})
