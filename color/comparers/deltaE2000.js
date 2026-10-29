// Comparer: nearest prototype by CIEDE2000. Today's behaviour, now one of several.
import { toColor, deltaE2000 } from '../space.js';

export const META = { id: 'deltaE2000', version: 1, label: 'CIEDE2000 nearest prototype' };

export const createDeltaE2000Comparer = (parentSet) => {
  const parents = parentSet.parents.map((p) => ({ parentId: p.id, name: p.name, hex: p.hex, color: toColor(p.hex) }));
  return Object.freeze({
    ...META,
    parentSetId: parentSet.id,
    parentSetVersion: parentSet.version,
    /** Every parent, best first: [{ parentId, name, hex, distance }]. */
    rank(hex) {
      const c = toColor(hex);
      return parents
        .map((p) => ({ parentId: p.parentId, name: p.name, hex: p.hex, distance: deltaE2000(c, p.color) }))
        .sort((a, b) => a.distance - b.distance);
    },
  });
};
