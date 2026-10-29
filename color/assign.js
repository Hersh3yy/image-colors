// color/assign.js — an Assignment: what a Comparer says about one colour.
// Carries the best parent, how far it is, how far the runner-up is (the margin),
// and the top alternatives, so a reviewer can see *why* and a Judgement can
// disagree with something concrete.
import { confidenceFromDistance } from './confidence.js';

export const DEFAULT_PROBLEMATIC = { maxDistance: 20, minMargin: 3 };

/**
 * @param {Object} comparer  from createComparer
 * @param {string} hex       the colour to assign
 * @param {Object} [rules]   { maxDistance, minMargin } in the comparer's distance units;
 *                           either alone marks the assignment problematic
 */
export const assignColor = (comparer, hex, rules = {}) => {
  const { maxDistance, minMargin } = { ...DEFAULT_PROBLEMATIC, ...rules };
  const ranked = comparer.rank(hex);
  if (!ranked.length) return null;
  const [best, second] = ranked;
  const margin = second ? second.distance - best.distance : Infinity;
  const reasons = [];
  if (best.distance > maxDistance) reasons.push('distance');
  if (margin < minMargin) reasons.push('margin');
  return {
    parentId: best.parentId,
    name: best.name,
    hex: best.hex,
    distance: best.distance,
    confidence: confidenceFromDistance(best.distance),
    margin,
    alternatives: ranked.slice(0, 3).map(({ parentId, name, hex: h, distance }) => ({ parentId, name, hex: h, distance })),
    problematic: reasons.length > 0,
    reasons,
    comparer: { id: comparer.id, version: comparer.version },
  };
};
