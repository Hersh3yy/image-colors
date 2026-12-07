// Step 2 of the v1 re-analysis: analyse every image of OUT_DIR/source.json in
// headless Chrome with the app's own code, and write one import file in the
// shape VAMS stores.
//
//   node scripts/reanalyse-v1/run.mjs OUT_DIR TAG      -> OUT_DIR/import-TAG.json
//
// Run it twice (TAG a and b) and compare the two files byte for byte; only
// then hand one of them over. The page (page.js) is bundled from the app's
// composables, so the parent set, the settings and the call are the app's.
// Each run starts Chrome with a new, empty profile: a browser that has never
// used the app.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const [out, tag] = process.argv.slice(2);
if (!out || !tag) {
  console.error('usage: node run.mjs OUT_DIR TAG');
  process.exit(64);
}
const outDir = resolve(out);
const repo = resolve(import.meta.dirname, '../..');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const source = JSON.parse(await readFile(join(outDir, 'source.json'), 'utf8'));
const images = source.presets.flatMap((p) => p.images.map((i) => ({ ...i, presetId: p.id })));

// The page: the app's composables, with Nuxt's #app swapped for the small stand-in the tests use.
const bundle = await build({
  entryPoints: [join(import.meta.dirname, 'page.js')],
  bundle: true, format: 'esm', write: false, platform: 'browser', target: 'es2022', logLevel: 'error',
  alias: { '@': repo, '#app': join(repo, 'tests/mocks/nuxt-app.js') },
  define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' },
});
const pageJs = bundle.outputFiles[0].contents;
const html = '<!doctype html><meta charset="utf-8"><title>v1 re-analysis</title><script type="module" src="/page.js"></script>';

const results = new Map();
let started = null;
let finish;
const finished = new Promise((ok, fail) => { finish = { ok, fail }; });

const readBody = (req) => new Promise((ok) => { const parts = []; req.on('data', (c) => parts.push(c)); req.on('end', () => ok(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}'))); });
const server = createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    if (req.method === 'GET' && req.url === '/page.js') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(pageJs);
    if (req.method === 'GET' && req.url === '/source.json') return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(source));
    if (req.method === 'GET' && req.url.startsWith('/img/')) {
      const image = images.find((i) => i.id === req.url.slice(5));
      if (!image) return res.writeHead(404).end();
      return res.writeHead(200, { 'Content-Type': image.contentType || 'application/octet-stream' }).end(await readFile(join(outDir, 'images', image.id)));
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      res.writeHead(204).end();
      if (req.url === '/start') started = body;
      else if (req.url === '/result') { results.set(body.id, body); process.stdout.write(body.error ? 'x' : '.'); }
      else if (req.url === '/done') finish.ok();
      else if (req.url === '/fail') finish.fail(new Error(body.error));
      return;
    }
    res.writeHead(404).end();
  } catch (error) {
    res.writeHead(500).end(String(error));
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;

const profile = await mkdtemp(join(tmpdir(), 'v1-reanalysis-chrome-'));
// HEADFUL=1 opens a visible window (GPU canvas), to check it gives the same file as headless.
const chrome = spawn(CHROME, [...(process.env.HEADFUL ? [] : ['--headless=new']), `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', url], { stdio: 'ignore' });
const timeout = setTimeout(() => finish.fail(new Error('No result after 30 minutes')), 30 * 60 * 1000);
try {
  await finished;
} finally {
  clearTimeout(timeout);
  const exited = new Promise((ok) => chrome.once('exit', ok));
  chrome.kill();
  await exited;
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}

const failed = images.filter((i) => !results.get(i.id) || results.get(i.id).error);
if (failed.length) {
  console.error(`\n${failed.length} images failed:`, failed.map((i) => `${i.title}: ${results.get(i.id)?.error || 'no result'}`));
  process.exit(1);
}

// The shape VAMS stores, made by the app's own gateway (netlify/functions/shared/vams.js).
const require = createRequire(import.meta.url);
const { imageToContent } = require(join(repo, 'netlify/functions/shared/vams.js')).createVamsGateway({ http: {} });

const entries = [];
for (const preset of source.presets) {
  entries.push({ entry_type: 'preset', id: preset.id, title: preset.title, order: preset.order, status: preset.status, published_at: preset.published_at, content: { description: preset.description } });
}
for (const image of images) {
  const { colors, analysisSettings, metadata } = results.get(image.id);
  const content = imageToContent(image.presetId, { name: image.title, sourceImage: image.source_image_url, colors, analysisSettings, metadata });
  entries.push({ entry_type: 'processed-image', id: image.id, title: image.title, order: image.order, status: image.status, published_at: image.published_at, content });
}

const colours = entries.filter((e) => e.entry_type === 'processed-image').reduce((n, e) => n + e.content.colors.length, 0);
const file = {
  format: 'image-colors-v1-import/1',
  about: 'Image Colors v1: every image re-analysed with one fixed recipe. Each entry is a VAMS entry of the given type for the one account that owns Image Colors; ids are the entry ids the presets and images had on the source VAMS, so a processed-image content.preset points at a preset in this file.',
  recipe: { parentSet: started.parentSet, settings: started.settings, browser: execFileSync(CHROME, ['--version'], { encoding: 'utf8' }).trim() },
  source: { readFrom: source.readFrom },
  counts: { presets: source.presets.length, images: images.length, colors: colours },
  entries,
};
const target = join(outDir, `import-${tag}.json`);
await writeFile(target, JSON.stringify(file, null, 2) + '\n');
console.log(`\n${file.counts.presets} presets, ${file.counts.images} images, ${file.counts.colors} colours. Recipe: ${file.recipe.parentSet.id} v${file.recipe.parentSet.version}, seed ${file.recipe.settings.reproducibleRuns ? 'fixed' : 'NOT fixed'}, ${file.recipe.browser}. Written to ${target}`);
