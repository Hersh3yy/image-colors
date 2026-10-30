#!/usr/bin/env node
// The evaluation harness, from the command line.
//
//   npm run eval                                   # compare every Comparer on the corpus, with css-32
//   npm run eval -- --set human32                  # ... with the human-32 set
//   npm run eval -- --set path/to/parent-set.json  # ... with a saved set { id, version, name, parents:[{ id?, name, hex }] }
//   npm run eval -- --judgements judgements.json   # agreement with people: [{ hex, parentId, participant? }]
//   npm run eval -- --derive 16 --names /tmp/xkcd-rgb.txt --out derived.json
//                                                  # derive a Parent Colour Set from the corpus, name it from the survey
//
// Corpus: docs/experiments/corpus.json (a dump of the analysed paintings, see
// docs/experiments/README.md; not committed). Override with --corpus.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createComparer, listComparers } from '../color/comparers/index.js';
import { compareComparers, evaluateComparer, interRaterAgreement } from '../color/evaluate.js';
import { createParentSet, deriveParentSet, validateParentSet } from '../color/parentSet.js';
import { deltaE2000 } from '../color/space.js';
import { css32 } from '../color/parentSets/css32.js';
import { human32 } from '../color/parentSets/human32.js';

const argv = process.argv.slice(2);
const args = {};
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next && !next.startsWith('--') ? next : true;
}
const corpusPath = args.corpus || 'docs/experiments/corpus.json';
const pct = (x) => (x === null || x === undefined ? 'n/a' : `${(100 * x).toFixed(0)}%`);

const loadSet = (which) => {
  if (!which || which === 'css32') return css32;
  if (which === 'human32') return human32;
  return createParentSet(JSON.parse(readFileSync(which, 'utf8')));
};

if (!existsSync(corpusPath)) {
  console.error(`No corpus at ${corpusPath}. Dump one with docs/experiments/vams/vams-dump.php or pass --corpus.`);
  process.exit(1);
}
const images = JSON.parse(readFileSync(corpusPath, 'utf8'));
const swatches = images.flatMap((img) => (img.colors || []).filter((c) => c.hex).map((c) => ({ hex: c.hex, share: c.pct || 1 })));
console.log(`corpus: ${images.length} images, ${swatches.length} swatches (${corpusPath})`);

if (args.derive) {
  const k = Number(args.derive);
  let namer;
  if (args.names) {
    const survey = readFileSync(args.names, 'utf8').split('\n').filter((l) => /^[a-z]/.test(l)).map((l) => { const [n, h] = l.trim().split(/\t+/); return { n, h }; });
    namer = (hex) => survey.map((s) => ({ n: s.n, d: deltaE2000(hex, s.h) })).sort((a, b) => a.d - b.d)[0].n;
  }
  const set = deriveParentSet({ swatches, k, seed: Number(args.seed || 1), id: `derived-${k}`, name: `Derived from ${images.length} paintings`, namer, derivedFrom: corpusPath });
  console.log(`\nderived ${k} parents (share-weighted k-means in CIELAB, seed ${args.seed || 1}):`);
  set.parents.forEach((p) => console.log(`  ${p.hex}  ${String(p.share).padStart(5)}%  ${p.id.padEnd(22)} ${p.name}`));
  const v = validateParentSet(set);
  console.log(`  ${v.ok ? 'no anchors closer than 8 ΔE' : v.problems.map((p) => `${p.type}: ${p.parents.join(' ~ ')}${p.distance ? ` (${p.distance})` : ''}`).join('; ')}`);
  if (args.out) {
    writeFileSync(args.out, JSON.stringify({ id: set.id, version: set.version, name: set.name, derivedFrom: set.derivedFrom, notes: set.notes, parents: set.parents.map(({ id, name, hex, share }) => ({ id, name, hex, share })) }, null, 2));
    console.log(`  written to ${args.out}`);
  }
}

const set = loadSet(args.set);
const validity = validateParentSet(set);
console.log(`\nparent set: ${set.id} v${set.version} — ${set.parents.length} parents; ${validity.ok ? 'no anchors closer than 8 ΔE' : validity.problems.length + ' problems: ' + validity.problems.map((p) => `${p.parents.join('~')}${p.distance ? ` ${p.distance}` : ''}`).join(', ')}`);

const comparers = listComparers().map((c) => createComparer(c.id, set));
const hexes = swatches.map((s) => s.hex);
console.log('\ncomparers on the corpus (first row is the baseline):');
console.log('  comparer       disagree  meanΔ  near-ties(<3)');
for (const r of compareComparers(comparers, hexes)) {
  console.log(`  ${r.comparer.id.padEnd(14)} ${pct(r.disagreementWithBaseline).padStart(8)}  ${String(r.meanDistance).padStart(5)}  ${pct(r.nearTieShare).padStart(8)}`);
}

if (args.judgements) {
  const judgements = JSON.parse(readFileSync(args.judgements, 'utf8'));
  console.log(`\nagreement with ${judgements.length} judgements:`);
  for (const c of comparers) {
    const r = evaluateComparer(c, judgements);
    console.log(`  ${c.id.padEnd(14)} top-1 ${pct(r.agreement)}  top-3 ${pct(r.top3Agreement)}`);
  }
  const irr = interRaterAgreement(judgements);
  console.log(`  people with each other: ${irr.agreement === null ? 'n/a (no colour judged by two people)' : pct(irr.agreement)} over ${irr.pairs} pairs`);
}
