// Comparer: nearest prototype by Euclidean distance in OKLab (×100).
import { toColor, oklabDistance } from '../space.js';

export const META = { id: 'oklab', version: 1, label: 'OKLab nearest prototype' };

export const createOklabComparer = (parentSet) => {
  const parents = parentSet.parents.map((p) => ({ parentId: p.id, name: p.name, hex: p.hex, color: toColor(p.hex) }));
  return Object.freeze({
    ...META,
    parentSetId: parentSet.id,
    parentSetVersion: parentSet.version,
    rank(hex) {
      const c = toColor(hex);
      return parents
        .map((p) => ({ parentId: p.parentId, name: p.name, hex: p.hex, distance: oklabDistance(c, p.color) }))
        .sort((a, b) => a.distance - b.distance);
    },
  });
};
