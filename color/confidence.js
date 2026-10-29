// color/confidence.js — Confidence is presentation: a 0–100 value derived from a
// Distance for display next to it. It is not a probability (CONTEXT.md).

/**
 * The curve the app has always shown: 100 − (ΔE^0.85 / 20)·100, floored at 0.
 * Reaches 0 at ΔE ≈ 33.9; "confidence < 20" corresponds to ΔE > 26.1.
 */
export const confidenceFromDistance = (distance, threshold = 20) => {
  if (distance === null || distance === undefined || Number.isNaN(distance)) return 0;
  const adjusted = Math.pow(Math.max(0, distance), 0.85);
  const score = Math.max(0, 100 - (adjusted / threshold) * 100);
  return Math.round(score * 100) / 100;
};
