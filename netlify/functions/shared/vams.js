// VAMS gateway for Image Colors. Translates between the shapes the app speaks
// and VAMS entries, so the CMS can change again and only this file moves.
//
// Presets: one `preset` entry plus one `processed-image` entry per analysed
// image (normalized, to dodge Strapi's 413 on the embedded blob). The app still
// receives the Strapi-era shape { data: [ { id, attributes: { Name, processed_images } } ] }.
// Parent Colour Sets: one `parent-colors` entry per version ({ version, colors, notes });
// the entry uuid is the set id a processed image is stamped with (`parent_colors`).
// Judgements: one `judgement` entry per statement "this colour belongs to that parent".
//
// Room for a save. VAMS allows a number of requests a minute per key (60 on PHP
// VAMS) and says how many are left in two headers on every answer. Saving a
// preset is one request per image, and replacing its images is two. When the
// limit is hit half-way VAMS refuses the clean-up too, and the preset is left
// half written: a new one with part of its images, an existing one with old and
// new images side by side. So every write first counts what it will cost,
// compares that with what is left, and refuses before it has changed anything.
//
// `createVamsGateway({ http })` takes any client with get/post/put/delete so the
// gateway can be tested without a network; the default client is axios with the
// env's base URL and API key. Env-driven: used only when CMS_SOURCE=vams.

const axios = require("axios");

const VAMS_BASE_URL = process.env.VAMS_BASE_URL || "https://app.use-vams.me";
// Used only when VAMS does not say its limit in the answer's headers.
const FALLBACK_REQUESTS_PER_MINUTE = Number(process.env.VAMS_REQUESTS_PER_MINUTE) || 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const defaultHttp = () =>
  axios.create({
    baseURL: `${VAMS_BASE_URL}/api`,
    headers: { "X-API-Key": process.env.VAMS_API_KEY, Accept: "application/json" },
    timeout: 30000,
  });

const isVamsId = (id) => typeof id === "string" && UUID.test(id);

const createVamsGateway = ({ http } = {}) => {
  const raw = http || defaultHttp();
  const typeIds = new Map(); // slug -> entry type uuid, for as long as the function stays warm

  // What VAMS last said about its limit, and what this operation has sent itself.
  const room = { limit: null, remaining: null, sent: 0 };
  const header = (response, name) => {
    const headers = response?.headers;
    const value = headers && (typeof headers.get === "function" ? headers.get(name) : headers[name]);
    return value === undefined || value === null || value === "" || Number.isNaN(Number(value)) ? null : Number(value);
  };
  const noted = (response) => {
    room.sent++;
    const limit = header(response, "x-ratelimit-limit");
    const remaining = header(response, "x-ratelimit-remaining");
    if (limit !== null) room.limit = limit;
    if (remaining !== null) room.remaining = remaining;
    return response;
  };
  const client = {
    get: async (...args) => noted(await raw.get(...args)),
    post: async (...args) => noted(await raw.post(...args)),
    put: async (...args) => noted(await raw.put(...args)),
    delete: async (...args) => noted(await raw.delete(...args)),
  };

  // A write starts here: forget the last operation's reading (it may be minutes old).
  const startWrite = () => { room.limit = null; room.remaining = null; room.sent = 0; };

  /**
   * Refuse a write that will not fit in what VAMS allows this minute. Call it
   * after the operation's first read (that answer carries the fresh numbers)
   * and before its first write. `needed` is the number of requests still to send.
   */
  const requireRoom = (needed, what) => {
    const limit = room.limit ?? FALLBACK_REQUESTS_PER_MINUTE;
    const remaining = room.remaining ?? limit - room.sent;
    if (needed <= remaining) return;
    const error = new Error(
      needed > limit
        ? `${what} takes ${needed} requests and VAMS allows ${limit} a minute, so it cannot be done in one go. Nothing was changed.`
        : `${what} takes ${needed} requests and VAMS has ${remaining} left for this minute. Nothing was changed: wait a minute and try again.`
    );
    error.response = { status: 429 };
    error.code = "VAMS_NO_ROOM";
    throw error;
  };

  // GET /entries/by-type/{type} -> { entries, entry_type }
  const getByType = async (type) => {
    const { data } = await client.get(`/entries/by-type/${type}`);
    const entryType = data?.data?.entry_type || null;
    if (entryType?.id) typeIds.set(type, entryType.id);
    return { entries: data?.data?.entries || [], entryType };
  };

  const typeId = async (slug) => {
    if (typeIds.has(slug)) return typeIds.get(slug);
    const { entryType } = await getByType(slug);
    if (!entryType) throw new Error(`VAMS entry type not found: ${slug}`);
    return entryType.id;
  };

  // --- Processed images ---
  const imageToContent = (presetId, image) => {
    const colors = image.colors || [];
    const set = image.metadata?.parentSet;
    const setId = set?.id;
    const content = {
      preset: [presetId],
      source_image_url: image.sourceImage || "",
      colors,
      // Which parent colours the image was matched against, also for built-in
      // and unsaved sets (only a set saved on VAMS can be a relation).
      analysis_settings: { ...(image.analysisSettings || {}), ...(setId ? { parentSet: { id: setId, version: set.version ?? null, name: set.name || "" } } : {}) },
      parent_colors: isVamsId(setId) ? [setId] : [],
    };
    const avg = image.metadata?.averageConfidence;
    if (typeof avg === "number") content.average_confidence = avg;
    content.problematic_count = Array.isArray(image.metadata?.problematicMatches)
      ? image.metadata.problematicMatches.length
      : colors.filter((c) => c?.parent?.problematic).length;
    return content;
  };

  const contentToImage = (img) => {
    const colors = img.content?.colors || [];
    const relation = (img.content?.parent_colors || [])[0] || null;
    const recorded = img.content?.analysis_settings?.parentSet || null;
    const parentSet = relation ? { ...(recorded?.id === relation ? recorded : {}), id: relation } : recorded;
    return {
      name: img.title,
      colors,
      sourceImage: img.content?.source_image_url || null,
      analysisSettings: img.content?.analysis_settings || {},
      metadata: {
        // Only v2 assignments carry `problematic`; legacy rows list nothing.
        problematicMatches: colors.filter((c) => c?.parent?.problematic),
        averageConfidence: typeof img.content?.average_confidence === "number" ? img.content.average_confidence : null,
        parentSet: parentSet || null,
      },
    };
  };

  // --- Read: rebuild the preset shape the app expects ---
  const fetchPresetsFromVams = async () => {
    const [{ entries: presets }, { entries: images }] = await Promise.all([
      getByType("preset"),
      getByType("processed-image"),
    ]);

    const imagesByPreset = new Map();
    for (const img of images) {
      const presetId = (img.content?.preset || [])[0];
      if (!presetId) continue;
      if (!imagesByPreset.has(presetId)) imagesByPreset.set(presetId, []);
      imagesByPreset.get(presetId).push(img);
    }

    const data = presets.map((preset) => {
      const processed = (imagesByPreset.get(preset.id) || [])
        .sort((a, b) => (a.order || 0) - (b.order || 0))
        .map(contentToImage);

      return {
        // The VAMS entry uuid: the app loads/updates/deletes a preset by this id.
        id: preset.id,
        attributes: {
          Name: preset.title,
          sourceImage: processed[0]?.sourceImage || null,
          processed_images: processed,
        },
      };
    });

    return { data };
  };

  // Best effort: remove entries a failed save left behind.
  const removeEntries = (ids) => Promise.all(ids.map((id) => client.delete(`/entries/${id}`).catch(() => null)));

  // All or nothing: if one image is rejected (validation, throttle, network),
  // the ones created so far are removed again and the error is passed on, so a
  // failed save never leaves a preset with half a new set of images.
  const createImages = async (presetId, images) => {
    const imgTypeId = await typeId("processed-image");
    const createdIds = [];
    try {
      for (const image of images) {
        const { data } = await client.post("/entries", {
          entry_type_id: imgTypeId,
          title: image.name,
          content: imageToContent(presetId, image),
        });
        if (data?.data?.id) createdIds.push(data.data.id);
      }
    } catch (error) {
      await removeEntries(createdIds);
      const detail = error.response?.data?.errors ? ` (${JSON.stringify(error.response.data.errors)})` : "";
      error.message = `Could not save "${images[createdIds.length]?.name || "an image"}": ${error.response?.data?.message || error.message}${detail}`;
      throw error;
    }
    return createdIds;
  };

  // --- Write: create a preset + its images ---
  const createPresetInVams = async (payload) => {
    // payload = { Name, processed_images:[{name,colors,sourceImage,analysisSettings,metadata}], sourceImage }
    startWrite();
    const images = payload.processed_images || [];
    await getByType("processed-image"); // the image type's id, and how much room VAMS has
    const presetTypeId = await typeId("preset");
    requireRoom(1 + images.length, `Saving "${payload.Name}" (${images.length} images)`);
    const { data: created } = await client.post("/entries", {
      entry_type_id: presetTypeId,
      title: payload.Name,
      content: { description: "" },
    });
    const presetId = created?.data?.id;
    try {
      await createImages(presetId, images);
    } catch (error) {
      await removeEntries([presetId]); // no half-made preset either
      throw error;
    }
    return { data: { id: presetId, attributes: { Name: payload.Name } } };
  };

  // Replace a preset's images wholesale. The new entries are created BEFORE the
  // old ones are deleted: if a create fails half-way (network, 429, validation)
  // the preset still has every image it had, instead of none.
  const updatePresetInVams = async (presetId, payload) => {
    startWrite();
    const images = payload.processed_images || [];
    const { entries: before } = await getByType("processed-image");
    const old = before.filter((img) => (img.content?.preset || [])[0] === presetId);
    // One request for the name, one per new image, one per old image to remove.
    requireRoom(1 + images.length + old.length, `Saving "${payload.Name}" (${images.length} images)`);
    await client.put(`/entries/${presetId}`, { title: payload.Name });
    await createImages(presetId, images);
    await Promise.all(old.map((img) => client.delete(`/entries/${img.id}`)));
    return { data: { id: presetId, attributes: { Name: payload.Name } } };
  };

  const deletePresetInVams = async (presetId) => {
    startWrite();
    const { entries: all } = await getByType("processed-image");
    const mine = all.filter((img) => (img.content?.preset || [])[0] === presetId);
    requireRoom(mine.length + 1, `Deleting this preset (${mine.length} images)`);
    await Promise.all(mine.map((img) => client.delete(`/entries/${img.id}`)));
    await client.delete(`/entries/${presetId}`);
    return { data: { id: presetId } };
  };

  // --- Parent Colour Sets: one entry per version ---
  const entryToParentSet = (entry) => ({
    id: entry.id,
    name: entry.title,
    version: Number(entry.content?.version ?? 0),
    colors: Array.isArray(entry.content?.colors) ? entry.content.colors : [],
    notes: entry.content?.notes || "",
    createdAt: entry.created_at || null,
  });

  const fetchParentSetsFromVams = async () => {
    const { entries } = await getByType("parent-colors");
    return entries
      .map(entryToParentSet)
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  };

  const createParentSetInVams = async ({ name, version, colors, notes = "" }) => {
    if (!name || !Array.isArray(colors) || !colors.length) throw new Error("A parent set needs a name and colours");
    const setTypeId = await typeId("parent-colors");
    const { data: created } = await client.post("/entries", {
      entry_type_id: setTypeId,
      title: name,
      content: {
        version: Number(version ?? 1),
        colors: colors.map(({ id, name: n, hex }) => ({ id, name: n, hex })),
        notes,
      },
    });
    return entryToParentSet(created?.data || { id: null, title: name, content: { version, colors, notes } });
  };

  // --- Judgements: one entry per statement ---
  const SOURCES = ["play", "review"];

  const judgementToContent = (j) => {
    const setId = j.parentSet?.id;
    const content = {
      swatch_hex: j.hex,
      chosen_parent_id: j.parentId,
      chosen_parent_name: j.parentName,
      chosen_parent_hex: j.parentHex,
      parent_colors: isVamsId(setId) ? [setId] : [],
      source: j.source,
    };
    if (j.suggestedParentId) content.suggested_parent_id = j.suggestedParentId;
    if (j.comparer?.id) content.comparer = `${j.comparer.id}@${j.comparer.version ?? 1}`;
    if (j.parentSet?.id) content.parent_set = { id: j.parentSet.id, version: j.parentSet.version ?? 0, name: j.parentSet.name || "" };
    if (j.participant) content.participant = j.participant;
    if (j.context && Object.keys(j.context).length) content.context = j.context;
    return content;
  };

  const entryToJudgement = (entry) => {
    const c = entry.content || {};
    const relation = (c.parent_colors || [])[0] || null;
    const [comparerId, comparerVersion] = String(c.comparer || "").split("@");
    return {
      id: entry.id,
      hex: c.swatch_hex,
      parentId: c.chosen_parent_id,
      parentName: c.chosen_parent_name,
      parentHex: c.chosen_parent_hex,
      suggestedParentId: c.suggested_parent_id || null,
      comparer: comparerId ? { id: comparerId, version: Number(comparerVersion) || 1 } : null,
      parentSet: c.parent_set && c.parent_set.id ? c.parent_set : relation ? { id: relation } : null,
      source: c.source || null,
      participant: c.participant || null,
      context: c.context || {},
      createdAt: entry.created_at || null,
    };
  };

  const validJudgement = (j) =>
    Boolean(j && j.hex && j.parentId && j.parentName && j.parentHex && SOURCES.includes(j.source));

  const fetchJudgementsFromVams = async () => {
    const { entries } = await getByType("judgement");
    return entries
      .map(entryToJudgement)
      .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
  };

  // One POST per judgement, in order. A failure is reported next to its index
  // and does not stop the rest: the caller keeps what failed and sends it again.
  const createJudgementsInVams = async (judgements) => {
    const created = [];
    const failed = [];
    if (!Array.isArray(judgements) || !judgements.length) return { created, failed };
    const judgementTypeId = await typeId("judgement");
    for (let index = 0; index < judgements.length; index++) {
      const j = judgements[index];
      if (!validJudgement(j)) {
        failed.push({ index, localId: j?.localId ?? null, message: "A judgement needs hex, parentId, parentName, parentHex and a source (play|review)" });
        continue;
      }
      try {
        const { data } = await client.post("/entries", {
          entry_type_id: judgementTypeId,
          title: `${j.hex} → ${j.parentName}`.slice(0, 255),
          content: judgementToContent(j),
        });
        created.push({ ...entryToJudgement(data?.data || { content: judgementToContent(j) }), localId: j.localId ?? null });
      } catch (error) {
        failed.push({ index, localId: j.localId ?? null, status: error.response?.status || null, message: error.response?.data?.message || error.message });
      }
    }
    return { created, failed };
  };

  return {
    fetchPresetsFromVams,
    createPresetInVams,
    updatePresetInVams,
    deletePresetInVams,
    fetchParentSetsFromVams,
    createParentSetInVams,
    fetchJudgementsFromVams,
    createJudgementsInVams,
    imageToContent,
    contentToImage,
  };
};

module.exports = {
  createVamsGateway,
  isVamsId,
  // Default instance for the functions (env-configured axios client).
  ...createVamsGateway(),
};
