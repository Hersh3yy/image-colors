import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import EvaluationPanel from '@/components/organisms/EvaluationPanel.vue'
import { __resetNuxtState } from '#app'

const human = { id: 'human-32', version: 1, name: 'Human colour names (xkcd survey)' } // the set the app starts on
const serve = (judgements) => vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: judgements }) }))
const images = [{ name: 'a.jpg', colors: [{ color: '#826644', percentage: 60 }, { color: '#5a98c2', percentage: 40 }, { color: '#5A98C2', percentage: 10 }] }]

describe('EvaluationPanel', () => {
  beforeEach(() => { localStorage.clear(); __resetNuxtState() })

  it('says so when nobody has judged against the active set, and still compares the comparers on the images', async () => {
    globalThis.fetch = serve([{ id: 'x', hex: '#111111', parentId: 'black', parentSet: { id: 'css-32', version: 0, name: 'CSS web colours' }, source: 'play', participant: 'a' }])
    const wrapper = mount(EvaluationPanel, { props: { isVisible: true, images } })
    await flushPromises()
    expect(wrapper.get('[data-testid="evaluation-empty"]').text()).toMatch(/No corrections have been made against this set of parent colours yet/)
    expect(wrapper.get('[data-testid="evaluation-onscreen"]').findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.text()).toContain('2 distinct colours from 1 image')
    expect(wrapper.text()).toContain('CSS web colours v0 — 1') // recorded against another set: listed, not counted
  })

  it('shows each comparer\'s agreement with the judgements made against the active set', async () => {
    globalThis.fetch = serve([
      { id: '1', hex: '#FFFFFF', parentId: 'white', parentSet: human, source: 'play', participant: 'a' },
      { id: '2', hex: '#000000', parentId: 'black', parentSet: human, source: 'play', participant: 'a' },
      { id: '3', hex: '#FF0000', parentId: 'dark-red', parentSet: human, source: 'review', participant: 'b' },
      { id: '4', hex: '#FF0000', parentId: 'red', parentSet: human, source: 'play', participant: 'a' },
    ])
    const wrapper = mount(EvaluationPanel, { props: { isVisible: true, images: [] } })
    await flushPromises()
    expect(wrapper.get('[data-testid="evaluation-counts"]').text()).toBe('4 corrections')
    const rows = wrapper.get('[data-testid="evaluation-table"]').findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('CIEDE2000 nearest prototype')
    expect(rows[0].text()).toContain('in use')
    expect(rows[0].text()).toContain('75%') // white, black, red agree; dark-red does not
    expect(rows[1].text()).toContain('predicted from the other corrections only')
    expect(wrapper.get('[data-testid="evaluation-verdict"]').text()).toMatch(/Too few corrections/)
    expect(wrapper.text()).toMatch(/you said\s*Dark Red,\s*the match said\s*Red/)
    await wrapper.findAll('button').find((b) => b.text() === 'Close').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
