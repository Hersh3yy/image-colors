import { describe, it, expect, beforeEach } from 'vitest'
import { useStoredState, readStored, writeStored } from '@/composables/useStoredState'
import { useAnalysisSettings, defaultSettings } from '@/composables/useAnalysisSettings'
import { useJudgements, buildJudgement } from '@/composables/useJudgements'
import { useState, __resetNuxtState } from '#app'

// What the browser receives after server rendering: the state already holds
// the server's value (no localStorage there), and its initialiser never runs again.
const serverRendered = (key, value) => useState(key, () => value)

describe('useStoredState', () => {
  beforeEach(() => { localStorage.clear(); __resetNuxtState() })

  it('reads the stored value in the browser even though the server rendered the fallback', () => {
    localStorage.setItem('thing', JSON.stringify({ n: 7 }))
    serverRendered('thing', { n: 0 })
    expect(useStoredState('thing', 'thing', () => ({ n: 0 })).value).toEqual({ n: 7 })
  })

  it('reads storage once: a later change in state is not overwritten by the next caller', () => {
    localStorage.setItem('thing', JSON.stringify({ n: 7 }))
    const first = useStoredState('thing', 'thing', () => ({ n: 0 }))
    first.value = { n: 9 }
    expect(useStoredState('thing', 'thing', () => ({ n: 0 })).value).toEqual({ n: 9 })
  })

  it('falls back when nothing is stored, when it is unreadable, or when revive rejects it', () => {
    expect(useStoredState('a', 'a', () => 'fallback').value).toBe('fallback')
    localStorage.setItem('b', '{not json')
    expect(useStoredState('b', 'b', () => 'fallback').value).toBe('fallback')
    localStorage.setItem('c', JSON.stringify('a string'))
    expect(useStoredState('c', 'c', () => [], (stored) => (Array.isArray(stored) ? stored : undefined)).value).toEqual([])
    writeStored('d', { ok: true })
    expect(readStored('d')).toEqual({ ok: true })
    expect(readStored('missing')).toBeUndefined()
  })
})

describe('state that lives in localStorage survives a server-rendered page load', () => {
  beforeEach(() => { localStorage.clear(); __resetNuxtState() })

  it('analysis settings: a stored k is kept instead of being reset to the default and written back', () => {
    localStorage.setItem('image-analysis-settings', JSON.stringify({ ...defaultSettings, k: 7, learnFromCorrections: true }))
    serverRendered('analysisSettings', { ...defaultSettings })
    const { settings } = useAnalysisSettings()
    expect(settings.value).toMatchObject({ k: 7, learnFromCorrections: true })
    expect(JSON.parse(localStorage.getItem('image-analysis-settings')).k).toBe(7) // the immediate watcher stored what was loaded
  })

  it('judgements: a queue left by an earlier visit is still there, and the participant keeps their id and name', () => {
    const waiting = [buildJudgement({ hex: '#826644', chosen: { id: 'brown', name: 'Brown', hex: '#653700' }, source: 'play' })]
    localStorage.setItem('pendingJudgements', JSON.stringify(waiting))
    localStorage.setItem('judgementParticipant', JSON.stringify({ id: 'p-kept', name: 'Benjamin' }))
    serverRendered('judgementsPending', [])
    serverRendered('judgementParticipant', { id: '', name: '' })
    const j = useJudgements({ autoFlushMs: 0 })
    expect(j.pending.value).toHaveLength(1)
    expect(j.participantLabel.value).toBe('Benjamin · p-kept')
    j.recordJudgement({ hex: '#111111', chosen: { id: 'black', name: 'Black', hex: '#000000' }, source: 'play' })
    expect(JSON.parse(localStorage.getItem('pendingJudgements'))).toHaveLength(2) // the earlier one was not overwritten
  })

  it('a first visit gets a participant id that is then kept', () => {
    serverRendered('judgementParticipant', { id: '', name: '' })
    const id = useJudgements({ autoFlushMs: 0 }).participant.value.id
    expect(id).toMatch(/^p-/)
    expect(JSON.parse(localStorage.getItem('judgementParticipant')).id).toBe(id)
  })
})
