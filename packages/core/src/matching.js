// matching.js — everything about matching: colour spaces, Parent Colour Sets,
// Comparers, Assignment, naming, re-matching and the evaluation harness.
// Pure functions, no Vue, no network.
export * from './space.js';
export * from './confidence.js';
export * from './parentSet.js';
export * from './comparers/index.js';
export * from './assign.js';
export * from './reference.js';
export * from './match.js';
export * from './evaluate.js';
export * from './rematch.js';
export * from './names.js';
export { css32, CSS32_PARENTS } from './parentSets/css32.js';
export { human32, HUMAN32_PARENTS } from './parentSets/human32.js';
