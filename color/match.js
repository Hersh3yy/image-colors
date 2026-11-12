// color/match.js — match the extracted colours of one image: a reference name
// for each (naming) and an Assignment to a parent (grouping). Output keeps the
// shape the UI and the saved presets already use, plus the new fields.
import { parentSetFromList } from './parentSet.js';
import { createComparer, DEFAULT_COMPARER_ID } from './comparers/index.js';
import { assignColor, assignmentToParentField, marginProblematicRule, summarizeMatches, DEFAULT_PROBLEMATIC } from './assign.js';
import { findClosestReferenceColor } from './reference.js';

const asParentSet = (parents) => (Array.isArray(parents) ? parentSetFromList(parents) : parents);

/**
 * Problematic by the legacy rule the UI still exposes: confidence below a
 * threshold (default 20, i.e. ΔE₀₀ above 26.1) on either match.
 */
export const legacyProblematicRule = (confidenceThreshold = 20) => (match) =>
  (match.pantone.confidence || 0) < confidenceThreshold || (match.parent.confidence || 0) < confidenceThreshold;

// marginProblematicRule and summarizeMatches live in assign.js (no reference-list
// dependency) and are re-exported here for existing importers.
export { marginProblematicRule, summarizeMatches };

/**
 * @param {Array}  analyzedColors  [{ color: hex, percentage }]
 * @param {Object|Array} parents   a Parent Colour Set, or the legacy [{ name, hex }] list
 * @param {Object} [options]
 * @param {string} [options.comparerId]           default 'deltaE2000'
 * @param {Object} [options.comparerOptions]      passed to the comparer (e.g. { judgements } for the judgement-aware one)
 * @param {Object} [options.problematic]          { maxDistance, minMargin } for the Assignment
 * @param {Function} [options.isProblematic]      which matches go to the review list
 *                                                (default: the distance-and-margin rule)
 * @param {number} [options.confidenceThreshold]  only for legacyProblematicRule callers
 */
export const matchColors = (analyzedColors, parents = [], options = {}) => {
  const {
    comparerId = DEFAULT_COMPARER_ID,
    comparerOptions = {},
    problematic = DEFAULT_PROBLEMATIC,
    isProblematic = marginProblematicRule(),
  } = options;

  const hasParents = Array.isArray(parents) ? parents.length > 0 : parents?.parents?.length > 0;
  const parentSet = hasParents ? asParentSet(parents) : null;
  const comparer = parentSet ? createComparer(comparerId, parentSet, comparerOptions) : null;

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
      parent: assignmentToParentField(assignment, color.color),
    };
  });

  const { problematicMatches, averageConfidence } = summarizeMatches(matches, isProblematic);

  return {
    colors: matches,
    problematicMatches,
    averageConfidence,
    parentSet: parentSet ? { id: parentSet.id, version: parentSet.version } : null,
    comparer: comparer ? { id: comparer.id, version: comparer.version } : null,
  };
};
