import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import axios from 'axios'
import ImageControls from '@/components/organisms/ImageControls.vue'
import { usePresets, idlePresetStatus } from '@/composables/usePresets'
import { __resetNuxtState } from '#app'

vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

// Made-up data: no painting, no client preset.
const analysed = (name) => ({ name, sourceImage: `https://files.example/${name}`, colors: [{ color: '#112233', percentage: 100 }], analysisSettings: { k: 3 }, metadata: {} })
const file = (name) => new File(['x'], name, { type: 'image/png' })

const mountControls = (props = {}) =>
  mount(ImageControls, {
    props: { isProcessing: false, colors: [], presets: [], currentImages: [], presetStatus: idlePresetStatus(), ...props },
    global: { stubs: { OrganismsParentSetBar: true, OrganismsParentColors: true } },
  })

const choose = async (wrapper, files) => {
  const input = wrapper.get('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  await input.trigger('change')
}

describe('ImageControls', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetNuxtState()
    vi.clearAllMocks()
    axios.get.mockResolvedValue({ data: { data: [] } })
    axios.post.mockResolvedValue({ data: { data: { id: 'new' } } })
  })

  it('hands the chosen files over once: after Analyze the list is empty and the button is off', async () => {
    const wrapper = mountControls()
    expect(wrapper.get('[data-testid="analyze"]').attributes('disabled')).toBeDefined()

    await choose(wrapper, [file('a.png'), file('b.png')])
    expect(wrapper.text()).toContain('a.png')
    await wrapper.get('[data-testid="analyze"]').trigger('click')

    const sent = wrapper.emitted('analyze')
    expect(sent).toHaveLength(1)
    expect(sent[0][0].files.map((f) => f.name)).toEqual(['a.png', 'b.png'])
    expect(wrapper.text()).not.toContain('a.png')
    expect(wrapper.get('[data-testid="analyze"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="analyze"]').trigger('click')
    expect(wrapper.emitted('analyze')).toHaveLength(1)
  })

  it('offers Save as Preset only when there are images on screen, not as soon as a file is chosen', async () => {
    const wrapper = mountControls()
    await choose(wrapper, [file('a.png')])
    expect(wrapper.get('[data-testid="save-as-preset"]').attributes('disabled')).toBeDefined()

    await wrapper.setProps({ currentImages: [analysed('a.png')] })
    expect(wrapper.get('[data-testid="save-as-preset"]').attributes('disabled')).toBeUndefined()
  })

  it('saves the images on screen, and says so when they were not in a preset yet', async () => {
    const wrapper = mountControls({ currentImages: [analysed('a.png'), analysed('b.png')] })
    await wrapper.get('[data-testid="save-as-preset"]').trigger('click')
    await wrapper.get('input[placeholder="Enter preset name"]').setValue('Room 7')
    await wrapper.findAll('button').find((b) => b.text() === 'Save Preset').trigger('click')
    await flushPromises()

    const sent = axios.post.mock.calls[0][1].data
    expect(sent.Name).toBe('Room 7')
    expect(sent.processed_images.map((i) => i.name)).toEqual(['a.png', 'b.png'])
    expect(wrapper.emitted('looseImagesSaved')).toHaveLength(1)
    expect(wrapper.find('input[placeholder="Enter preset name"]').exists()).toBe(false)
  })

  it('saves the loaded preset\'s images when a preset is on screen, and leaves the other list alone', async () => {
    const loaded = { id: 'p1', attributes: { Name: 'Room 1', processed_images: [analysed('in-preset.png')] } }
    usePresets().handleLoadPreset(loaded)
    const wrapper = mountControls({ currentImages: usePresets().activePresetImages.value })
    await wrapper.get('[data-testid="save-as-preset"]').trigger('click')
    await wrapper.get('input[placeholder="Enter preset name"]').setValue('Room 1 copy')
    await wrapper.findAll('button').find((b) => b.text() === 'Save Preset').trigger('click')
    await flushPromises()

    expect(axios.post.mock.calls[0][1].data.processed_images.map((i) => i.name)).toEqual(['in-preset.png'])
    expect(wrapper.emitted('looseImagesSaved')).toBeUndefined()
  })
})
