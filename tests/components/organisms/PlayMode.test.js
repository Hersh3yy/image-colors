import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import PlayMode from '@/components/organisms/PlayMode.vue'
import { useJudgements } from '@/composables/useJudgements'
import { useParentColors } from '@/composables/useParentColors'
import { __resetNuxtState } from '#app'

const images = [{ name: 'a.jpg', colors: [{ color: '#826644', percentage: 60 }, { color: '#5A98C2', percentage: 40 }] }]

describe('PlayMode', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetNuxtState()
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 403, json: async () => ({}) }))
  })

  it('shows a colour with three parents, records the pick as a play judgement, and moves on', async () => {
    const wrapper = mount(PlayMode, { props: { isVisible: true, images }, attachTo: document.body })
    await wrapper.vm.$nextTick() // the round starts on mount
    const first = wrapper.get('[data-testid="play-swatch"]').attributes('aria-label')
    expect(first).toMatch(/Colour #(826644|5A98C2)/)
    expect(wrapper.findAll('[data-testid^="play-tile-"]')).toHaveLength(3)

    await wrapper.get('[data-testid="play-tile-2"]').trigger('click')
    const { pending } = useJudgements({ autoFlushMs: 0 })
    expect(pending.value).toHaveLength(1)
    const j = pending.value[0]
    expect(j).toMatchObject({ source: 'play', parentSet: { id: 'css-32', version: 0 }, comparer: { id: 'deltaE2000', version: 1 } })
    expect(`Colour ${j.hex}`).toBe(first)
    expect(j.context.alternatives).toHaveLength(3)
    expect(j.context.shown).toHaveLength(3)
    expect(j.context.shown[1]).toBe(j.parentId) // tile 2 was the pick
    expect(j.suggestedParentId).toBe(j.context.alternatives[0])
    expect(wrapper.get('[data-testid="play-stats"]').text()).toContain('1 sorted')
    expect(wrapper.get('[data-testid="play-swatch"]').attributes('aria-label')).not.toBe(first)
    wrapper.unmount()
  })

  it('keys work: N opens every parent, S skips, a number picks, Esc closes; the round ends when the pool is empty', async () => {
    const wrapper = mount(PlayMode, { props: { isVisible: true, images }, attachTo: document.body })
    const press = async (key) => { window.dispatchEvent(new KeyboardEvent('keydown', { key })); await wrapper.vm.$nextTick() }
    await press('n')
    expect(wrapper.find('[data-testid="play-all"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="play-all"]').findAll('button')).toHaveLength(32)
    await press('n')
    await press('s')
    expect(wrapper.get('[data-testid="play-stats"]').text()).toContain('1 skipped')
    await press('1')
    expect(useJudgements({ autoFlushMs: 0 }).pending.value).toHaveLength(1)
    expect(wrapper.get('[data-testid="play-empty"]').text()).toMatch(/every colour in this round/)
    await press('Escape')
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })

  it('without images it draws from the reference list, against the set that is active', async () => {
    const { loadParentSet } = useParentColors()
    loadParentSet({ id: 'human-32', name: 'Human colour names', version: 1, builtin: true, colors: [{ id: 'white', name: 'White', hex: '#FFFFFF' }, { id: 'black', name: 'Black', hex: '#000000' }, { id: 'red', name: 'Red', hex: '#E50000' }] })
    const wrapper = mount(PlayMode, { props: { isVisible: true, images: [] }, attachTo: document.body })
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('from the reference list')
    expect(wrapper.text()).toContain('of 300 left')
    await wrapper.get('[data-testid="play-tile-1"]').trigger('click')
    expect(useJudgements({ autoFlushMs: 0 }).pending.value[0].parentSet).toMatchObject({ id: 'human-32', version: 1 })
    wrapper.unmount()
  })
})
