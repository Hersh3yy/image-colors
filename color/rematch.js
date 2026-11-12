// color/rematch.js — assign the colours of an already-analysed image to the
// parents of another Parent Colour Set, from the stored hexes alone. No image
// needed, milliseconds per image: this is what makes parent sets "dynamic"
// without losing comparability — every result can be re-read under any version.
import { createComparer, DEFAULT_COMPARER_ID } from './comparers/index.js';
import { assignColor, assignmentToParentField, summarizeMatches, DEFAULT_PROBLEMATIC } from './assign.js';
import { parentById } from './parentSet.js';

/** True when the parent field was written before Parent Colour Sets had ids. */
export const isLegacyParent = (parent) => Boolean(parent && parent.name && (parent.id === undefined || parent.id === null));

const sameParent = (inSet, stored) => Boolean(inSet && stored?.hex && inSet.hex.toUpperCase() === String(stored.hex).toUpperCase());

/**
 * @param {Object} image      a Processed Image: { colors: [{ color, percentage, pantone, parent }], metadata, ... }
 * @param {Object} parentSet  the set to assign against
 * @param {Object} [options]  { comparerId, comparerOptions, problematic: { maxDistance, minMargin } }
 * @returns a new image; the original is not mutated. The first pre-v2 assignment
 *          of each colour is kept as `legacyParent` so nothing is lost.
 */
export const rematchImage = (image, parentSet, { comparerId = DEFAULT_COMPARER_ID, comparerOptions = {}, problematic = DEFAULT_PROBLEMATIC } = {}) => {
  const comparer = createComparer(comparerId, parentSet, comparerOptions);
  const colors = (image.colors || []).map((c) => {
    // A person's correction stands for as long as the parent they chose is
    // still in the set, unchanged. Only the machine's own choices are redone.
    if (c.parent?.corrected && sameParent(parentById(parentSet, c.parent.id), c.parent)) return { ...c };
    const assignment = assignColor(comparer, c.color, problematic);
    const next = { ...c, parent: assignmentToParentField(assignment) };
    if (!c.legacyParent && isLegacyParent(c.parent)) next.legacyParent = { ...c.parent };
    return next;
  });
  const { problematicMatches, averageConfidence } = summarizeMatches(colors);
  return {
    ...image,
    colors,
    metadata: {
      ...(image.metadata || {}),
      problematicMatches,
      averageConfidence,
      parentSet: { id: parentSet.id, version: parentSet.version },
      comparer: { id: comparer.id, version: comparer.version },
      rematchedAt: new Date().toISOString(),
    },
  };
};

export const rematchImages = (images, parentSet, options) => images.map((image) => rematchImage(image, parentSet, options));
