#!/usr/bin/env node
// Stamp every processed image on VAMS with a Parent Colour Set version.
//
// Images analysed before versions existed carry a `parent` per colour from
// whatever list was active at the time (51 different names on prod). This
// re-assigns every colour from its stored hex against ONE set (human-32 by
// default), keeps the old assignment as `legacyParent`, and sets the
// `parent_colors` relation. Idempotent: images that already have a relation
// are skipped.
//
//   VAMS_API_KEY=… node scripts/migrate-parent-sets.mjs            # dry run: reports, writes nothing
//   VAMS_API_KEY=… node scripts/migrate-parent-sets.mjs --apply    # creates the set entry if missing, updates images
//   node --env-file=.env scripts/migrate-parent-sets.mjs           # same, key and VAMS_BASE_URL from .env (local VAMS)
//   options: --set human32|css32  --base-url https://app.use-vams.me  --max-distance 15 --min-margin 2  --limit N
//
// After it has run, do not re-run VAMS's `strapi:import-image-colors`: that
// import rewrites every image from the Strapi snapshot and would undo this.
import { fileURLToPath } from 'node:url';
import { rematchImage } from '../color/rematch.js';
import { human32 } from '../color/parentSets/human32.js';
import { css32 } from '../color/parentSets/css32.js';

const SETS = { human32, css32 };

/** What one image's content becomes. Pure, so it can be tested. */
export const planImageMigration = (content, set, { maxDistance = 15, minMargin = 2 } = {}) => {
  const image = { colors: content.colors || [], metadata: {} };
  const out = rematchImage(image, set, { problematic: { maxDistance, minMargin } });
  const changed = out.colors.filter((c, i) => (image.colors[i]?.parent?.name || null) !== c.parent.name).length;
  return {
    changed,
    total: out.colors.length,
    content: {
      preset: content.preset || [],
      source_image_url: content.source_image_url || '',
      colors: out.colors,
      analysis_settings: content.analysis_settings || {},
      average_confidence: out.metadata.averageConfidence,
      problematic_count: out.metadata.problematicMatches.length,
      // parent_colors is filled with the set entry's uuid by the caller
    },
  };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const main = async () => {
  const argv = process.argv.slice(2);
  const opt = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback; };
  const apply = argv.includes('--apply');
  const set = SETS[opt('set', 'human32')];
  if (!set) throw new Error(`--set must be one of ${Object.keys(SETS).join('|')}`);
  const baseUrl = opt('base-url', process.env.VAMS_BASE_URL || 'https://app.use-vams.me');
  const limit = Number(opt('limit', 0)) || 0;
  const rules = { maxDistance: Number(opt('max-distance', 15)), minMargin: Number(opt('min-margin', 2)) };
  const apiKey = process.env.VAMS_API_KEY;
  if (!apiKey) throw new Error('VAMS_API_KEY is not set');

  // VAMS throttles the entries routes (60/min per key): on a 429 wait for the
  // window it names and try again, so a long run never dies half-way.
  const api = async (path, init = {}, attempt = 1) => {
    const res = await fetch(`${baseUrl}/api${path}`, { ...init, headers: { 'X-API-Key': apiKey, Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers || {}) } });
    if (res.status === 429 && attempt <= 6) {
      const wait = Math.min(60, Number(res.headers.get('retry-after')) || 10);
      console.log(`  throttled, waiting ${wait}s (attempt ${attempt})`);
      await sleep(wait * 1000);
      return api(path, init, attempt + 1);
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${init.method || 'GET'} ${path} -> ${res.status} ${body?.message || ''} ${body?.errors ? JSON.stringify(body.errors) : ''}`);
    return body?.data;
  };

  // 1. the set entry
  const setsData = await api('/entries/by-type/parent-colors');
  const setTypeId = setsData.entry_type.id;
  let entry = (setsData.entries || []).find((e) => e.title === set.name && Number(e.content?.version) === set.version);
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} — set ${set.name} v${set.version}: ${entry ? `exists (${entry.id})` : 'missing'}`);
  if (!entry) {
    if (apply) {
      entry = await api('/entries', { method: 'POST', body: JSON.stringify({ entry_type_id: setTypeId, title: set.name, content: { version: set.version, colors: set.parents.map(({ id, name, hex }) => ({ id, name, hex })), notes: set.notes } }) });
      console.log(`  created ${entry.id}`);
    } else {
      console.log('  would create it');
    }
  }
  const setUuid = entry?.id || '<new-set-uuid>';

  // 2. the images
  const imagesData = await api('/entries/by-type/processed-image');
  const images = imagesData.entries || [];
  const todo = images.filter((img) => !(img.content?.parent_colors || []).length);
  console.log(`images: ${images.length}, without a Parent Colour Set: ${todo.length}${limit ? ` (limit ${limit})` : ''}`);

  const before = {}, after = {};
  const failures = [];
  let changedTotal = 0, colourTotal = 0, done = 0;
  for (const img of limit ? todo.slice(0, limit) : todo) {
    const plan = planImageMigration(img.content || {}, set, rules);
    (img.content?.colors || []).forEach((c) => { const n = c.parent?.name || '(none)'; before[n] = (before[n] || 0) + (c.percentage || 0); });
    plan.content.colors.forEach((c) => { after[c.parent.name] = (after[c.parent.name] || 0) + (c.percentage || 0); });
    changedTotal += plan.changed; colourTotal += plan.total;
    if (done < 3) {
      console.log(`  ${img.title}: ${plan.changed}/${plan.total} colours change parent, e.g. ` + plan.content.colors.slice(0, 3).map((c) => `${c.color} ${c.legacyParent?.name || '-'}→${c.parent.name} (${c.parent.distance.toFixed(1)})`).join(', '));
    }
    if (apply) {
      // One rejected image must not stop the other 172: note it and go on.
      try {
        await api(`/entries/${img.id}`, { method: 'PUT', body: JSON.stringify({ content: { ...plan.content, parent_colors: [setUuid] } }) });
      } catch (error) {
        failures.push({ title: img.title, id: img.id, message: error.message });
      }
      await sleep(1100); // the entries routes are throttled at 60/min
    }
    done++;
  }
  const top = (t) => Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, v]) => `${n} ${(v / Math.max(1, done)).toFixed(1)}%`).join(', ');
  console.log(`\n${done - failures.length} images ${apply ? 'updated' : 'planned'}; ${changedTotal}/${colourTotal} colours change parent (${colourTotal ? Math.round((100 * changedTotal) / colourTotal) : 0}%)`);
  console.log(`before (51 names): ${top(before)}`);
  console.log(`after  (${set.id}):  ${top(after)}`);
  if (failures.length) {
    console.log(`\n${failures.length} images were rejected by VAMS and are unchanged:`);
    failures.slice(0, 10).forEach((f) => console.log(`  ${f.title} (${f.id}): ${f.message}`));
    if (failures.some((f) => /source.image.url/i.test(f.message))) {
      console.log('  Hint: images without a source URL need `processed-image.source_image_url` to be optional — re-run VAMS\'s ImageColorsSeeder, then this script again.');
    }
    process.exitCode = 1;
  }
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => { console.error(error.message); process.exit(1); });
}
