import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'

// The gateway is CommonJS (Netlify bundles it with esbuild); load it natively.
const require = createRequire(import.meta.url)
const { createVamsGateway, isVamsId } = require('../../netlify/functions/shared/vams.js')

const PRESET_TYPE = '11111111-1111-4111-8111-111111111111'
const IMAGE_TYPE = '22222222-2222-4222-8222-222222222222'
const SET_TYPE = '33333333-3333-4333-8333-333333333333'
const JUDGEMENT_TYPE = '44444444-4444-4444-8444-444444444444'
const P1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const S1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

/** A fake VAMS: records calls, answers like the real API. */
const fakeVams = ({ presets = [], images = [], sets = [], judgements = [], failPostWhen = null } = {}) => {
  const calls = []
  let created = 0
  const byType = {
    preset: { entries: presets, entry_type: { id: PRESET_TYPE, slug: 'preset' } },
    'processed-image': { entries: images, entry_type: { id: IMAGE_TYPE, slug: 'processed-image' } },
    'parent-colors': { entries: sets, entry_type: { id: SET_TYPE, slug: 'parent-colors' } },
    judgement: { entries: judgements, entry_type: { id: JUDGEMENT_TYPE, slug: 'judgement' } },
  }
  const http = {
    async get(url) {
      calls.push(['get', url])
      const type = url.replace('/entries/by-type/', '')
      return { data: { data: byType[type] } }
    },
    async post(url, body) {
      calls.push(['post', url, body])
      if (failPostWhen && failPostWhen(body)) {
        const error = new Error('Request failed with status code 429')
        error.response = { status: 429, data: { message: 'Too Many Attempts.' } }
        throw error
      }
      const id = `cccccccc-cccc-4ccc-8ccc-${String(++created).padStart(12, '0')}`
      return { data: { data: { id, title: body.title, content: body.content, created_at: '2026-10-30T10:00:00.000Z' } } }
    },
    async put(url, body) { calls.push(['put', url, body]); return { data: { data: {} } } },
    async delete(url) { calls.push(['delete', url]); return { data: {} } },
  }
  return { http, calls }
}

describe('fetchPresetsFromVams', () => {
  it('re-stitches images under their preset, sorted by order, with metadata rebuilt from the stored colours', async () => {
    const images = [
      { id: 'i2', title: 'second.jpg', order: 2, content: { preset: [P1], colors: [{ color: '#111111', parent: { id: 'black', name: 'Black', problematic: false } }], analysis_settings: { k: 13 }, average_confidence: 80 } },
      { id: 'i1', title: 'first.jpg', order: 1, content: { preset: [P1], parent_colors: [S1], colors: [{ color: '#826644', parent: { id: 'gray', name: 'Gray', problematic: true } }], analysis_settings: {} } },
      { id: 'orphan', title: 'orphan.jpg', order: 0, content: { preset: [], colors: [] } },
    ]
    const { http } = fakeVams({ presets: [{ id: P1, title: 'Room 1' }], images })
    const gw = createVamsGateway({ http })
    const { data } = await gw.fetchPresetsFromVams()
    expect(data).toHaveLength(1)
    expect(data[0]).toMatchObject({ id: P1, attributes: { Name: 'Room 1' } })
    const processed = data[0].attributes.processed_images
    expect(processed.map((i) => i.name)).toEqual(['first.jpg', 'second.jpg'])
    expect(processed[0].metadata).toEqual({ problematicMatches: [{ color: '#826644', parent: { id: 'gray', name: 'Gray', problematic: true } }], averageConfidence: null, parentSet: { id: S1 } })
    expect(processed[1].metadata).toEqual({ problematicMatches: [], averageConfidence: 80, parentSet: null })
  })

  it('reads back a built-in parent set recorded with the analysis settings', async () => {
    const images = [{ id: 'i1', title: 'a.jpg', order: 1, content: { preset: [P1], colors: [], analysis_settings: { k: 13, parentSet: { id: 'css-32', version: 0, name: 'CSS web colours (legacy)' } } } }]
    const { http } = fakeVams({ presets: [{ id: P1, title: 'Room' }], images })
    const { data } = await createVamsGateway({ http }).fetchPresetsFromVams()
    expect(data[0].attributes.processed_images[0].metadata.parentSet).toEqual({ id: 'css-32', version: 0, name: 'CSS web colours (legacy)' })
  })
})

describe('createPresetInVams', () => {
  it('posts the preset, then one entry per image with the relation, the set stamp and the counts; type ids are fetched once per slug', async () => {
    const { http, calls } = fakeVams()
    const gw = createVamsGateway({ http })
    const image = {
      name: 'a.jpg', sourceImage: 'https://x/a.jpg', colors: [{ color: '#111111', parent: { id: 'black', problematic: true } }, { color: '#eeeeee', parent: { id: 'white', problematic: false } }],
      analysisSettings: { k: 13 }, metadata: { parentSet: { id: S1, version: 1 }, averageConfidence: 77.5, problematicMatches: [{ color: '#111111' }] },
    }
    const result = await gw.createPresetInVams({ Name: 'New', processed_images: [image, { ...image, name: 'b.jpg', metadata: { parentSet: { id: 'local', version: 0 } } }] })
    expect(result.data.attributes.Name).toBe('New')
    const posts = calls.filter((c) => c[0] === 'post')
    expect(posts).toHaveLength(3)
    expect(posts[0][2]).toMatchObject({ entry_type_id: PRESET_TYPE, title: 'New' })
    expect(posts[1][2]).toMatchObject({ entry_type_id: IMAGE_TYPE, title: 'a.jpg', content: { preset: [result.data.id], parent_colors: [S1], average_confidence: 77.5, problematic_count: 1, source_image_url: 'https://x/a.jpg' } })
    expect(posts[2][2].content.parent_colors).toEqual([]) // 'local' is not a VAMS set…
    expect(posts[2][2].content.analysis_settings.parentSet).toEqual({ id: 'local', version: 0, name: '' }) // …but it is recorded
    expect(posts[2][2].content.problematic_count).toBe(1) // counted from the colours when no list is given
    expect(calls.filter((c) => c[0] === 'get')).toHaveLength(2) // preset + processed-image type lookups, once each
  })
})

describe('parent sets', () => {
  it('lists versions newest first and creates a version with only id/name/hex per colour', async () => {
    const sets = [
      { id: S1, title: 'Human colour names', created_at: '2026-10-30T09:00:00.000Z', content: { version: 1, colors: [{ id: 'red', name: 'Red', hex: '#E50000' }], notes: 'xkcd' } },
      { id: 'older', title: 'CSS', created_at: '2025-03-01T00:00:00.000Z', content: { version: 0, colors: [] } },
    ]
    const { http, calls } = fakeVams({ sets })
    const gw = createVamsGateway({ http })
    const list = await gw.fetchParentSetsFromVams()
    expect(list.map((s) => s.id)).toEqual([S1, 'older'])
    expect(list[0]).toMatchObject({ name: 'Human colour names', version: 1, notes: 'xkcd' })
    const created = await gw.createParentSetInVams({ name: 'Benjamin v2', version: 2, colors: [{ id: 'ochre', name: 'Ochre', hex: '#CC7722', lab: [1, 2, 3], exemplars: [] }], notes: 'workshop' })
    const post = calls.find((c) => c[0] === 'post')
    expect(post[2]).toEqual({ entry_type_id: SET_TYPE, title: 'Benjamin v2', content: { version: 2, colors: [{ id: 'ochre', name: 'Ochre', hex: '#CC7722' }], notes: 'workshop' } })
    expect(created).toMatchObject({ name: 'Benjamin v2', version: 2, colors: [{ id: 'ochre' }] })
    expect(isVamsId(created.id)).toBe(true)
    await expect(gw.createParentSetInVams({ name: 'x', colors: [] })).rejects.toThrow(/needs a name and colours/)
  })
})

describe('updatePresetInVams', () => {
  it('creates the new images before deleting the old ones, so a failure half-way never empties the preset', async () => {
    const images = [{ id: 'old-1', title: 'old.jpg', order: 1, content: { preset: [P1], colors: [] } }]
    const { http, calls } = fakeVams({ presets: [{ id: P1, title: 'Room' }], images })
    const gw = createVamsGateway({ http })
    await gw.updatePresetInVams(P1, { Name: 'Room renamed', processed_images: [{ name: 'n1.jpg', colors: [] }, { name: 'n2.jpg', colors: [] }] })
    const sequence = calls.map((c) => `${c[0]} ${c[1]}`)
    // It reads first (the old images, and how much room VAMS has), then writes.
    expect(sequence).toEqual([
      'get /entries/by-type/processed-image',
      `put /entries/${P1}`,
      'post /entries',
      'post /entries',
      'delete /entries/old-1',
    ])
    expect(calls[1][2]).toEqual({ title: 'Room renamed' })
  })
})

describe('judgements', () => {
  const play = { localId: 'l1', hex: '#826644', parentId: 'brown', parentName: 'Brown', parentHex: '#653700', suggestedParentId: 'gray', comparer: { id: 'deltaE2000', version: 1 }, parentSet: { id: S1, version: 1, name: 'Human colour names' }, source: 'play', participant: 'p-abc', context: { margin: 1.0, alternatives: ['gray', 'olive', 'brown'] } }

  it('stores one entry per judgement with the set relation, and reports failures without stopping', async () => {
    const { http, calls } = fakeVams({ failPostWhen: (body) => body.content?.swatch_hex === '#000001' })
    const gw = createVamsGateway({ http })
    const { created, failed } = await gw.createJudgementsInVams([
      play,
      { ...play, localId: 'l2', hex: '#000001' },                                    // VAMS says 429
      { localId: 'l3', hex: '#123456', parentId: 'x', source: 'play' },               // incomplete: never sent
      { ...play, localId: 'l4', hex: '#5A98C2', parentSet: { id: 'local', version: 0, name: 'draft' }, suggestedParentId: null, comparer: null, participant: null, context: {} },
    ])
    const posts = calls.filter((c) => c[0] === 'post')
    expect(posts).toHaveLength(3)
    expect(posts[0][2]).toEqual({
      entry_type_id: JUDGEMENT_TYPE,
      title: '#826644 → Brown',
      content: {
        swatch_hex: '#826644', chosen_parent_id: 'brown', chosen_parent_name: 'Brown', chosen_parent_hex: '#653700',
        parent_colors: [S1], source: 'play', suggested_parent_id: 'gray', comparer: 'deltaE2000@1',
        parent_set: { id: S1, version: 1, name: 'Human colour names' }, participant: 'p-abc', context: { margin: 1.0, alternatives: ['gray', 'olive', 'brown'] },
      },
    })
    expect(posts[2][2].content).toEqual({ swatch_hex: '#5A98C2', chosen_parent_id: 'brown', chosen_parent_name: 'Brown', chosen_parent_hex: '#653700', parent_colors: [], source: 'play', parent_set: { id: 'local', version: 0, name: 'draft' } })
    expect(created.map((j) => j.localId)).toEqual(['l1', 'l4'])
    expect(created[0]).toMatchObject({ hex: '#826644', parentId: 'brown', suggestedParentId: 'gray', comparer: { id: 'deltaE2000', version: 1 }, parentSet: { id: S1, version: 1 }, source: 'play' })
    expect(failed).toEqual([
      { index: 1, localId: 'l2', status: 429, message: 'Too Many Attempts.' },
      { index: 2, localId: 'l3', message: expect.stringMatching(/needs hex/) },
    ])
    expect(calls.filter((c) => c[0] === 'get')).toHaveLength(1) // the judgement type id, once
  })

  it('reads judgements back oldest first, falling back to the relation when no set object was stored', async () => {
    const judgements = [
      { id: 'j2', created_at: '2026-11-12T10:00:02.000Z', content: { swatch_hex: '#111111', chosen_parent_id: 'black', chosen_parent_name: 'Black', chosen_parent_hex: '#000000', parent_colors: [S1], source: 'review' } },
      { id: 'j1', created_at: '2026-11-12T10:00:01.000Z', content: { swatch_hex: '#826644', chosen_parent_id: 'brown', chosen_parent_name: 'Brown', chosen_parent_hex: '#653700', parent_set: { id: 'human-32', version: 1, name: 'Human' }, comparer: 'oklab@1', source: 'play', participant: 'p-abc' } },
    ]
    const { http } = fakeVams({ judgements })
    const list = await createVamsGateway({ http }).fetchJudgementsFromVams()
    expect(list.map((j) => j.id)).toEqual(['j1', 'j2'])
    expect(list[0]).toMatchObject({ hex: '#826644', parentId: 'brown', comparer: { id: 'oklab', version: 1 }, parentSet: { id: 'human-32', version: 1 }, participant: 'p-abc', suggestedParentId: null })
    expect(list[1]).toMatchObject({ parentSet: { id: S1 }, source: 'review', comparer: null, context: {} })
  })
})

describe('all-or-nothing saves', () => {
  const rejectSecond = (body) => body.title === 'bad.jpg'

  it('a rejected image rolls back the images already created and the new preset', async () => {
    const { http, calls } = fakeVams({ failPostWhen: rejectSecond })
    const gw = createVamsGateway({ http })
    await expect(gw.createPresetInVams({ Name: 'New', processed_images: [{ name: 'ok.jpg', colors: [] }, { name: 'bad.jpg', colors: [] }, { name: 'never.jpg', colors: [] }] }))
      .rejects.toThrow(/Could not save "bad.jpg": Too Many Attempts/)
    const deletes = calls.filter((c) => c[0] === 'delete').map((c) => c[1])
    expect(deletes).toHaveLength(2) // the one image that was created, then the preset
    expect(calls.filter((c) => c[0] === 'post')).toHaveLength(3) // preset, ok.jpg, bad.jpg — never.jpg is not attempted
  })

  it('a rejected image during an update leaves the old images in place and removes the new copies', async () => {
    const images = [{ id: 'old-1', title: 'old.jpg', order: 1, content: { preset: [P1], colors: [] } }]
    const { http, calls } = fakeVams({ presets: [{ id: P1, title: 'Room' }], images, failPostWhen: rejectSecond })
    const gw = createVamsGateway({ http })
    await expect(gw.updatePresetInVams(P1, { Name: 'Room', processed_images: [{ name: 'ok.jpg', colors: [] }, { name: 'bad.jpg', colors: [] }] })).rejects.toThrow(/bad.jpg/)
    const deletes = calls.filter((c) => c[0] === 'delete').map((c) => c[1])
    expect(deletes).toHaveLength(1)
    expect(deletes[0]).not.toBe('/entries/old-1') // only the new copy of ok.jpg went
  })
})

describe('room for a save (the request limit)', () => {
  /**
   * A made-up VAMS with a limit per minute: it counts every request, says what
   * is left in the headers Laravel uses, and answers 429 once the limit is
   * passed, to deletes as well. `headers: false` leaves the headers out.
   */
  const limitedVams = ({ limit = 60, oldImages = 0, used = 0, headers = true } = {}) => {
    let count = used
    let made = 0
    const store = {
      preset: [{ id: P1, title: 'Room' }],
      'processed-image': Array.from({ length: oldImages }, (_, i) => ({ id: `old-${i}`, title: `old-${i}.jpg`, content: { preset: [P1], colors: [] } })),
    }
    const types = { preset: PRESET_TYPE, 'processed-image': IMAGE_TYPE }
    const slugOf = (id) => Object.keys(types).find((slug) => types[slug] === id)
    const answer = (data) => {
      if (++count > limit) {
        const error = new Error('Request failed with status code 429')
        error.response = { status: 429, data: { message: 'Too Many Attempts.' } }
        throw error
      }
      return { data, headers: headers ? { 'x-ratelimit-limit': String(limit), 'x-ratelimit-remaining': String(limit - count) } : {} }
    }
    const http = {
      async get(url) { const slug = url.replace('/entries/by-type/', ''); return answer({ data: { entries: [...store[slug]], entry_type: { id: types[slug] } } }) },
      async post(url, body) { const out = answer(null); const entry = { id: `new-${++made}`, title: body.title, content: body.content }; store[slugOf(body.entry_type_id)].push(entry); out.data = { data: entry }; return out },
      async put() { return answer({ data: {} }) },
      async delete(url) { const out = answer({}); const id = url.split('/').pop(); for (const slug of Object.keys(store)) store[slug] = store[slug].filter((e) => e.id !== id); return out },
    }
    return { http, store, sent: () => count - used, spend: (n) => { count += n } }
  }
  const pictures = (n) => Array.from({ length: n }, (_, i) => ({ name: `img-${i}.jpg`, sourceImage: `https://files.example/${i}.jpg`, colors: [], analysisSettings: {}, metadata: {} }))
  const held = (store) => store['processed-image'].map((e) => e.id.slice(0, 3))

  it('saves a preset that fits, as before', async () => {
    const vams = limitedVams({ oldImages: 13 })
    await createVamsGateway({ http: vams.http }).updatePresetInVams(P1, { Name: 'Room', processed_images: pictures(13) })
    expect(held(vams.store)).toEqual(Array(13).fill('new'))
    expect(vams.sent()).toBe(28) // 1 read, 1 name, 13 new, 13 old removed
  })

  it('refuses a preset too large for the limit before it changes anything, and says why', async () => {
    const vams = limitedVams({ oldImages: 30 })
    const gw = createVamsGateway({ http: vams.http })
    const error = await gw.updatePresetInVams(P1, { Name: 'Room', processed_images: pictures(30) }).catch((e) => e)
    expect(error.response.status).toBe(429)
    expect(error.message).toBe('Saving "Room" (30 images) takes 61 requests and VAMS allows 60 a minute, so it cannot be done in one go. Nothing was changed.')
    expect(vams.sent()).toBe(1) // only the read
    expect(held(vams.store)).toEqual(Array(30).fill('old')) // not 30 new beside the old ones
  })

  it('refuses a save when earlier requests used up the minute, instead of stopping half-way with old and new images side by side', async () => {
    const vams = limitedVams({ oldImages: 13 })
    const gw = createVamsGateway({ http: vams.http })
    await gw.updatePresetInVams(P1, { Name: 'Room', processed_images: pictures(13) })
    await gw.updatePresetInVams(P1, { Name: 'Room', processed_images: pictures(13) })
    const third = await gw.updatePresetInVams(P1, { Name: 'Room', processed_images: pictures(13) }).catch((e) => e)
    expect(third.message).toBe('Saving "Room" (13 images) takes 27 requests and VAMS has 3 left for this minute. Nothing was changed: wait a minute and try again.')
    expect(vams.store['processed-image']).toHaveLength(13)
  })

  it('refuses a new preset that would be left half-made, and creates nothing', async () => {
    const vams = limitedVams()
    const error = await createVamsGateway({ http: vams.http }).createPresetInVams({ Name: 'New', processed_images: pictures(62) }).catch((e) => e)
    expect(error.message).toMatch(/^Saving "New" \(62 images\) takes 63 requests and VAMS allows 60 a minute/)
    expect(vams.store.preset).toHaveLength(1)
    expect(vams.store['processed-image']).toHaveLength(0)
  })

  it('reads the room again for every save: a reading from an earlier, quieter minute is not trusted', async () => {
    const vams = limitedVams({ oldImages: 5 })
    const gw = createVamsGateway({ http: vams.http })
    await gw.updatePresetInVams(P1, { Name: 'Room', processed_images: pictures(5) }) // 12 requests, 48 left
    vams.spend(40) // someone else used the key meanwhile
    const error = await gw.updatePresetInVams(P1, { Name: 'Room', processed_images: pictures(5) }).catch((e) => e)
    expect(error.message).toMatch(/takes 11 requests and VAMS has 7 left for this minute/)
    expect(vams.store['processed-image']).toHaveLength(5)
  })

  it('without the headers it still refuses what can never fit, on a limit of 60', async () => {
    const vams = limitedVams({ oldImages: 30, headers: false })
    const error = await createVamsGateway({ http: vams.http }).updatePresetInVams(P1, { Name: 'Room', processed_images: pictures(30) }).catch((e) => e)
    expect(error.message).toMatch(/takes 61 requests and VAMS allows 60 a minute/)
    expect(held(vams.store)).toEqual(Array(30).fill('old'))
  })

  it('asks for room before deleting a preset too', async () => {
    const vams = limitedVams({ oldImages: 20, used: 45 })
    const error = await createVamsGateway({ http: vams.http }).deletePresetInVams(P1).catch((e) => e)
    expect(error.message).toBe('Deleting this preset (20 images) takes 21 requests and VAMS has 14 left for this minute. Nothing was changed: wait a minute and try again.')
    expect(vams.store['processed-image']).toHaveLength(20)
    expect(vams.store.preset).toHaveLength(1)
  })
})
