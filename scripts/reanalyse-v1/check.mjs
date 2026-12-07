// Step 4 of the v1 re-analysis: after the import, read the presets back the
// way the app does (its own gateway, netlify/functions/shared/vams.js) and
// compare them with the import file: every preset, every image in its order,
// every colour.
//
//   VAMS_BASE_URL=... VAMS_API_KEY=... node scripts/reanalyse-v1/check.mjs OUT_DIR/import-a.json
//
// Reads only (two GET requests).
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { join, resolve } from 'node:path';

const path = process.argv[2];
if (!path || !process.env.VAMS_BASE_URL || !process.env.VAMS_API_KEY) {
  console.error('usage: VAMS_BASE_URL=... VAMS_API_KEY=... node check.mjs IMPORT_JSON');
  process.exit(64);
}
process.env.CMS_SOURCE = 'vams';
const file = JSON.parse(await readFile(resolve(path), 'utf8'));
const require = createRequire(import.meta.url);
const { fetchPresetsFromVams, contentToImage } = require(join(import.meta.dirname, '../../netlify/functions/shared/vams.js'));

const { data } = await fetchPresetsFromVams();
const problems = [];
const presets = file.entries.filter((e) => e.entry_type === 'preset');
const images = file.entries.filter((e) => e.entry_type === 'processed-image');
let checkedImages = 0;
let checkedColours = 0;
let driftedNumbers = 0;

// Equal, except that a long decimal may come back with its last digit changed:
// VAMS-rust (serde_json without float_roundtrip) does that, PHP VAMS does not.
// Such numbers are counted, not reported as a difference.
const same = (a, b) => {
  if (typeof a === 'number' && typeof b === 'number') {
    if (a === b) return true;
    const close = Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
    if (close) driftedNumbers++;
    return close;
  }
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((k) => same(a[k], b[k]));
  }
  return isDeepStrictEqual(a, b);
};

for (const preset of presets) {
  const live = data.find((p) => p.id === preset.id);
  if (!live) { problems.push(`missing preset "${preset.title}"`); continue; }
  if (live.attributes.Name !== preset.title) problems.push(`preset ${preset.id}: name "${live.attributes.Name}" instead of "${preset.title}"`);
  const expected = images.filter((i) => i.content.preset[0] === preset.id).sort((a, b) => a.order - b.order).map((i) => ({ title: i.title, ...contentToImage(i) }));
  const got = live.attributes.processed_images;
  if (got.length !== expected.length) problems.push(`"${preset.title}": ${got.length} images instead of ${expected.length}`);
  expected.forEach((want, index) => {
    const have = got[index];
    if (!have || have.name !== want.name) return problems.push(`"${preset.title}" image ${index + 1}: "${have?.name}" instead of "${want.name}"`);
    if (have.sourceImage !== want.sourceImage) problems.push(`"${want.name}": another image address`);
    if (!same(have.colors, want.colors)) problems.push(`"${want.name}": colours differ`);
    if (!same(have.analysisSettings, want.analysisSettings)) problems.push(`"${want.name}": settings differ`);
    checkedImages++;
    checkedColours += have.colors.length;
  });
}
const extra = data.filter((p) => !presets.some((e) => e.id === p.id));
if (extra.length) problems.push(`${extra.length} presets on VAMS that are not in the file: ${extra.map((p) => `"${p.attributes.Name}"`).join(', ')}`);

console.log(`VAMS has ${data.length} presets. Checked ${presets.length} presets, ${checkedImages} of ${images.length} images, ${checkedColours} of ${file.counts.colors} colours against the file.`);
if (problems.length) {
  console.log(`${problems.length} problems:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(driftedNumbers ? `All the same, except ${driftedNumbers} long decimals whose last digit changed on the way through VAMS (no effect on any chart).` : 'All the same, to the last digit.');
