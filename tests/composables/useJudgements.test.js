import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useJudgements, buildJudgement, judgementsForSet, JUDGEMENT_BATCH } from '@/composables/useJudgements'
import { __resetNuxtState } from '#app'

const chosen = { id: 'brown', name: 'Brown', hex: '#653700' }
const set = { id: 'human-32', version: 1, name: 'Human colour names' }
const ok = (body) => ({ ok: true, status: 200, json: async () => body })
const echo = () => vi.fn(async (url, init) => (init?.method === 'POST' ? ok({ data: JSON.parse(init.body).judgements.map((j) => ({ ...j, id: `vams-${j.localId}` })), failed: [] }) : ok({ data: [] })))

describe('buildJudgement', () => {
  it('normalises the colours and keeps who, what set, and what the comparer had suggested', () => {
    const j = buildJudgement({ hex: '#826644', chosen: { id: 'brown', name: 'Brown', hex: '#653700' }, suggested: { id: 'gray' }, parentSet: set, comparer: { id: 'deltaE2000', version: 1 }, source: 'play', participant: 'p-1', context: { margin: 1 } })
    expect(j).toMatchObject({ hex: '#826644', parentId: 'brown', parentName: 'Brown', parentHex: '#653700', suggestedParentId: 'gray', parentSet: set, comparer: { id: 'deltaE2000', version: 1 }, source: 'play', participant: 'p-1', context: { margin: 1 } })
    expect(j.localId).toMatch(/^j-/)
    expect(new Date(j.createdAt).getTime()).not.toBeNaN()
  })

  it('refuses incomplete statements', () => {
    expect(() => buildJudgement({ hex: 'nope', chosen, source: 'play' })).toThrow(/colour/)
    expect(() => buildJudgement({ hex: '#000000', chosen: { name: 'Brown', hex: '#653700' }, source: 'play' })).toThrow(/chosen parent/)
    expect(() => buildJudgement({ hex: '#000000', chosen, source: 'guess' })).toThrow(/source/)
  })
})

describe('judgementsForSet', () => {
  it('keeps only judgements made against that set version', () => {
    const list = [
      { hex: '#111111', parentId: 'black', participant: 'a', source: 'play', parentSet: { id: 'human-32', version: 1 } },
      { hex: '#222222', parentId: 'black', participant: 'a', source: 'play', parentSet: { id: 'human-32', version: 2 } },
      { hex: '#333333', parentId: 'black', participant: 'b', source: 'review', parentSet: { id: 'css-32', version: 0 } },
      { hex: '#444444', parentId: 'black', participant: 'b', source: 'review', parentSet: { id: 'human-32' } }, // relation only: version unknown
      { hex: '#555555', parentId: 'black', participant: 'b', source: 'play', parentSet: null },
    ]
    expect(judgementsForSet(list, set).map((j) => j.hex)).toEqual(['#111111', '#444444'])
  })
})

describe('useJudgements', () => {
  beforeEach(() => { localStorage.clear(); __resetNuxtState() })

  it('queues a judgement in localStorage at once and moves it to saved when VAMS confirms it', async () => {
    const fetcher = echo()
    const j = useJudgements({ fetcher, autoFlushMs: 0 })
    j.setParticipantName('  Benjamin ')
    const recorded = j.recordJudgement({ hex: '#826644', chosen, suggested: { id: 'gray' }, parentSet: set, source: 'play' })
    expect(recorded.participant).toBe(`Benjamin · ${j.participant.value.id}`)
    expect(JSON.parse(localStorage.getItem('pendingJudgements'))).toHaveLength(1)
    expect(j.all.value).toHaveLength(1)
    const result = await j.flush()
    expect(result).toEqual({ sent: 1, waiting: 0 })
    expect(j.saved.value[0].id).toBe(`vams-${recorded.localId}`)
    expect(JSON.parse(localStorage.getItem('pendingJudgements'))).toEqual([])
    expect(fetcher.mock.calls[0][0]).toBe('/.netlify/functions/judgements') // no token in the URL: the session cookie goes along
  })

  it('keeps what VAMS did not confirm, and everything when the request fails', async () => {
    const partial = vi.fn(async (url, init) => { const list = JSON.parse(init.body).judgements; return ok({ data: [{ ...list[0], id: 'v1' }], failed: [{ index: 1, localId: list[1].localId, status: 429, message: 'Too Many Attempts.' }] }) })
    const j = useJudgements({ fetcher: partial, autoFlushMs: 0 })
    j.recordJudgement({ hex: '#111111', chosen, parentSet: set, source: 'play' })
    const second = j.recordJudgement({ hex: '#222222', chosen, parentSet: set, source: 'play' })
    expect(await j.flush()).toEqual({ sent: 1, waiting: 1 })
    expect(j.pending.value.map((p) => p.localId)).toEqual([second.localId])
    expect(j.pending.value[0].attempts).toBe(1)
    expect(j.status.value.error).toMatch(/1 not saved yet: Too Many Attempts/)

    __resetNuxtState(); localStorage.clear()
    const down = useJudgements({ fetcher: vi.fn(async () => ({ ok: false, status: 403, json: async () => ({}) })), autoFlushMs: 0 })
    down.recordJudgement({ hex: '#333333', chosen, parentSet: set, source: 'review' })
    expect(await down.flush()).toEqual({ sent: 0, waiting: 1 })
    expect(down.status.value.error).toMatch(/403/)
    expect(JSON.parse(localStorage.getItem('pendingJudgements'))).toHaveLength(1)
  })

  it('sends long queues in batches and picks up a queue left by an earlier visit', async () => {
    const earlier = Array.from({ length: JUDGEMENT_BATCH + 3 }, (_, i) => buildJudgement({ hex: `#0000${String(i).padStart(2, '0')}`, chosen, parentSet: set, source: 'play' }))
    localStorage.setItem('pendingJudgements', JSON.stringify(earlier))
    const fetcher = echo()
    const j = useJudgements({ fetcher, autoFlushMs: 0 })
    expect(j.pending.value).toHaveLength(JUDGEMENT_BATCH + 3)
    expect(await j.flush()).toEqual({ sent: JUDGEMENT_BATCH + 3, waiting: 0 })
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(JSON.parse(fetcher.mock.calls[0][1].body).judgements).toHaveLength(JUDGEMENT_BATCH)
  })

  it('loads what VAMS holds and merges it with the queue', async () => {
    const fetcher = vi.fn(async () => ok({ data: [{ id: 'v1', hex: '#111111', parentId: 'black', parentSet: set, source: 'play' }] }))
    const j = useJudgements({ fetcher, autoFlushMs: 0 })
    j.recordJudgement({ hex: '#222222', chosen, parentSet: set, source: 'play' })
    await j.loadJudgements()
    expect(j.all.value.map((x) => x.hex)).toEqual(['#111111', '#222222'])
    expect(j.status.value.loaded).toBe(true)
  })
})
