import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ParentSetBar from '@/components/organisms/ParentSetBar.vue'
import { useParentColors } from '@/composables/useParentColors'
import { __resetNuxtState } from '#app'

const images = [
  { name: 'a', colors: [{ color: '#202020', percentage: 50 }, { color: '#E0E0E0', percentage: 30 }, { color: '#C03030', percentage: 20 }] },
  { name: 'b', colors: [{ color: '#223344', percentage: 60 }, { color: '#FFEEDD', percentage: 40 }] },
]

describe('ParentSetBar', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetNuxtState()
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 403, json: async () => ({ message: 'Unauthorized' }) }))
  })

  it('shows the source, lists the built-ins, loads one, and asks the app to re-match', async () => {
    const wrapper = mount(ParentSetBar, { props: { images } })
    await flushPromises()
    expect(wrapper.get('[data-testid="parent-set-source"]').text()).toContain('CSS web colours')
    const options = wrapper.findAll('option').map((o) => o.text())
    expect(options.some((t) => t.startsWith('Human colour names'))).toBe(true)
    await wrapper.get('select').setValue('human-32')
    await wrapper.findAll('button').find((b) => b.text() === 'Load').trigger('click')
    const { parentColors, source } = useParentColors()
    expect(source.value).toMatchObject({ id: 'human-32', version: 1 })
    expect(parentColors.value.find((c) => c.id === 'brown').hex).toBe('#653700')
    await wrapper.findAll('button').find((b) => b.text().startsWith('Re-match')).trigger('click')
    expect(wrapper.emitted('rematch')).toHaveLength(1)
  })

  it('derives a named set from the images and hands it up as the new working list', async () => {
    const wrapper = mount(ParentSetBar, { props: { images } })
    await flushPromises()
    await wrapper.findAll('button').find((b) => b.text().startsWith('Derive')).trigger('click')
    const emitted = wrapper.emitted('update:colors')
    expect(emitted).toHaveLength(1)
    const list = emitted[0][0]
    expect(list).toHaveLength(5) // min(16, 5 swatches)
    expect(list.every((c) => c.id && c.name && /^#[0-9A-F]{6}$/.test(c.hex))).toBe(true)
    expect(wrapper.get('[data-testid="parent-set-message"]').text()).toMatch(/Derived 5 parent colours/)
  })

  it('reports a failed save without changing the source', async () => {
    const wrapper = mount(ParentSetBar, { props: { images: [] } })
    await flushPromises()
    await wrapper.findAll('button').find((b) => b.text().startsWith('Save as version')).trigger('click')
    await wrapper.get('input[type="text"]').setValue('Workshop')
    await wrapper.findAll('button').find((b) => b.text().startsWith('Save v')).trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="parent-set-message"]').text()).toMatch(/Could not save/)
    expect(useParentColors().source.value.id).toBe('css-32')
  })
})
