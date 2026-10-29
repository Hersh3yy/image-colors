// color/match.js — match the extracted colours of one image: a reference name
// for each (naming) and an Assignment to a parent (grouping). Output keeps the
// shape the UI and the saved presets already use, plus the new fields.
import { parentSetFromList } from './parentSet.js';
import { createComparer, DEFAULT_COMPARER_ID } from './comparers/index.js';
import { assignColor, DEFAULT_PROBLEMATIC } from './assign.js';
import { findClosestReferenceColor } from './reference.js';

const asParentSet = (parents) => (Array.isArray(parents) ? parentSetFromList(parents) : parents);

/**
 * Problematic by the legacy rule the UI still exposes: confidence below a
 * threshold (default 20, i.e. ΔE₀₀ above 26.1) on either match.
 */
export const legacyProblematicRule = (confidenceThreshold = 20) => (match) =>
  (match.pantone.confidence || 0) < confidenceThreshold || (match.parent.confidence || 0) < confidenceThreshold;

/** Problematic by distance and margin, both in ΔE units (the v2 rule). */
export const marginProblematicRule = () => (match) => match.parent.problematic === true;

/**
 * @param {Array}  analyzedColors  [{ color: hex, percentage }]
 * @param {Object|Array} parents   a Parent Colour Set, or the legacy [{ name, hex }] list
 * @param {Object} [options]
 * @param {string} [options.comparerId]           default 'deltaE2000'
 * @param {Object} [options.problematic]          { maxDistance, minMargin } for the Assignment
 * @param {Function} [options.isProblematic]      which matches go to the review list
 *                                                (default: legacy confidence rule)
 * @param {number} [options.confidenceThreshold]  used by the legacy rule
 */
export const matchColors = (analyzedColors, parents = [], options = {}) => {
  const {
    comparerId = DEFAULT_COMPARER_ID,
    problematic = DEFAULT_PROBLEMATIC,
    confidenceThreshold = 20,
    isProblematic = legacyProblematicRule(confidenceThreshold),
  } = options;

  const hasParents = Array.isArray(parents) ? parents.length > 0 : parents?.parents?.length > 0;
  const parentSet = hasParents ? asParentSet(parents) : null;
  const comparer = parentSet ? createComparer(comparerId, parentSet) : null;

  const matches = analyzedColors.map((color) => {
    const reference = findClosestReferenceColor(color.color);
    const assignment = comparer ? assignColor(comparer, color.color, problematic) : null;
    return {
      color: color.color,
      percentage: color.percentage,
      pantone: {
        name: reference.color?.name || null,
        code: reference.color?.pantone || null,
        hex: reference.color ? `#${reference.color.hex}` : color.color,
        distance: reference.distance,
        confidence: reference.confidence,
      },
      parent: assignment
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
          }
        : { id: null, name: null, hex: color.color, distance: null, confidence: 0, margin: null, alternatives: [], problematic: false, reasons: [] },
    };
  });

  const problematicMatches = matches.filter(isProblematic);
  const averageConfidence =
    matches.reduce((acc, m) => acc + (m.pantone.confidence + m.parent.confidence) / 2, 0) / (matches.length || 1);

  return {
    colors: matches,
    problematicMatches,
    averageConfidence: Math.round(averageConfidence * 100) / 100,
    parentSet: parentSet ? { id: parentSet.id, version: parentSet.version } : null,
    comparer: comparer ? { id: comparer.id, version: comparer.version } : null,
  };
};
