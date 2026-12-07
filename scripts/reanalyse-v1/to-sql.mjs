// Step 3 of the v1 re-analysis: turn an import file into SQL that a VAMS-rust
// database loads, for one account.
//
//   node scripts/reanalyse-v1/to-sql.mjs OUT_DIR/import-a.json account@example.com > OUT_DIR/import.sql
//   psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f OUT_DIR/import.sql
//
// The SQL is one transaction. It stops without changing anything when the
// account is missing, when one of the four Image Colors entry types is
// missing, or when any of the file's entry ids is already in the database (so
// it cannot load twice). Every entry is written as published, as VAMS only
// lists published entries. The file holds client data: keep it outside git.
import { readFile } from 'node:fs/promises';

const [path, email] = process.argv.slice(2);
if (!path || !email) {
  console.error('usage: node to-sql.mjs IMPORT_JSON ACCOUNT_EMAIL > import.sql');
  process.exit(64);
}
const file = JSON.parse(await readFile(path, 'utf8'));
if (file.format !== 'image-colors-v1-import/1') throw new Error(`Not an import file: ${file.format}`);

const q = (value) => (value === null || value === undefined ? 'NULL' : `'${String(value).replace(/'/g, "''")}'`);
const ids = file.entries.map((e) => q(e.id)).join(', ');
const lines = [
  `-- Image Colors v1 import: ${file.counts.presets} presets, ${file.counts.images} images, ${file.counts.colors} colours.`,
  `-- Recipe: ${file.recipe.parentSet.id} v${file.recipe.parentSet.version}, repeatable runs ${file.recipe.settings.reproducibleRuns ? 'on' : 'OFF'}, ${file.recipe.browser}.`,
  'BEGIN;',
  `DO $$ BEGIN
  IF (SELECT count(*) FROM users WHERE lower(email) = lower(${q(email)})) <> 1 THEN RAISE EXCEPTION 'There is not exactly one account with that email address.'; END IF;
  IF (SELECT count(*) FROM entry_types WHERE slug IN ('preset', 'processed-image', 'parent-colors', 'judgement')) <> 4 THEN RAISE EXCEPTION 'The Image Colors entry types are missing: run db:seed image_colors first.'; END IF;
  IF EXISTS (SELECT 1 FROM entries WHERE id IN (${ids})) THEN RAISE EXCEPTION 'Some of these entries are already there: this file was loaded before.'; END IF;
END $$;`,
];
for (const e of file.entries) {
  lines.push(`INSERT INTO entries (id, user_id, entry_type_id, title, content, status, published_at, "order", created_at, updated_at) VALUES (${q(e.id)}, (SELECT id FROM users WHERE lower(email) = lower(${q(email)})), (SELECT id FROM entry_types WHERE slug = ${q(e.entry_type)}), ${q(e.title)}, ${q(JSON.stringify(e.content))}::json, 'published', COALESCE(${q(e.published_at)}::timestamp, now()), ${Number(e.order) || 0}, now(), now());`);
}
lines.push(`SELECT (SELECT count(*) FROM entries WHERE id IN (${ids}) AND entry_type_id = (SELECT id FROM entry_types WHERE slug = 'preset')) AS presets, (SELECT count(*) FROM entries WHERE id IN (${ids}) AND entry_type_id = (SELECT id FROM entry_types WHERE slug = 'processed-image')) AS images;`);
lines.push('COMMIT;');
process.stdout.write(lines.join('\n') + '\n');
