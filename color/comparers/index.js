// How a colour is matched to a parent colour: two design patterns, one seam.
//
//  • Strategy — a Comparer ranks the parents of a Parent Colour Set for one
//    colour: { id, version, label, rank(hex) -> [{ parentId, name, hex, distance }] }
//    best first. Metrics register here; the app picks one by id. v1 ships one
//    metric, CIEDE2000. Another metric is one file plus one line below, and it
//    should only become the default when the Training panel shows it agrees
//    with the person more often.
//  • Decorator — learning from corrections wraps whichever metric is chosen
//    (withCorrections), so "learn" is an on/off switch, not another algorithm.
//
// Callers never construct comparers themselves: createComparer(id, set, options).
import { META as DELTA_E_META, createDeltaE2000Comparer } from './deltaE2000.js';
import { withCorrections } from './withCorrections.js';

const REGISTRY = {
  [DELTA_E_META.id]: { ...DELTA_E_META, create: createDeltaE2000Comparer },
};

export const DEFAULT_COMPARER_ID = DELTA_E_META.id;

export const listComparers = () => Object.values(REGISTRY).map(({ id, version, label }) => ({ id, version, label }));

export const isComparerId = (id) => Object.prototype.hasOwnProperty.call(REGISTRY, id);

/**
 * @param {string} [id]         a registered metric (default CIEDE2000)
 * @param {Object} parentSet
 * @param {Object} [options]
 * @param {Array}  [options.judgements]  corrections to learn from; none means the plain metric
 */
export const createComparer = (id = DEFAULT_COMPARER_ID, parentSet, { judgements = [], ...decoratorOptions } = {}) => {
  const entry = REGISTRY[id];
  if (!entry) throw new Error(`Unknown comparer "${id}". Known: ${Object.keys(REGISTRY).join(', ')}`);
  if (!parentSet?.parents?.length) throw new Error('A comparer needs a Parent Colour Set with parents');
  const base = entry.create(parentSet);
  return judgements.length ? withCorrections(base, parentSet, { judgements, ...decoratorOptions }) : base;
};

export { withCorrections };
