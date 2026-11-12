// Comparer: CIEDE2000 nearest prototype, with near-ties settled by what people
// said about nearby colours. This is CONTEXT.md's Knowledge Base in its
// simplest honest form: it is applied on top of the mathematical match, it
// only re-ranks near ties, and it never replaces the Distance — a parent the
// metric puts far away stays far away however many people voted for it.
//
// It learns nothing in advance: the judgements ARE the model. Whether it
// agrees with people better than plain CIEDE2000 is a question for the
// harness (color/evaluate.js, leaveOneColourOut), not for this file.
import { toColor, deltaE2000 } from '../space.js';
import { createDeltaE2000Comparer } from './deltaE2000.js';

export const META = { id: 'deltaE2000+judgements', version: 1, label: 'CIEDE2000 + judgements (near ties)', usesJudgements: true };

export const DEFAULTS = {
  radius: 6,      // ΔE₀₀: how near a judged colour must be to have a say
  tieMargin: 5,   // ΔE₀₀: only parents this close behind the best can be promoted
  minWeight: 0.5, // one judgement on (nearly) the same colour, or a few around it
};

/**
 * @param {Object} parentSet
 * @param {Object} [options]
 * @param {Array}  [options.judgements]  [{ hex, parentId }] made against this set (a `color` may be pre-parsed)
 */
export const createWithJudgementsComparer = (parentSet, { judgements = [], radius = DEFAULTS.radius, tieMargin = DEFAULTS.tieMargin, minWeight = DEFAULTS.minWeight } = {}) => {
  const base = createDeltaE2000Comparer(parentSet);
  const ids = new Set(parentSet.parents.map((p) => p.id));
  const known = judgements
    .filter((j) => j?.hex && ids.has(j.parentId))
    .map((j) => ({ parentId: j.parentId, color: j.color || toColor(j.hex) }));

  return Object.freeze({
    ...META,
    parentSetId: parentSet.id,
    parentSetVersion: parentSet.version,
    judgementCount: known.length,
    rank(hex) {
      const ranked = base.rank(hex);
      if (!known.length) return ranked;

      // Votes from the judged colours near this one, nearer ones counting more.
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
      if (index <= 0) return ranked; // people and the metric agree
      if (ranked[index].distance - ranked[0].distance > tieMargin) return ranked; // not a near tie: the Distance stands

      const promoted = { ...ranked[index], decidedBy: 'judgements', votes: Math.round(weight * 100) / 100 };
      return [promoted, ...ranked.slice(0, index), ...ranked.slice(index + 1)];
    },
  });
};
