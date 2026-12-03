// How a colour is matched to a parent colour: two design patterns, one seam.
//
//  • Strategy — a Comparer ranks the parents of a Parent Colour Set for one
//    colour: { id, version, label, rank(hex) -> [{ parentId, name, hex, distance }] }
//    best first. Metrics register here; the app picks one by id. The package
//    ships one metric, CIEDE2000. An app adds its own with registerComparer
//    (V2 does that for OKLab); a metric should only become the default when
//    the evaluation shows it agrees with people more often.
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

/**
 * Add a Comparer to the registry, so an app can bring its own metric without
 * forking the package.
 *
 * @param {Object}   meta
 * @param {string}   meta.id               unique; a registered id cannot be taken again
 * @param {number}   [meta.version]        default 1
 * @param {string}   [meta.label]          what the UI shows (default: the id)
 * @param {boolean}  [meta.usesJudgements] true when the comparer uses options.judgements itself;
 *                                         the corrections Decorator is then not put around it
 * @param {Function} create                (parentSet, options) -> { rank(hex) -> [{ parentId, name, hex, distance }] best first }
 */
export const registerComparer = (meta, create) => {
  const { id, version = 1, label = meta?.id, usesJudgements = false } = meta || {};
  if (!id || typeof id !== 'string') throw new Error('A comparer needs an id');
  if (typeof create !== 'function') throw new Error(`Comparer "${id}" needs a create(parentSet, options) function`);
  if (isComparerId(id)) throw new Error(`Comparer "${id}" is already registered`);
  REGISTRY[id] = { id, version, label, ...(usesJudgements ? { usesJudgements: true } : {}), create };
  return { id, version, label };
};

export const listComparers = () =>
  Object.values(REGISTRY).map(({ id, version, label, usesJudgements }) => ({ id, version, label, ...(usesJudgements ? { usesJudgements: true } : {}) }));

export const isComparerId = (id) => Object.prototype.hasOwnProperty.call(REGISTRY, id);

/**
 * @param {string} [id]         a registered metric (default CIEDE2000)
 * @param {Object} parentSet
 * @param {Object} [options]
 * @param {Array}  [options.judgements]  corrections to learn from; none means the plain metric
 */
export const createComparer = (id = DEFAULT_COMPARER_ID, parentSet, options = {}) => {
  const entry = REGISTRY[id];
  if (!entry) throw new Error(`Unknown comparer "${id}". Known: ${Object.keys(REGISTRY).join(', ')}`);
  if (!parentSet?.parents?.length) throw new Error('A comparer needs a Parent Colour Set with parents');
  const { judgements = [], ...decoratorOptions } = options;
  // A comparer that uses judgements itself gets them as they are; any other
  // metric is wrapped by the Decorator when there are corrections to learn from.
  if (entry.usesJudgements) return entry.create(parentSet, options);
  const base = entry.create(parentSet, decoratorOptions);
  return judgements.length ? withCorrections(base, parentSet, { judgements, ...decoratorOptions }) : base;
};

export { withCorrections };
