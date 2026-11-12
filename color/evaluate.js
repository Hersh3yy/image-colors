// color/evaluate.js — the harness. A Comparer (or a Parent Colour Set version)
// ships only when this says it agrees with people at least as well as the one in
// use. Judgements: [{ hex, parentId, participant?, source? }].

import { toColor } from './space.js';

const round = (x) => Math.round(x * 1000) / 1000;

/** Agreement of one comparer with a body of Judgements, plus the confusion between parents. */
export const evaluateComparer = (comparer, judgements) => {
  let top1 = 0, top3 = 0;
  const confusion = {};
  const perParent = {};
  for (const j of judgements) {
    const ranked = comparer.rank(j.hex);
    const predicted = ranked[0]?.parentId ?? null;
    const inTop3 = ranked.slice(0, 3).some((r) => r.parentId === j.parentId);
    if (predicted === j.parentId) top1++;
    if (inTop3) top3++;
    confusion[j.parentId] ??= {};
    confusion[j.parentId][predicted] = (confusion[j.parentId][predicted] || 0) + 1;
    perParent[j.parentId] ??= { n: 0, correct: 0 };
    perParent[j.parentId].n++;
    if (predicted === j.parentId) perParent[j.parentId].correct++;
  }
  const n = judgements.length;
  return {
    comparer: { id: comparer.id, version: comparer.version },
    n,
    agreement: n ? round(top1 / n) : null,
    top3Agreement: n ? round(top3 / n) : null,
    perParent: Object.fromEntries(Object.entries(perParent).map(([id, s]) => [id, { ...s, agreement: round(s.correct / s.n) }])),
    confusion,
  };
};

/**
 * How often two people agree with each other on the same colour — the ceiling
 * no comparer should be expected to beat. Pairs are counted per colour across
 * different participants.
 */
export const interRaterAgreement = (judgements) => {
  const byHex = new Map();
  for (const j of judgements) {
    if (!j.participant) continue;
    const key = String(j.hex).toUpperCase();
    if (!byHex.has(key)) byHex.set(key, []);
    byHex.get(key).push(j);
  }
  let pairs = 0, agree = 0;
  for (const list of byHex.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let k = i + 1; k < list.length; k++) {
        if (list[i].participant === list[k].participant) continue;
        pairs++;
        if (list[i].parentId === list[k].parentId) agree++;
      }
    }
  }
  return { pairs, agreement: pairs ? round(agree / pairs) : null };
};

/**
 * Held-out agreement for a Comparer that is built from Judgements: each colour
 * is predicted by a comparer made from the judgements on every OTHER colour
 * (leave one colour out), so a judgement never helps predict itself or its
 * duplicates. With more than `maxColours` distinct colours a fixed sample of
 * them is tested (each still against all the others).
 *
 * @param {Function} makeComparer  (trainingJudgements) => comparer
 * @param {Array} judgements       [{ hex, parentId }]
 */
export const leaveOneColourOut = (makeComparer, judgements, { maxColours = 400 } = {}) => {
  const prepared = (judgements || []).map((j) => ({ ...j, key: String(j.hex).toUpperCase(), color: toColor(j.hex) }));
  const byHex = new Map();
  for (const j of prepared) {
    if (!byHex.has(j.key)) byHex.set(j.key, []);
    byHex.get(j.key).push(j);
  }
  const step = Math.max(1, Math.ceil(byHex.size / maxColours));
  const tested = [...byHex.keys()].filter((_, i) => i % step === 0);
  let n = 0, top1 = 0, top3 = 0, decided = 0;
  for (const key of tested) {
    const ranked = makeComparer(prepared.filter((j) => j.key !== key)).rank(key);
    if (ranked[0]?.decidedBy) decided++;
    for (const j of byHex.get(key)) {
      n++;
      if (ranked[0]?.parentId === j.parentId) top1++;
      if (ranked.slice(0, 3).some((r) => r.parentId === j.parentId)) top3++;
    }
  }
  return {
    n,
    colours: tested.length,
    totalColours: byHex.size,
    agreement: n ? round(top1 / n) : null,
    top3Agreement: n ? round(top3 / n) : null,
    decidedByJudgements: tested.length ? round(decided / tested.length) : null,
  };
};

/**
 * Where people and a comparer disagree most: [{ human, machine, count }] with
 * the parents resolved from the set, most frequent first.
 */
export const topConfusions = (evaluation, parentSet, limit = 8) => {
  const parent = (id) => parentSet.parents.find((p) => p.id === id) || { id, name: id ?? '—', hex: null };
  const pairs = [];
  for (const [human, row] of Object.entries(evaluation?.confusion || {})) {
    for (const [machine, count] of Object.entries(row)) {
      if (machine !== human) pairs.push({ human: parent(human), machine: parent(machine), count });
    }
  }
  return pairs.sort((a, b) => b.count - a.count).slice(0, limit);
};

/**
 * Compare comparers against each other on a set of colours (no Judgements needed):
 * how often each disagrees with the first one, its mean distance, and how many of
 * its choices are near-ties. Useful before any human data exists.
 */
export const compareComparers = (comparers, hexes, { tieMargin = 3 } = {}) => {
  const [baseline] = comparers;
  const baselineChoice = hexes.map((h) => baseline.rank(h)[0]?.parentId ?? null);
  return comparers.map((c) => {
    let disagree = 0, distanceSum = 0, ties = 0;
    hexes.forEach((h, i) => {
      const ranked = c.rank(h);
      if ((ranked[0]?.parentId ?? null) !== baselineChoice[i]) disagree++;
      distanceSum += ranked[0]?.distance ?? 0;
      if (ranked[1] && ranked[1].distance - ranked[0].distance < tieMargin) ties++;
    });
    const n = hexes.length || 1;
    return {
      comparer: { id: c.id, version: c.version },
      n: hexes.length,
      disagreementWithBaseline: round(disagree / n),
      meanDistance: round(distanceSum / n),
      nearTieShare: round(ties / n),
    };
  });
};
