// Decorator: wrap any Comparer so that near-ties are settled the way a person
// corrected nearby colours. This is the app's "training": the corrections ARE
// the model, nothing is fitted in advance, and it can be switched off at any
// time without losing anything.
//
// It never replaces the Distance: a parent the metric puts far away stays far
// away however many corrections point at it, and only parents within
// `tieMargin` of the best can be promoted.
import { toColor, deltaE2000 } from '../space.js';

export const DEFAULTS = {
  radius: 6,      // ΔE₀₀: how near a corrected colour must be to have a say
  tieMargin: 5,   // ΔE₀₀: only parents this close behind the best can be promoted
  minWeight: 0.5, // one correction on (nearly) the same colour, or a few around it
};

/**
 * @param {Object} base        any Comparer ({ id, version, label, rank })
 * @param {Object} parentSet   the set the base ranks (corrections to unknown parents are ignored)
 * @param {Object} [options]
 * @param {Array}  [options.judgements]  [{ hex, parentId }] made against this set
 */
export const withCorrections = (base, parentSet, { judgements = [], radius = DEFAULTS.radius, tieMargin = DEFAULTS.tieMargin, minWeight = DEFAULTS.minWeight } = {}) => {
  const ids = new Set(parentSet.parents.map((p) => p.id));
  const known = judgements
    .filter((j) => j?.hex && ids.has(j.parentId))
    .map((j) => ({ parentId: j.parentId, color: j.color || toColor(j.hex) }));

  return Object.freeze({
    id: `${base.id}+corrections`,
    version: 1,
    label: `${base.label}, learning from corrections`,
    decorates: { id: base.id, version: base.version },
    parentSetId: parentSet.id,
    parentSetVersion: parentSet.version,
    judgementCount: known.length,
    rank(hex) {
      const ranked = base.rank(hex);
      if (!known.length) return ranked;

      // Votes from the corrected colours near this one, nearer ones counting more.
      const c = toColor(hex);
      const votes = new Map();
      for (const j of known) {
        const d = deltaE2000(c, j.color);
        if (d > radius) continue;
        votes.set(j.parentId, (votes.get(j.parentId) || 0) + (1 - d / radius) + 0.1);
      }
      let winner = null, weight = 0;
      for (const [id, w] of votes) if (w > weight) { weight = w; winner = id; }
      if (!winner || weight < minWeight) return ranked;

      const index = ranked.findIndex((r) => r.parentId === winner);
      if (index <= 0) return ranked; // the person and the metric agree
      if (ranked[index].distance - ranked[0].distance > tieMargin) return ranked; // not a near tie: the Distance stands

      const promoted = { ...ranked[index], decidedBy: 'judgements', votes: Math.round(weight * 100) / 100 };
      return [promoted, ...ranked.slice(0, index), ...ranked.slice(index + 1)];
    },
  });
};
