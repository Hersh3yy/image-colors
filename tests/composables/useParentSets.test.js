import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useParentSets, BUILTIN_PARENT_SETS } from '@/composables/useParentSets'
import { __resetNuxtState } from '#app'

const ok = (data) => ({ ok: true, status: 200, json: async () => ({ data }) })
const fail = (status, message) => ({ ok: false, status, json: async () => ({ message }) })

describe('useParentSets', () => {
  beforeEach(() => __resetNuxtState())

  it('ships two built-in sets, human-32 first', () => {
    expect(BUILTIN_PARENT_SETS.map((s) => s.id)).toEqual(['human-32', 'css-32'])
    expect(BUILTIN_PARENT_SETS[0].colors).toHaveLength(32)
    expect(BUILTIN_PARENT_SETS[0].colors[0]).toEqual({ id: 'red', name: 'Red', hex: '#E50000' })
  })

  it('lists saved versions before the built-ins and computes the next version', async () => {
    const fetcher = vi.fn(async () => ok([{ id: 'u1', name: 'Benjamin', version: 3, colors: [{ id: 'ochre', name: 'Ochre', hex: '#CC7722' }] }]))
    const sets = useParentSets({ fetcher })
    await sets.loadParentSets()
    expect(sets.parentSets.value.map((s) => s.id)).toEqual(['u1', 'human-32', 'css-32'])
    expect(sets.nextVersion.value).toBe(4)
    expect(sets.findParentSet('human-32').builtin).toBe(true)
    expect(sets.status.value).toMatchObject({ loaded: true, error: null })
  })

  it('does not offer a built-in twice once it has been saved under the same name and version', async () => {
    const human = BUILTIN_PARENT_SETS[0]
    const sets = useParentSets({ fetcher: vi.fn(async () => ok([{ id: 'u-human', name: human.name, version: human.version, colors: human.colors }])) })
    await sets.loadParentSets()
    expect(sets.parentSets.value.map((s) => s.id)).toEqual(['u-human', 'css-32'])
  })

  it('keeps the built-ins when the function is unavailable', async () => {
    const sets = useParentSets({ fetcher: vi.fn(async () => fail(403, 'Unauthorized')) })
    await sets.loadParentSets()
    expect(sets.parentSets.value.map((s) => s.id)).toEqual(['human-32', 'css-32'])
    expect(sets.status.value.error).toMatch(/403/)
  })

  it('saves a version with only id/name/hex per colour and lists it first', async () => {
    const fetcher = vi.fn(async (url, init) => (init?.method === 'POST' ? ok({ id: 'u9', ...JSON.parse(init.body) }) : ok([])))
    const sets = useParentSets({ fetcher })
    const saved = await sets.saveParentSetVersion({ name: ' Workshop ', colors: [{ id: 'ochre', name: 'Ochre', hex: '#CC7722', lab: [1, 2, 3] }], notes: 'n' })
    const body = JSON.parse(fetcher.mock.calls[0][1].body)
    expect(body).toEqual({ name: 'Workshop', version: 1, colors: [{ id: 'ochre', name: 'Ochre', hex: '#CC7722' }], notes: 'n' })
    expect(saved.id).toBe('u9')
    expect(sets.parentSets.value[0].id).toBe('u9')
    await expect(sets.saveParentSetVersion({ name: '', colors: [{ id: 'x', name: 'X', hex: '#000' }] })).rejects.toThrow(/name/)
    await expect(sets.saveParentSetVersion({ name: 'x', colors: [] })).rejects.toThrow(/empty/)
  })
})
