// play.js — the colour matching game, "Sort this colour": what a round draws
// from and shows. Pure: a component only renders this and records the answer
// (a Judgement). Its own entry point: image-colors-core/play.
import { assignColor } from './assign.js';

/** Small deterministic PRNG (mulberry32), so a shuffle can be repeated for the same seed. */
const mulberry32 = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const seededShuffle = (items, seed) => {
  const out = [...items];
  const random = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const hexSeed = (hex) => parseInt(String(hex).replace('#', ''), 16) || 1;

/**
 * Every distinct colour of the images with its Assignment under the comparer.
 * `ties` are the near-ties (runner-up within `tieMargin`): where the machine is
 * least sure, so where a person's answer teaches most.
 *
 * @param {Array} images     [{ name, colors: [{ color, percentage }] }]
 * @param {Object} comparer  from createComparer
 * @returns {{ ties: Array, rest: Array, size: number }} items: { hex, share, image, assignment, tie }
 */
export const buildPlayPool = (images, comparer, { tieMargin = 3, rules } = {}) => {
  const byHex = new Map();
  for (const image of images || []) {
    for (const c of image?.colors || []) {
      if (!c?.color) continue;
      const hex = String(c.color).toUpperCase();
      const known = byHex.get(hex);
      if (known) known.share = Math.max(known.share, c.percentage || 0);
      else byHex.set(hex, { hex, share: c.percentage || 0, image: image.name || null });
    }
  }
  const items = [...byHex.values()].map((item) => {
    const assignment = assignColor(comparer, item.hex, rules);
    return { ...item, assignment, tie: assignment.margin < tieMargin };
  });
  return { ties: items.filter((i) => i.tie), rest: items.filter((i) => !i.tie), size: items.length };
};

/**
 * The next colour to show: mostly near-ties, never one already seen in this
 * session. Returns null when the pool is used up.
 */
export const drawFromPool = (pool, seen, random = Math.random, { tieShare = 0.7 } = {}) => {
  const ties = pool.ties.filter((i) => !seen.has(i.hex));
  const rest = pool.rest.filter((i) => !seen.has(i.hex));
  if (!ties.length && !rest.length) return null;
  const list = ties.length && (!rest.length || random() < tieShare) ? ties : rest;
  return list[Math.floor(random() * list.length)];
};

export const remainingInPool = (pool, seen) =>
  pool.ties.filter((i) => !seen.has(i.hex)).length + pool.rest.filter((i) => !seen.has(i.hex)).length;

/**
 * The tiles shown for a colour: the comparer's top three, in an order that does
 * not give away which one it would pick (people favour the first option; a
 * fixed order would inflate agreement). The same colour always gets the same order.
 */
export const playTiles = (item) => seededShuffle(item.assignment.alternatives, hexSeed(item.hex));
