// color/names.js — propose a human name for a colour from the xkcd survey
// centroids (CC0). Used when a Parent Colour Set is derived from the paintings:
// the machine finds the centres, the survey says what people call them, and a
// person keeps or renames.
import { SURVEY_NAMES } from './parentSets/surveyNames.js';
import { toColor, deltaE2000 } from './space.js';

let prepared = null;
const prepare = () => {
  if (!prepared) prepared = SURVEY_NAMES.map(([name, hex]) => ({ name, hex, color: toColor(hex) }));
  return prepared;
};

/** The survey name nearest to a colour by ΔE₀₀: { name, hex, distance }. */
export const nearestSurveyName = (hex) => {
  const c = toColor(hex);
  let best = null, bestDistance = Infinity;
  for (const entry of prepare()) {
    const d = deltaE2000(c, entry.color);
    if (d < bestDistance) { bestDistance = d; best = entry; }
  }
  return { name: best.name, hex: best.hex, distance: bestDistance };
};

const titleCase = (s) => s.replace(/\b[a-z]/g, (m) => m.toUpperCase());

/**
 * A namer for deriveParentSet: title-cased survey names, made unique within one
 * set ("Dark Brown", "Dark Brown 2") so two nearby centres never share a name.
 */
export const createSurveyNamer = () => {
  const used = new Map();
  return (hex) => {
    const base = titleCase(nearestSurveyName(hex).name);
    const n = (used.get(base) || 0) + 1;
    used.set(base, n);
    return n === 1 ? base : `${base} ${n}`;
  };
};
