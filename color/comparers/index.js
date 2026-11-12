// The Comparer registry (Strategy). A Comparer ranks the parents of a Parent
// Colour Set for one colour: { id, version, label, rank(hex) -> [{ parentId, name,
// hex, distance }] best first }. New comparers register here, and only together
// with a result from the evaluation harness (color/evaluate.js).
import { META as DELTA_E_META, createDeltaE2000Comparer } from './deltaE2000.js';
import { META as OKLAB_META, createOklabComparer } from './oklab.js';
import { META as JUDGEMENTS_META, createWithJudgementsComparer } from './withJudgements.js';

const REGISTRY = {
  [DELTA_E_META.id]: { ...DELTA_E_META, create: createDeltaE2000Comparer },
  [OKLAB_META.id]: { ...OKLAB_META, create: createOklabComparer },
  // Needs options.judgements; without them it behaves exactly like deltaE2000.
  [JUDGEMENTS_META.id]: { ...JUDGEMENTS_META, create: createWithJudgementsComparer },
};

export const DEFAULT_COMPARER_ID = DELTA_E_META.id;

export const listComparers = () =>
  Object.values(REGISTRY).map(({ id, version, label, usesJudgements = false }) => ({ id, version, label, usesJudgements }));

export const isComparerId = (id) => Object.prototype.hasOwnProperty.call(REGISTRY, id);

export const createComparer = (id = DEFAULT_COMPARER_ID, parentSet, options = {}) => {
  const entry = REGISTRY[id];
  if (!entry) throw new Error(`Unknown comparer "${id}". Known: ${Object.keys(REGISTRY).join(', ')}`);
  if (!parentSet?.parents?.length) throw new Error('A comparer needs a Parent Colour Set with parents');
  return entry.create(parentSet, options);
};
