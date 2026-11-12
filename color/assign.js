// color/assign.js — an Assignment: what a Comparer says about one colour.
// Carries the best parent, how far it is, how far the runner-up is (the margin),
// and the top alternatives, so a reviewer can see *why* and a Judgement can
// disagree with something concrete.
import { confidenceFromDistance } from './confidence.js';

export const DEFAULT_PROBLEMATIC = { maxDistance: 20, minMargin: 3 };

/** The `parent` field a Processed Image stores for one colour, from an Assignment. */
export const assignmentToParentField = (assignment, fallbackHex = null) =>
  assignment
    ? {
        id: assignment.parentId,
        name: assignment.name,
        hex: assignment.hex,
        distance: assignment.distance,
        confidence: assignment.confidence,
        margin: assignment.margin,
        alternatives: assignment.alternatives,
        problematic: assignment.problematic,
        reasons: assignment.reasons,
        ...(assignment.decidedBy ? { decidedBy: assignment.decidedBy } : {}),
      }
    : { id: null, name: null, hex: fallbackHex, distance: null, confidence: 0, margin: null, alternatives: [], problematic: false, reasons: [] };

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
  // A near-tie that people already settled does not need another human look.
  if (!best.decidedBy && margin < minMargin) reasons.push('margin');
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
    ...(best.decidedBy ? { decidedBy: best.decidedBy } : {}),
    comparer: { id: comparer.id, version: comparer.version },
  };
};

/** Problematic by distance and margin, both in ΔE units (the v2 rule). */
export const marginProblematicRule = () => (match) => match.parent.problematic === true;

/** The review list and the average confidence for a set of matched colours. */
export const summarizeMatches = (matches, isProblematic = marginProblematicRule()) => {
  const problematicMatches = matches.filter(isProblematic);
  const averageConfidence =
    matches.reduce((acc, m) => acc + ((m.pantone?.confidence || 0) + (m.parent?.confidence || 0)) / 2, 0) / (matches.length || 1);
  return { problematicMatches, averageConfidence: Math.round(averageConfidence * 100) / 100 };
};
