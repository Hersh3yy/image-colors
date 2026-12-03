import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import axios from 'axios'
import ActivePreset from '@/components/organisms/ActivePreset.vue'
import { usePresets } from '@/composables/usePresets'
import { useNotifications } from '@/composables/useNotifications'
import { __resetNuxtState } from '#app'

vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

// A made-up preset whose one image is already in storage (so nothing is uploaded).
const images = [{ name: 'a.jpg', sourceImage: 'https://files.example/a.jpg', colors: [{ color: '#112233', percentage: 100 }], analysisSettings: { k: 3 }, metadata: {} }]
const preset = { id: 'p1', attributes: { Name: 'Room 1', processed_images: images } }

/** A request that stays open until the test lets it answer. */
const held = () => {
  let release
  const promise = new Promise((resolve) => { release = (value = { data: { data: { id: 'p1' } } }) => resolve(value) })
  return { promise, release }
}

const mountPreset = () => {
  usePresets().handleLoadPreset(preset)
  return mount(ActivePreset, {
    props: { preset, images, parentColors: [] },
    global: { stubs: { OrganismsImageAnalysisResult: true } },
  })
}
const button = (wrapper, text) => wrapper.findAll('button').find((b) => b.text().startsWith(text))

describe('ActivePreset', () => {
  beforeEach(() => {
    __resetNuxtState()
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    axios.get.mockResolvedValue({ data: { data: [preset] } })
  })

  it('shows "Saving..." and blocks every button until the save is done', async () => {
    const request = held()
    axios.put.mockReturnValueOnce(request.promise)
    const wrapper = mountPreset()

    await wrapper.get('[data-testid="save-changes"]').trigger('click')
    await flushPromises()
    const save = wrapper.get('[data-testid="save-changes"]')
    expect(save.text()).toContain('Saving...')
    expect(save.attributes('disabled')).toBeDefined()
    expect(button(wrapper, 'Save as New').attributes('disabled')).toBeDefined()
    expect(button(wrapper, 'Delete Preset').attributes('disabled')).toBeDefined()

    // a second click while it runs does not start a second save
    await save.trigger('click')
    expect(axios.put).toHaveBeenCalledTimes(1)

    request.release()
    await flushPromises()
    expect(wrapper.get('[data-testid="save-changes"]').text()).toBe('Save Changes')
    expect(wrapper.get('[data-testid="save-changes"]').attributes('disabled')).toBeUndefined()
    expect(useNotifications().notifications.value.map((n) => n.message)).toEqual(['Preset saved'])
  })

  it('keeps the Save as New window open until the copy is written', async () => {
    const request = held()
    axios.post.mockReturnValueOnce(request.promise)
    const wrapper = mountPreset()

    await button(wrapper, 'Save as New').trigger('click')
    await wrapper.get('input[type="text"]').setValue('Room 1 copy')
    await button(wrapper, 'Save Preset').trigger('click')
    await flushPromises()
    expect(wrapper.find('input[type="text"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Saving...')

    request.release({ data: { data: { id: 'p2' } } })
    await flushPromises()
    expect(wrapper.find('input[type="text"]').exists()).toBe(false)
    expect(axios.post.mock.calls[0][1].data.Name).toBe('Room 1 copy')
  })

  it('keeps the window and the typed name when the copy could not be written', async () => {
    axios.post.mockRejectedValueOnce(Object.assign(new Error('Request failed'), { response: { data: { message: 'VAMS said no' } } }))
    const wrapper = mountPreset()

    await button(wrapper, 'Save as New').trigger('click')
    await wrapper.get('input[type="text"]').setValue('Room 1 copy')
    await button(wrapper, 'Save Preset').trigger('click')
    await flushPromises()

    expect(wrapper.get('input[type="text"]').element.value).toBe('Room 1 copy')
    expect(useNotifications().notifications.value.map((n) => [n.message, n.type])).toEqual([['Failed to create preset: VAMS said no', 'error']])
  })

  it('closes the delete window only when the preset is gone', async () => {
    const request = held()
    axios.delete.mockReturnValueOnce(request.promise)
    axios.get.mockResolvedValue({ data: { data: [] } })
    const wrapper = mountPreset()

    await button(wrapper, 'Delete Preset').trigger('click')
    const confirm = wrapper.findAll('button').filter((b) => b.text() === 'Delete')[0]
    await confirm.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Deleting...')
    expect(wrapper.text()).toContain('This action cannot be undone')

    request.release({ data: {} })
    await flushPromises()
    expect(wrapper.text()).not.toContain('This action cannot be undone')
    expect(usePresets().activePreset.value).toBeNull()
  })

  it('marks the preset as soon as something on screen differs from what is saved', async () => {
    const wrapper = mountPreset()
    expect(wrapper.find('[data-testid="unsaved-changes"]').exists()).toBe(false)
    usePresets().activePresetImages.value[0].colors[0].color = '#FFFFFF'
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="unsaved-changes"]').text()).toBe('Unsaved changes')
  })
})
