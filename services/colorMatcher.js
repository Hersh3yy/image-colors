// services/colorMatcher.js — compatibility shim over color/ (the matcher now
// lives in color/match.js, color/comparers/ and color/reference.js). Kept only
// until the last legacy importer is gone; new code imports from '@/color'.
import { createComparer } from '@/color/comparers/index.js';
import { parentSetFromList } from '@/color/parentSet.js';
import { confidenceFromDistance } from '@/color/confidence.js';

export { deltaE2000 as getColorDistance } from '@/color/space.js';
export { findClosestReferenceColor as findClosestPantoneColor } from '@/color/reference.js';
export { matchColors } from '@/color/match.js';

/**
 * Nearest parent by ΔE₀₀ for a legacy [{ name, hex }] list.
 * @returns {{ color: {name, hex}, distance, confidence, method }|null}
 */
export const findClosestParentColor = (hexColor, parentColors) => {
  if (!parentColors?.length) return null;
  const [best] = createComparer('deltaE2000', parentSetFromList(parentColors)).rank(hexColor);
  const color = parentColors.find((p) => p.name === best.name) || { name: best.name, hex: best.hex };
  return { color, distance: best.distance, confidence: confidenceFromDistance(best.distance), method: 'mathematical' };
};
