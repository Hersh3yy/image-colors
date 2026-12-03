import { describe, it, expect, vi, beforeEach } from 'vitest'
import { usePresets, isStoredImage, idlePresetStatus } from '@/composables/usePresets'
import { useNotifications } from '@/composables/useNotifications'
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

/** What the app told the user, as [message, type] pairs. */
const said = () => useNotifications().notifications.value.map((n) => [n.message, n.type])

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

    const ok = await saver.saveAsPreset({ name: ' Room 2 ', images: [stored('a.jpg'), fresh('b.png'), stored('c.jpg')] })

    expect(ok).toBe(true)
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
    expect(said()).toEqual([['Preset "Room 2" created and loaded', 'success']])
    expect(saver.presetStatus.value).toEqual(idlePresetStatus())
    expect(saver.presets.value.map((p) => p.attributes.Name)).toEqual(['Room 2'])
  })

  it('resolves only when the save is done, and lets no second save start meanwhile', async () => {
    const http = fakeHttp()
    let release
    http.post.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve({ data: { data: { id: 'new' } } }) }))
    const presets = usePresets({ http })

    let done = false
    const saving = presets.saveAsPreset({ name: 'Room 2', images: [stored('a.jpg')] }).then((ok) => { done = ok })
    await vi.waitFor(() => expect(http.post).toHaveBeenCalledTimes(1))
    expect(done).toBe(false)
    expect(presets.presetStatus.value.isCreating).toBe(true)
    expect(await presets.saveAsPreset({ name: 'Again', images: [stored('a.jpg')] })).toBe(false)
    expect(await presets.savePreset([stored('a.jpg')])).toBe(false)
    expect(http.post).toHaveBeenCalledTimes(1)

    release()
    await saving
    expect(done).toBe(true)
    expect(presets.presetStatus.value.isCreating).toBe(false)
  })

  it('makes a new preset the loaded one, so the next save goes to it and not to the one it was copied from', async () => {
    const http = fakeHttp([serverPreset('p1', 'Room 1', [stored('a.jpg')])])
    const presets = usePresets({ http })
    await presets.loadPresets()
    presets.handleLoadPreset(presets.presets.value[0])

    await presets.saveAsPreset({ name: 'Room 1 copy', images: presets.activePresetImages.value })
    expect(presets.activePreset.value.attributes.Name).toBe('Room 1 copy')
    const copyId = presets.activePreset.value.id
    expect(copyId).not.toBe('p1')

    await presets.savePreset(presets.activePresetImages.value)
    expect(http.put.mock.calls[0][0]).toBe(`/.netlify/functions/presets/${copyId}`)
  })

  it('uploads a new image once: after a save the image on screen carries its stored address', async () => {
    const http = fakeHttp([serverPreset('p1', 'Room 1', [stored('a.jpg')])])
    const upload = uploadTo()
    const presets = usePresets({ http, upload })
    await presets.loadPresets()
    presets.handleLoadPreset(presets.presets.value[0])
    presets.activePresetImages.value.push(fresh('new.png'))

    const onScreen = presets.activePresetImages.value
    const firstImage = onScreen[0]
    await presets.savePreset(onScreen)
    expect(presets.activePresetImages.value.map((i) => i.sourceImage)).toEqual(['https://files.example/a.jpg', 'https://files.example/up/new.png'])
    // the same objects as before the save: nothing on screen has to be drawn again
    expect(presets.activePresetImages.value).toBe(onScreen)
    expect(presets.activePresetImages.value[0]).toBe(firstImage)
    expect(presets.hasUnsavedChanges.value).toBe(false)
    await presets.savePreset(presets.activePresetImages.value)
    expect(upload).toHaveBeenCalledTimes(1)
    expect(http.put).toHaveBeenCalledTimes(2)
  })

  it('still shows the saved preset when the list could not be refreshed', async () => {
    const http = fakeHttp()
    http.get.mockRejectedValue(new Error('Network Error'))
    const presets = usePresets({ http, upload: uploadTo() })
    expect(await presets.saveAsPreset({ name: 'Room 5', images: [fresh('x.png')] })).toBe(true)
    expect(presets.activePreset.value).toMatchObject({ id: 'id-1', attributes: { Name: 'Room 5' } })
    expect(presets.activePresetImages.value[0].sourceImage).toBe('https://files.example/up/x.png')
  })

  it('keeps changes on screen out of the list of saved presets until they are saved', async () => {
    const http = fakeHttp([serverPreset('p1', 'Room 1', [stored('a.jpg'), stored('b.jpg')])])
    const presets = usePresets({ http })
    await presets.loadPresets()
    presets.handleLoadPreset(presets.presets.value[0])
    presets.activePresetImages.value.pop()
    presets.activePresetImages.value[0].colors[0].color = '#FFFFFF'
    expect(presets.presets.value[0].attributes.processed_images).toHaveLength(2)
    expect(presets.presets.value[0].attributes.processed_images[0].colors[0].color).toBe('#112233')
    presets.handleLoadPreset(presets.presets.value[0])
    expect(presets.activePresetImages.value).toHaveLength(2)
  })

  it('knows when the loaded preset shows something that is not saved, and forgets it after a save or a reload', async () => {
    const http = fakeHttp([serverPreset('p1', 'Room 1', [stored('a.jpg'), stored('b.jpg')])])
    const presets = usePresets({ http })
    expect(presets.hasUnsavedChanges.value).toBe(false) // nothing loaded
    await presets.loadPresets()
    presets.handleLoadPreset(presets.presets.value[0])
    expect(presets.hasUnsavedChanges.value).toBe(false)

    presets.activePresetImages.value[0].colors[0].parent = { id: 'tan', name: 'Tan', corrected: true }
    expect(presets.hasUnsavedChanges.value).toBe(true)
    expect(usePresets({ http }).hasUnsavedChanges.value).toBe(true) // every caller sees it

    await presets.savePreset(presets.activePresetImages.value)
    expect(presets.hasUnsavedChanges.value).toBe(false)

    presets.activePresetImages.value.pop()
    expect(presets.hasUnsavedChanges.value).toBe(true)
    presets.handleLoadPreset(presets.presets.value[0]) // loading it again gives the saved one
    expect(presets.hasUnsavedChanges.value).toBe(false)
    expect(presets.activePresetImages.value).toHaveLength(2)
  })

  it('stays marked unsaved when the save failed', async () => {
    const http = fakeHttp([serverPreset('p1', 'Room 1', [stored('a.jpg')])])
    http.put.mockRejectedValueOnce(new Error('Network Error'))
    const presets = usePresets({ http })
    await presets.loadPresets()
    presets.handleLoadPreset(presets.presets.value[0])
    presets.activePresetImages.value[0].name = 'renamed.jpg'
    expect(await presets.savePreset(presets.activePresetImages.value)).toBe(false)
    expect(presets.hasUnsavedChanges.value).toBe(true)
    expect(presets.activePresetImages.value[0].name).toBe('renamed.jpg')
  })

  it('writes nothing when one image cannot be uploaded, and names it', async () => {
    const http = fakeHttp()
    const refused = Object.assign(new Error('not an image'), { status: 415 })
    const upload = vi.fn(async (img) => {
      if (img.name === 'bad.png') throw refused
      return { ...img, sourceImage: `https://files.example/up/${img.name}` }
    })
    const { saveAsPreset, presetStatus } = usePresets({ http, upload, retryDelayMs: 0 })

    const ok = await saveAsPreset({ name: 'Room 3', images: [fresh('ok.png'), fresh('bad.png')] })

    expect(ok).toBe(false)
    expect(http.post).not.toHaveBeenCalled()
    expect(said()).toEqual([['Failed to create preset: "bad.png" could not be uploaded (not an image)', 'error']])
    expect(upload.mock.calls.filter(([img]) => img.name === 'bad.png')).toHaveLength(1) // a refusal is not retried
    expect(presetStatus.value).toEqual(idlePresetStatus())
  })

  it('refuses to save an empty preset or one without a name', async () => {
    const http = fakeHttp()
    const { saveAsPreset } = usePresets({ http })
    expect(await saveAsPreset({ name: 'Empty', images: [] })).toBe(false)
    expect(await saveAsPreset({ name: '   ', images: [stored('a.jpg')] })).toBe(false)
    expect(http.post).not.toHaveBeenCalled()
    expect(said()).toEqual([
      ['Failed to create preset: there are no images to save', 'error'],
      ['Failed to create preset: the preset needs a name', 'error'],
    ])
  })

  it('updates the loaded preset with all its images, uploading the new one first', async () => {
    const http = fakeHttp([serverPreset('p1', 'Room 1', [stored('a.jpg')])])
    const upload = uploadTo()
    const presets = usePresets({ http, upload })
    await presets.loadPresets()
    presets.handleLoadPreset(presets.presets.value[0])

    const ok = await presets.savePreset([stored('a.jpg'), fresh('new.png')])

    expect(ok).toBe(true)
    expect(http.put.mock.calls[0][0]).toBe('/.netlify/functions/presets/p1')
    expect(http.put.mock.calls[0][1].data.processed_images.map((i) => i.sourceImage)).toEqual([
      'https://files.example/a.jpg',
      'https://files.example/up/new.png',
    ])
    expect(upload).toHaveBeenCalledTimes(1)
    expect(said()).toEqual([['Preset saved', 'success']])
  })

  it('passes on what the server said when the write is refused', async () => {
    const http = fakeHttp()
    http.post.mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 422'), { response: { status: 422, data: { message: 'Could not save "a.jpg": title is required' } } }))
    expect(await usePresets({ http }).saveAsPreset({ name: 'Room 4', images: [stored('a.jpg')] })).toBe(false)
    expect(said()).toEqual([['Failed to create preset: Could not save "a.jpg": title is required', 'error']])
  })

  it('deletes the loaded preset and clears it from the screen', async () => {
    const http = fakeHttp([serverPreset('p1', 'Room 1', [stored('a.jpg')])])
    const presets = usePresets({ http })
    await presets.loadPresets()
    presets.handleLoadPreset(presets.presets.value[0])
    expect(await presets.deletePreset()).toBe(true)
    expect(http.delete.mock.calls[0][1]).toEqual({ params: { presetId: 'p1' } })
    expect(presets.activePreset.value).toBeNull()
    expect(presets.activePresetImages.value).toEqual([])
    expect(presets.presets.value).toEqual([])
    expect(said()).toEqual([['Preset deleted', 'success']])
  })

  it('keeps the preset on screen when it could not be deleted', async () => {
    const http = fakeHttp([serverPreset('p1', 'Room 1', [stored('a.jpg')])])
    http.delete.mockRejectedValueOnce(new Error('Network Error'))
    const presets = usePresets({ http })
    await presets.loadPresets()
    presets.handleLoadPreset(presets.presets.value[0])
    expect(await presets.deletePreset()).toBe(false)
    expect(presets.activePreset.value.id).toBe('p1')
    expect(said()).toEqual([['Failed to delete preset: Network Error', 'error']])
    expect(presets.presetStatus.value).toEqual(idlePresetStatus())
  })
})
