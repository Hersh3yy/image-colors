import { describe, it, expect, vi, beforeEach } from 'vitest'
import { usePresets, isStoredImage, idlePresetStatus } from '@/composables/usePresets'
import { __resetNuxtState } from '#app'

// Made-up images: two already in storage, one fresh from this browser.
const image = (name, sourceImage) => ({ name, sourceImage, colors: [{ color: '#112233', percentage: 100 }], analysisSettings: { k: 3 }, metadata: {} })
const stored = (name) => image(name, `https://files.example/${name}`)
const fresh = (name) => image(name, `blob:http://localhost/${name}`)

const serverPreset = (id, name, images) => ({ id, attributes: { Name: name, processed_images: images, sourceImage: images[0]?.sourceImage || null } })

/** A stand-in for the presets function: keeps what was sent, lists what it holds. */
const fakeHttp = (initial = []) => {
  const held = [...initial]
  return {
    held,
    get: vi.fn(async () => ({ data: { data: held } })),
    post: vi.fn(async (url, body) => {
      const preset = serverPreset(`id-${held.length + 1}`, body.data.Name, body.data.processed_images)
      held.push(preset)
      return { data: { data: { id: preset.id, attributes: { Name: preset.attributes.Name } } } }
    }),
    put: vi.fn(async (url, body) => {
      const id = url.split('/').pop()
      const index = held.findIndex((p) => p.id === id)
      held[index] = serverPreset(id, body.data.Name, body.data.processed_images)
      return { data: { data: { id } } }
    }),
    delete: vi.fn(async (url, { params }) => {
      held.splice(held.findIndex((p) => p.id === params.presetId), 1)
      return { data: {} }
    }),
  }
}

const uploadTo = (base = 'https://files.example/up') => vi.fn(async (img) => ({ ...img, sourceImage: `${base}/${img.name}` }))

describe('usePresets', () => {
  beforeEach(() => {
    __resetNuxtState()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('tells a stored image from one that only lives in this browser', () => {
    expect(isStoredImage(stored('a.jpg'))).toBe(true)
    expect(isStoredImage(fresh('a.jpg'))).toBe(false)
    expect(isStoredImage({ name: 'x' })).toBe(false)
  })

  it('is one state for every caller', async () => {
    const http = fakeHttp([serverPreset('p1', 'Room 1', [stored('a.jpg')])])
    const first = usePresets({ http })
    const second = usePresets({ http })
    await first.loadPresets()
    first.handleLoadPreset(first.presets.value[0])
    expect(second.presets.value).toHaveLength(1)
    expect(second.activePreset.value.id).toBe('p1')
    expect(second.activePresetImages.value.map((i) => i.name)).toEqual(['a.jpg'])
    expect(second.presetStatus).toBe(first.presetStatus)
  })

  it('counts every image of a save, uploads only the ones not in storage, and ends idle', async () => {
    const http = fakeHttp()
    const upload = uploadTo()
    const saver = usePresets({ http, upload })
    const watcher = usePresets({ http, upload })
    let duringWrite = null
    http.post.mockImplementationOnce(async (url, body) => {
      duringWrite = { ...watcher.presetStatus.value }
      http.held.push(serverPreset('new', body.data.Name, body.data.processed_images))
      return { data: { data: { id: 'new' } } }
    })
    const onSuccess = vi.fn()
    const onError = vi.fn()

    await saver.handleSaveAsPreset({ name: 'Room 2', images: [stored('a.jpg'), fresh('b.png'), stored('c.jpg')] }, onSuccess, onError)

    expect(upload).toHaveBeenCalledTimes(1)
    expect(upload.mock.calls[0][0].name).toBe('b.png')
    expect(duringWrite).toMatchObject({ isCreating: true, total: 3, current: 3, failed: [] })
    const sent = http.post.mock.calls[0][1].data
    expect(sent.Name).toBe('Room 2')
    expect(sent.processed_images.map((i) => i.sourceImage)).toEqual([
      'https://files.example/a.jpg',
      'https://files.example/up/b.png',
      'https://files.example/c.jpg',
    ])
    expect(onSuccess).toHaveBeenCalledWith('Preset created successfully')
    expect(onError).not.toHaveBeenCalled()
    expect(saver.presetStatus.value).toEqual(idlePresetStatus())
    expect(saver.presets.value.map((p) => p.attributes.Name)).toEqual(['Room 2'])
  })

  it('writes nothing when one image cannot be uploaded, and names it', async () => {
    const http = fakeHttp()
    const refused = Object.assign(new Error('not an image'), { status: 415 })
    const upload = vi.fn(async (img) => {
      if (img.name === 'bad.png') throw refused
      return { ...img, sourceImage: `https://files.example/up/${img.name}` }
    })
    const { handleSaveAsPreset, presetStatus } = usePresets({ http, upload, retryDelayMs: 0 })
    const onSuccess = vi.fn()
    const onError = vi.fn()

    await handleSaveAsPreset({ name: 'Room 3', images: [fresh('ok.png'), fresh('bad.png')] }, onSuccess, onError)

    expect(http.post).not.toHaveBeenCalled()
    expect(onSuccess).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalledWith('Failed to create preset: "bad.png" could not be uploaded (not an image)')
    expect(upload.mock.calls.filter(([img]) => img.name === 'bad.png')).toHaveLength(1) // a refusal is not retried
    expect(presetStatus.value).toEqual(idlePresetStatus())
  })

  it('refuses to save an empty preset', async () => {
    const http = fakeHttp()
    const onError = vi.fn()
    await usePresets({ http }).handleSaveAsPreset({ name: 'Empty', images: [] }, vi.fn(), onError)
    expect(http.post).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalledWith('Failed to create preset: there are no images to save')
  })

  it('updates the loaded preset with all its images, uploading the new one first', async () => {
    const http = fakeHttp([serverPreset('p1', 'Room 1', [stored('a.jpg')])])
    const upload = uploadTo()
    const presets = usePresets({ http, upload })
    await presets.loadPresets()
    presets.handleLoadPreset(presets.presets.value[0])
    const onSuccess = vi.fn()

    await presets.handleSavePreset([stored('a.jpg'), fresh('new.png')], onSuccess, vi.fn())

    expect(http.put.mock.calls[0][0]).toBe('/.netlify/functions/presets/p1')
    expect(http.put.mock.calls[0][1].data.processed_images.map((i) => i.sourceImage)).toEqual([
      'https://files.example/a.jpg',
      'https://files.example/up/new.png',
    ])
    expect(upload).toHaveBeenCalledTimes(1)
    expect(onSuccess).toHaveBeenCalledWith('Preset saved successfully')
  })

  it('passes on what the server said when the write is refused', async () => {
    const http = fakeHttp()
    http.post.mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 422'), { response: { status: 422, data: { message: 'Could not save "a.jpg": title is required' } } }))
    const onError = vi.fn()
    await usePresets({ http }).handleSaveAsPreset({ name: 'Room 4', images: [stored('a.jpg')] }, vi.fn(), onError)
    expect(onError).toHaveBeenCalledWith('Failed to create preset: Could not save "a.jpg": title is required')
  })

  it('deletes the loaded preset and clears it from the screen', async () => {
    const http = fakeHttp([serverPreset('p1', 'Room 1', [stored('a.jpg')])])
    const presets = usePresets({ http })
    await presets.loadPresets()
    presets.handleLoadPreset(presets.presets.value[0])
    const onSuccess = vi.fn()
    await presets.handleDeletePreset(onSuccess, vi.fn())
    expect(http.delete.mock.calls[0][1]).toEqual({ params: { presetId: 'p1' } })
    expect(presets.activePreset.value).toBeNull()
    expect(presets.activePresetImages.value).toEqual([])
    expect(presets.presets.value).toEqual([])
    expect(onSuccess).toHaveBeenCalledWith('Preset deleted successfully')
  })
})
