// color/parentSet.js — a Parent Colour Set: a versioned list of named anchor
// colours with STABLE IDS. Every Assignment and Judgement refers to a parent by
// id, never by name (names get edited) and never by index (lists get reordered).
import { kmeans } from 'ml-kmeans';
import { hexToLab, labToHex, normalizeHex, isValidColor, deltaE2000 } from './space.js';

/** 'Dark Gray' -> 'dark-gray'. Used as the default id for a parent. */
export const slugify = (name) =>
  String(name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'parent';

const uniqueId = (wanted, taken) => {
  let id = wanted, n = 2;
  while (taken.has(id)) id = `${wanted}-${n++}`;
  taken.add(id);
  return id;
};

/**
 * Build a Parent Colour Set from plain input. Parents get a stable id (given, or
 * a slug of the name made unique), a canonical hex and a Lab triple. The result
 * is frozen: a set is a value; editing produces a new version.
 *
 * @param {Object} input
 * @param {string} input.id          e.g. 'css-32'
 * @param {number} [input.version]   integer, bump on every change
 * @param {string} input.name        human label
 * @param {Array}  input.parents     [{ id?, name, hex, exemplars?, notes? }]
 * @param {string} [input.derivedFrom]  what the set was derived from (preset id, 'xkcd survey', ...)
 * @param {string} [input.notes]
 * @param {string} [input.createdAt]  ISO date
 */
export const createParentSet = ({ id, version = 1, name, parents, derivedFrom = null, notes = '', createdAt } = {}) => {
  if (!id) throw new Error('A Parent Colour Set needs an id');
  if (!Array.isArray(parents) || parents.length === 0) throw new Error('A Parent Colour Set needs at least one parent');
  const taken = new Set();
  const normalized = parents.map((p, index) => {
    if (!p || !p.name) throw new Error(`Parent #${index} has no name`);
    if (!isValidColor(p.hex)) throw new Error(`Parent "${p.name}" has an invalid hex: ${p.hex}`);
    const hex = normalizeHex(p.hex);
    return Object.freeze({
      id: uniqueId(p.id ? String(p.id) : slugify(p.name), taken),
      name: String(p.name),
      hex,
      lab: Object.freeze(hexToLab(hex)),
      exemplars: Object.freeze((p.exemplars || []).map((e) => Object.freeze([...e]))),
      notes: p.notes || '',
      ...(p.share !== undefined ? { share: p.share } : {}),
    });
  });
  return Object.freeze({
    id: String(id),
    version: Number(version),
    name: name || String(id),
    parents: Object.freeze(normalized),
    derivedFrom,
    notes,
    createdAt: createdAt || new Date().toISOString(),
  });
};

export const parentById = (set, id) => set.parents.find((p) => p.id === id) || null;

/**
 * Wrap the app's legacy list shape ([{ name, hex, id? }]) as a set. Used while the
 * composable still stores plain arrays; ids are stable because they are slugs.
 */
export const parentSetFromList = (list, { id = 'local', version = 0, name = 'Local parent colours' } = {}) =>
  createParentSet({ id, version, name, parents: list });

/**
 * Check a set for the problems that make matching meaningless: duplicate ids or
 * names, invalid colours, and anchors too close to each other to be distinct
 * categories (two parents under ~8 ΔE₀₀ split one human colour in two).
 */
export const validateParentSet = (set, { minNeighbourDistance = 8 } = {}) => {
  const problems = [];
  const names = new Map();
  set.parents.forEach((p) => {
    const key = p.name.trim().toLowerCase();
    if (names.has(key)) problems.push({ type: 'duplicate-name', parents: [names.get(key), p.id], name: p.name });
    else names.set(key, p.id);
  });
  for (let i = 0; i < set.parents.length; i++) {
    for (let j = i + 1; j < set.parents.length; j++) {
      const a = set.parents[i], b = set.parents[j];
      const distance = deltaE2000(a.hex, b.hex);
      if (distance < minNeighbourDistance) {
        problems.push({ type: 'too-close', parents: [a.id, b.id], distance: Math.round(distance * 10) / 10 });
      }
    }
  }
  return { ok: problems.length === 0, problems };
};

/**
 * Derive a Parent Colour Set from the colours that actually occur: weighted
 * k-means in CIELAB over swatches [{ hex, share }], share-weighted. Centres come
 * back sorted by share, each with its share of the input. Names default to
 * "Parent 1..k"; pass `namer(hex, index)` to name them (e.g. from a survey).
 * Seeded by default so a derived set is reproducible, then freeze it as a version.
 */
export const deriveParentSet = ({ swatches, k = 16, seed = 1, id = 'derived', version = 1, name = 'Derived parent colours', namer, derivedFrom = 'swatches', maxRows = 20000 } = {}) => {
  if (!Array.isArray(swatches) || swatches.length < k) throw new Error(`Need at least ${k} swatches to derive ${k} parents`);
  const total = swatches.reduce((s, w) => s + (w.share || 1), 0);
  const scale = Math.min(1, maxRows / total);
  const rows = [];
  swatches.forEach((w) => {
    const copies = Math.max(1, Math.round((w.share || 1) * scale));
    const lab = hexToLab(w.hex);
    for (let i = 0; i < copies; i++) rows.push(lab);
  });
  const result = kmeans(rows, k, { initialization: 'kmeans++', maxIterations: 100, seed });
  const counts = new Array(k).fill(0);
  result.clusters.forEach((c) => counts[c]++);
  const centres = result.centroids
    .map((lab, i) => ({ lab, count: counts[i], share: (100 * counts[i]) / rows.length }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.share - a.share);
  const parents = centres.map((c, i) => {
    const hex = labToHex(c.lab);
    return { name: namer ? namer(hex, i) : `Parent ${i + 1}`, hex, share: Math.round(c.share * 10) / 10 };
  });
  return createParentSet({ id, version, name, parents, derivedFrom, notes: `k-means k=${k} seed=${seed} over ${swatches.length} swatches` });
};
