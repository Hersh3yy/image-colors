// reference.js — the reference (Pantone-like) list is for NAMING only, never
// for grouping: it is dense enough that nearest-point works (median ΔE₀₀ 2.4
// on the corpus).
//
// The list is handed in, never imported here: any list in the same format can
// take its place. One entry: { name, hex, pantone? (the code), ... }; `hex`
// with or without '#'. Extra fields travel along untouched.
import { toColor, deltaE2000, isValidColor } from './space.js';
import { confidenceFromDistance } from './confidence.js';

const withHash = (hex) => `#${String(hex).replace(/^#/, '')}`;

const EMPTY = Object.freeze({ color: null, distance: Infinity, confidence: 0 });

// The same list is passed on every analysis; prepare it once.
const indexes = new WeakMap();

/**
 * Prepare a reference list for nearest-colour lookups. Entries whose hex
 * cannot be parsed are left out (and counted in `skipped`), never thrown on.
 *
 * @param {Array} list  [{ name, hex, pantone?, ... }]
 * @returns {{ size: number, skipped: number, find(hex): Object, hexes(): string[] }}
 */
export const createReferenceIndex = (list = []) => {
  if (isReferenceIndex(list)) return list;
  if (!Array.isArray(list)) throw new Error('A reference list is an array of { name, hex } entries');
  const known = indexes.get(list);
  if (known) return known;

  const entries = [];
  for (const entry of list) {
    const hex = entry?.hex ? withHash(entry.hex) : null;
    if (hex && isValidColor(hex)) entries.push({ entry, color: toColor(hex) });
  }

  const index = Object.freeze({
    isReferenceIndex: true,
    size: entries.length,
    skipped: list.length - entries.length,
    /** Nearest reference colour by ΔE₀₀: { color: the entry, distance, confidence }. */
    find(hex) {
      const c = toColor(hex);
      let best = null, bestDistance = Infinity;
      for (const ref of entries) {
        const d = deltaE2000(c, ref.color);
        if (d < bestDistance) { bestDistance = d; best = ref; }
      }
      if (!best) return { ...EMPTY };
      return { color: best.entry, distance: bestDistance, confidence: confidenceFromDistance(bestDistance) };
    },
    /** Every reference colour as an upper-case hex. */
    hexes: () => entries.map((e) => withHash(e.entry.hex).toUpperCase()),
  });
  indexes.set(list, index);
  return index;
};

export const isReferenceIndex = (value) => Boolean(value && value.isReferenceIndex === true && typeof value.find === 'function');

/**
 * Nearest reference colour by ΔE₀₀: { color: { pantone, name, hex, ... }, distance, confidence }.
 * Without a list there is nothing to name from: { color: null, distance: Infinity, confidence: 0 }.
 *
 * @param {string} hex
 * @param {Array|Object} [reference]  a reference list, or an index from createReferenceIndex
 */
export const findClosestReferenceColor = (hex, reference) =>
  (reference ? createReferenceIndex(reference).find(hex) : { ...EMPTY });

/** The `pantone` field a Processed Image stores for one colour. */
export const referenceToPantoneField = (reference, fallbackHex = null) => ({
  name: reference.color?.name || null,
  code: reference.color?.pantone || null,
  hex: reference.color ? withHash(reference.color.hex) : fallbackHex,
  distance: reference.distance,
  confidence: reference.confidence,
});
