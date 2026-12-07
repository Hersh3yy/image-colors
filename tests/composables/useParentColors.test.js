import { describe, it, expect, beforeEach } from 'vitest'
import { normalizeParentColors, upsertParentColor, removeParentColor, defaultParentColors, useParentColors } from '@/composables/useParentColors'
import { __resetNuxtState } from '#app'

describe('normalizeParentColors', () => {
  it('gives id-less entries a slug id, keeps existing ids, dedupes, drops invalid ones', () => {
    const list = normalizeParentColors([
      { name: 'Dark Gray', hex: '#404040' },
      { id: 1712345678, name: 'My Ochre', hex: '#cc7722' },
      { name: 'Dark Gray', hex: '#303030' },
      { name: '', hex: '#000000' },
      { name: 'Broken', hex: 'nope' },
    ])
    expect(list.map((c) => c.id)).toEqual(['dark-gray', '1712345678', 'dark-gray-2'])
    expect(list[1].hex).toBe('#CC7722')
  })

  it('the defaults are the 32 human colour names (human-32 v1) with stable ids', () => {
    const defaults = defaultParentColors()
    expect(defaults).toHaveLength(32)
    expect(defaults[0]).toEqual({ id: 'red', name: 'Red', hex: '#E50000' })
    expect(new Set(defaults.map((c) => c.id)).size).toBe(32)
  })
})

describe('upsertParentColor / removeParentColor', () => {
  const defaults = defaultParentColors()

  it('editing Navy changes Navy only — Red is untouched', () => {
    const navy = defaults.find((c) => c.id === 'navy')
    const list = upsertParentColor(defaults, { ...navy, name: 'Ultramarine', hex: '#120a8f' })
    expect(list).toHaveLength(32)
    expect(list.find((c) => c.id === 'navy')).toEqual({ id: 'navy', name: 'Ultramarine', hex: '#120A8F' })
    expect(list.find((c) => c.id === 'red')).toEqual({ id: 'red', name: 'Red', hex: '#E50000' })
  })

  it('adding a colour without an id appends it with a slug id', () => {
    const list = upsertParentColor(defaults, { name: 'Raw Umber', hex: '#826644' })
    expect(list).toHaveLength(33)
    expect(list[32]).toEqual({ id: 'raw-umber', name: 'Raw Umber', hex: '#826644' })
  })

  it('deleting one default removes exactly that one; a missing id removes nothing', () => {
    expect(removeParentColor(defaults, 'lime')).toHaveLength(31)
    expect(removeParentColor(defaults, 'lime').some((c) => c.id === 'lime')).toBe(false)
    expect(removeParentColor(defaults, undefined)).toHaveLength(32)
  })
})

describe('useParentColors (localStorage migration)', () => {
  beforeEach(() => { localStorage.clear(); __resetNuxtState() })

  it('migrates a list saved before ids existed', () => {
    localStorage.setItem('parentColors', JSON.stringify([{ name: 'Red', hex: '#FF0000' }, { name: 'Blue', hex: '#0000FF' }]))
    const { parentColors } = useParentColors()
    expect(parentColors.value.map((c) => c.id)).toEqual(['red', 'blue'])
  })

  it('falls back to the defaults when the saved list is unusable', () => {
    localStorage.setItem('parentColors', JSON.stringify([{ hex: '#FF0000' }]))
    const { parentColors } = useParentColors()
    expect(parentColors.value).toHaveLength(32)
  })

  it('a list saved before sources existed loads as a draft (local v0)', () => {
    localStorage.setItem('parentColors', JSON.stringify([{ name: 'Red', hex: '#FF0000' }]))
    const { source, activeParentSet, isDraft } = useParentColors()
    expect(source.value).toBeNull()
    expect(isDraft.value).toBe(true)
    expect(activeParentSet.value).toMatchObject({ id: 'local', version: 0 })
  })
})

describe('useParentColors (sources)', () => {
  beforeEach(() => { localStorage.clear(); __resetNuxtState() })

  it('starts on the built-in human-32 v1, becomes a draft when edited, and carries a loaded set\'s id into the active set', () => {
    const pc = useParentColors()
    expect(pc.source.value).toMatchObject({ id: 'human-32', version: 1, builtin: true })
    expect(pc.activeParentSet.value).toMatchObject({ id: 'human-32', version: 1 })
    pc.updateParentColors([...pc.parentColors.value, { name: 'Ochre', hex: '#CC7722' }])
    expect(pc.isDraft.value).toBe(true)
    expect(pc.activeParentSet.value).toMatchObject({ id: 'local', version: 0 })
    pc.loadParentSet({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', name: 'Benjamin', version: 2, colors: [{ id: 'ochre', name: 'Ochre', hex: '#CC7722' }] })
    expect(pc.parentColors.value).toEqual([{ id: 'ochre', name: 'Ochre', hex: '#CC7722' }])
    expect(pc.activeParentSet.value).toMatchObject({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', version: 2, name: 'Benjamin' })
    expect(JSON.parse(localStorage.getItem('parentColorsSource')).id).toBe('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
    pc.markSavedAs({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', name: 'Benjamin', version: 3 })
    expect(pc.source.value).toMatchObject({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', version: 3, builtin: false })
    pc.resetParentColors()
    expect(pc.source.value).toMatchObject({ id: 'human-32', version: 1 })
    expect(pc.parentColors.value.find((c) => c.id === 'red').hex).toBe('#E50000')
    expect(() => pc.loadParentSet({ id: 'x', name: 'empty', version: 1, colors: [] })).toThrow(/no colours/)
  })
})
