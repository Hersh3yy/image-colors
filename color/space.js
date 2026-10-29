// color/space.js — colour-space conversions and the distances the core uses.
// Pure functions over chroma-js; nothing here knows about Vue, images or the CMS.
import chroma from 'chroma-js';

/** True when chroma can parse the value (hex, css name, ...). */
export const isValidColor = (value) => chroma.valid(value);

/** Canonical upper-case 6-digit hex, e.g. '#fff' -> '#FFFFFF'. Throws on invalid input. */
export const normalizeHex = (value) => chroma(value).hex().toUpperCase();

/** CIELAB [L, a, b] (D65, same constants as the extraction pipeline). */
export const hexToLab = (hex) => chroma(hex).lab();

/** OKLab [L, a, b] with L in 0..1. */
export const hexToOklab = (hex) => chroma(hex).oklab();

/** CIELAB [L, a, b] -> canonical hex (clipped to sRGB). */
export const labToHex = (lab) => chroma.lab(...lab).hex().toUpperCase();

/** A chroma colour object, for callers that compare one colour against many. */
export const toColor = (value) => chroma(value);

/**
 * CIEDE2000 (ΔE₀₀) — the Distance of CONTEXT.md. About 1 is the smallest
 * difference most people notice; above 10 two colours read as different colours.
 * Accepts hex strings or chroma objects.
 */
export const deltaE2000 = (a, b) => chroma.deltaE(a, b);

/**
 * Euclidean distance in OKLab, scaled by 100 so the numbers live on roughly the
 * same scale as ΔE₀₀ (black to white = 100). Accepts hex strings or chroma objects.
 */
export const oklabDistance = (a, b) => {
  const [l1, a1, b1] = chroma(a).oklab();
  const [l2, a2, b2] = chroma(b).oklab();
  return 100 * Math.hypot(l1 - l2, a1 - a2, b1 - b2);
};
