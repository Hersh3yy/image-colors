// Step 1 of the v1 re-analysis: read the preset names, image addresses and
// order from a VAMS (read only), and download every image once.
//
//   SOURCE_VAMS_API_KEY=... node scripts/reanalyse-v1/fetch-source.mjs OUT_DIR
//   (SOURCE_VAMS_BASE_URL defaults to https://app.use-vams.me)
//
// Writes OUT_DIR/source.json and OUT_DIR/images/<entry id>. OUT_DIR holds the
// client's data: keep it outside git. This script only sends GET requests:
// two to VAMS, one per image to wherever the image is stored.
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';

const out = process.argv[2];
const key = process.env.SOURCE_VAMS_API_KEY;
const base = (process.env.SOURCE_VAMS_BASE_URL || 'https://app.use-vams.me').replace(/\/$/, '');
if (!out || !key) {
  console.error('usage: SOURCE_VAMS_API_KEY=... [SOURCE_VAMS_BASE_URL=...] node fetch-source.mjs OUT_DIR');
  process.exit(64);
}
const outDir = resolve(out);
if (outDir.startsWith(resolve(import.meta.dirname, '../..'))) {
  console.error('OUT_DIR is inside the repository. Client data stays outside git: pick another folder.');
  process.exit(64);
}

const byType = async (slug) => {
  const response = await fetch(`${base}/api/entries/by-type/${slug}`, { method: 'GET', headers: { 'X-API-Key': key, Accept: 'application/json' } });
  if (!response.ok) throw new Error(`GET by-type/${slug}: ${response.status}`);
  const body = await response.json();
  return body?.data?.entries || [];
};

const presets = await byType('preset');
const images = await byType('processed-image');
await mkdir(join(outDir, 'images'), { recursive: true });

const byPreset = new Map();
for (const image of images) {
  const presetId = (image.content?.preset || [])[0];
  if (!presetId) continue;
  if (!byPreset.has(presetId)) byPreset.set(presetId, []);
  byPreset.get(presetId).push(image);
}

const source = { readFrom: new URL(base).host, presets: [], unattachedImages: images.filter((i) => !(i.content?.preset || [])[0]).length };
for (const [presetIndex, preset] of presets.entries()) {
  // The same order the app shows: the API's order of presets, images by `order`.
  const mine = (byPreset.get(preset.id) || []).sort((a, b) => (a.order || 0) - (b.order || 0));
  const entry = {
    id: preset.id, title: preset.title, index: presetIndex, order: preset.order ?? 0,
    status: preset.status ?? null, published_at: preset.published_at ?? null,
    description: typeof preset.content?.description === 'string' ? preset.content.description : '',
    images: [],
  };
  for (const image of mine) {
    const url = image.content?.source_image_url;
    if (!url) throw new Error(`Image ${image.id} (${image.title}) in "${preset.title}" has no source_image_url`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`GET ${url}: ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    await writeFile(join(outDir, 'images', image.id), bytes);
    entry.images.push({
      id: image.id, title: image.title, order: image.order ?? 0,
      status: image.status ?? null, published_at: image.published_at ?? null,
      source_image_url: url, contentType: response.headers.get('content-type') || '',
      bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
    });
    process.stdout.write('.');
  }
  source.presets.push(entry);
}

await writeFile(join(outDir, 'source.json'), JSON.stringify(source, null, 2) + '\n');
const count = source.presets.reduce((n, p) => n + p.images.length, 0);
console.log(`\n${source.presets.length} presets, ${count} images, ${source.unattachedImages} images without a preset. Written to ${outDir}`);
