// color/reference.js — the reference (Pantone-like) list is for NAMING only,
// never for grouping: it is dense enough that nearest-point works (median
// ΔE₀₀ 2.4 on the corpus). Provenance of the list is still to be recorded.
import referenceColors from '@/assets/processed_colors.json';
import { toColor, deltaE2000 } from './space.js';
import { confidenceFromDistance } from './confidence.js';

let prepared = null;
const prepare = () => {
  if (!prepared) prepared = referenceColors.map((c) => ({ ...c, color: toColor(`#${c.hex}`) }));
  return prepared;
};

export const referenceListSize = () => referenceColors.length;

/** Every reference colour as an upper-case hex: real-world colours to play with when no image is loaded. */
export const referenceHexes = () => referenceColors.map((c) => `#${String(c.hex).toUpperCase()}`);

/** Nearest reference colour by ΔE₀₀: { color: { pantone, name, hex, ... }, distance, confidence }. */
export const findClosestReferenceColor = (hex) => {
  const c = toColor(hex);
  let best = null, bestDistance = Infinity;
  for (const ref of prepare()) {
    const d = deltaE2000(c, ref.color);
    if (d < bestDistance) { bestDistance = d; best = ref; }
  }
  if (!best) return { color: null, distance: Infinity, confidence: 0 };
  const { color, ...plain } = best;
  return { color: plain, distance: bestDistance, confidence: confidenceFromDistance(bestDistance) };
};
