<!--
  PROJECT.md — the cockpit for this repo. One file to open and know where things stand.
  Maintained by the `project-cockpit` skill. The assessment (status/issues/roadmap) is
  refreshed each session; the Diary at the bottom only grows. App-code changes need a
  green light; main is merged to only when sure.
-->
<!-- clickup_list:901507464634 -->

# Image Colors — cockpit

**What it is** · A Nuxt app that reads a painting, extracts its dominant colours, matches each to a parent colour and a Pantone reference, and saves sets of analysed images as presets. Client: Itamar Gilboa (earlier docs say Benjamin Gijzel; that was wrong). No contract signed; he sells screenshots of the parent-colour pie chart and wants the tool exclusive. **Decision 2026-11-15:** two tracks sharing one colour library — v1 is Itamar's app (fixed, half-baked ideas out, corrections and light training in; branch `v1`), v2 is Hiren's own product (research, accounts, deeper learning; branch `V2`). Long-term goal: which colours evoke which moods in museum paintings.
**Stack** · Nuxt 3 · Vue 3 · Tailwind · Netlify Functions · DO Spaces · chroma-js + ml-kmeans
**Status** · 🟢 Two tracks since 2026-11-15 (one shared colour library later). **v1 — Itamar's app, branch `v1`:** private behind a server-checked login, uploads take only real images, one matching seam (CIEDE2000 Strategy + "learn from my corrections" Decorator), grouping and naming unified, play mode and leftovers out, corrections and Training in. Plan and what is left: `docs/v1-plan.md` (go live, clean the bucket, workshop). **v2 — Hiren's product, branch `V2`:** Phases 1–3 of `docs/v2-core-audit-and-plan.md`. Both run against a local VAMS; nothing pushed, prod untouched.
**Repo** · GitHub `Hersh3yy/image-colors` · branches: **`v1`** (Itamar's app; becomes `main` when it goes live) · **`V2`** (Hiren's product; research) · `image-colors-v2` (VAMS-cutover base, superseded by both) · `main` (what Netlify serves today). Rule for both work branches: every commit functional on its own, one clear sentence each.
**Hosting** · Netlify · files on the `bengijzel` DO Spaces bucket · content on VAMS (prod DB; VAMS write routes await deploy)
**ClickUp** · list `901507464634`
**Last assessed** · 2026-11-15

---

## Run it

```bash
npm install
npx vitest run     # tests (green, 128)
npx nuxt build     # build (green) — NOT while the dev server is up: it wipes .nuxt and kills netlify dev
npm run dev        # UI only (the functions 404: no presets, no judgements)
npm run eval       # harness: Comparers on the corpus dump, Judgements, derive a Parent Colour Set (see scripts/eval.mjs)
```

**Everything local, no production key (since 2026-11-12):**
```bash
# 1. VAMS on this machine (docker postgres up; host PHP). Launch config `vams-local` does exactly this on :8787.
cd ~/Code/VAMS && DB_HOST=127.0.0.1 php artisan db:seed --class=ImageColorsSeeder > /dev/null   # entry types incl. judgement (it prints a key: keep it out of logs)
IMAGE_COLORS_ENV=~/Code/image-colors/.env DB_HOST=127.0.0.1 php artisan tinker --execute 'include "'$HOME'/Code/image-colors/scripts/local-vams/setup.php";'   # local dev user + key -> .env
DB_HOST=127.0.0.1 php artisan strapi:import-image-colors --user=image-colors-dev@vams.test | tail -1                                                       # its own copy of the 22 presets
# 2. the app with its functions (launch config `image-colors-netlify`, :8899), then open http://localhost:8899 and log in with the local password (`APP_PASSWORD` in `.env`, `local-dev`)
npx netlify-cli dev --offline --no-open --port 8899 --target-port 3001 --command 'npx nuxt dev --port 3001'
# 3. stamp the stored images with a Parent Colour Set (dry run first)
node --env-file=.env scripts/migrate-parent-sets.mjs && node --env-file=.env scripts/migrate-parent-sets.mjs --apply
```
The local dev user (`image-colors-dev@vams.test`) owns its own copy of the data; Itamar's local entries are untouched. Uploading a *new* image still needs the Spaces keys (`MY_AWS_*`).

**Pick up on another machine (as of 2026-11-16).** Read this first; the assistant's notes stay on the old laptop.

Where things are:
- **Client is Itamar Gilboa** (older docs said Benjamin; wrong). Nothing signed. He sells screenshots of the parent-colour chart and wants the tool exclusive.
- **`v1`** = Itamar's app, pushed. Login, one matching seam, cleaned up, tested locally against the live site. Plan and what is left: `docs/v1-plan.md`.
- **`V2`** = Hiren's own product (research: play mode, more comparers, evaluation), pushed. It still has the old public `?access` token; port v1's security commit before V2 is ever deployed.
- **`image-colors-v2`** = the old base (superseded; its 2026-11-06 research is merged into both). **`main`** = what Netlify serves today (coloranalyzer.art, `?access=` token).
- Rule for both branches: every commit works on its own and says what it does in one sentence. Never run `nuxt build` while the dev server is up (it kills netlify dev).
- The VAMS seeder change for v1 (a `judgement` entry type, `source_image_url` optional) is committed on the old laptop's VAMS `main` but **not pushed** (pushing VAMS `main` deploys). It travels as `docs/vams-image-colors-seeder.patch`: in `~/Code/VAMS` run `git am ~/Code/image-colors/docs/vams-image-colors-seeder.patch`, then push when you are ready to deploy. Production also needs `php artisan db:seed --class=ImageColorsSeeder` before v1 goes live.

Run everything locally (no production key needed):
```bash
# 0. Docker Desktop running; VAMS cloned next to this repo (~/Code/VAMS), composer install done
cd ~/Code/VAMS && docker compose up -d postgres
DB_HOST=127.0.0.1 php artisan migrate
DB_HOST=127.0.0.1 php artisan db:seed --class=ImageColorsSeeder > /dev/null      # prints a key: keep it out of logs
# local dev user + key + login written into image-colors/.env (no secrets printed)
IMAGE_COLORS_ENV=~/Code/image-colors/.env DB_HOST=127.0.0.1 php artisan tinker --execute 'include "'$HOME'/Code/image-colors/scripts/local-vams/setup.php";'
DB_HOST=127.0.0.1 php artisan strapi:import-image-colors --user=image-colors-dev@vams.test | tail -1   # the 22 presets / 173 images
# serve VAMS on :8787 (local file storage)
PHP_INI_SCAN_DIR=:docker/dev-php DB_HOST=127.0.0.1 APP_URL=http://127.0.0.1:8787 DO_SPACES_DRIVER=local DO_SPACES_LOCAL_ROOT=$PWD/public/local-spaces DO_SPACES_ENDPOINT=http://127.0.0.1:8787 DO_SPACES_BUCKET=local-spaces php artisan serve --host=127.0.0.1 --port=8787

# 1. the app with its functions on :8899; open http://localhost:8899, password = APP_PASSWORD in .env
cd ~/Code/image-colors && git checkout v1 && npm install
node --env-file=.env scripts/migrate-parent-sets.mjs --apply      # stamp the images with a parent-colour set (dry run without --apply)
npx netlify-cli dev --offline --no-open --port 8899 --target-port 3001 --command 'npx nuxt dev --port 3001'
```
To test uploads, add `MY_AWS_ACCESS_KEY_ID` and `MY_AWS_SECRET_ACCESS_KEY` (the Spaces key, from Netlify or DigitalOcean) to `.env`. They write to the real `bengijzel` bucket, so delete test images afterwards.

For the Claude desktop app's browser pane, two launch configs go in `~/Code/.claude/launch.json` (not in git):
```json
{ "name": "vams-local", "runtimeExecutable": "bash", "port": 8787,
  "runtimeArgs": ["-c", "cd ~/Code/VAMS && PHP_INI_SCAN_DIR=:docker/dev-php DB_HOST=127.0.0.1 APP_URL=http://127.0.0.1:8787 DO_SPACES_DRIVER=local DO_SPACES_LOCAL_ROOT=$HOME/Code/VAMS/public/local-spaces DO_SPACES_ENDPOINT=http://127.0.0.1:8787 DO_SPACES_BUCKET=local-spaces php artisan serve --host=127.0.0.1 --port=8787"] },
{ "name": "image-colors-netlify", "runtimeExecutable": "bash", "port": 8899,
  "runtimeArgs": ["-c", "cd ~/Code/image-colors && npx netlify-cli dev --offline --no-open --port 8899 --target-port 3001 --command 'npx nuxt dev --port 3001'"] }
```

Next steps for v1 (from `docs/v1-plan.md`): seed prod VAMS, run the migration on prod with Itamar's key, set the Netlify env (`APP_PASSWORD`, `APP_SESSION_SECRET`, `CMS_SOURCE=vams`, `VAMS_API_KEY`, Spaces keys; remove the two old token variables), merge `v1` into `main`, then check one login, one preset load and one save. Then clean the bucket of uploads strangers may have made.

## Status

Track A is complete: the test suite runs (it never did — `jest` under Vitest), the percentages are now counted in one colour space, every settings slider reaches the pipeline, and the public preset token + world-readable objects are locked down. The ML/feedback stack is untouched by request, pending a read of the audit. Persistence still writes to Strapi; the move to VAMS is the next big arc.

## Issues

Full detail in `docs/image-colors-atlas.html` and `docs/audit-*.md`.

| Sev | Issue | Where |
|---|---|---|
| closed | Two `calculateConfidence` (score vs distance) — one curve in `color/confidence.js` since V2 Phase 1 | `color/confidence.js` |
| closed (v1) | "Color family" meant two things: the HSL hue bands are gone; one grouping (parent colour) and one name source (colour survey) | `components/molecules/ParentColorGroups.vue` |
| closed | ML/feedback stack (3 dead attempts) removed on `V2` 2026-10-30; the correction modal stays, Play v2 comes with Judgements (plan Phase 3) | `docs/v2-core-audit-and-plan.md` §2 |
| future | Pantone list has no recorded source/licence — needed before museum use | `assets/processed_colors.json` |
| open | 27 of the 173 stored images have no source URL; VAMS had the field `required`, so every API update of them (app save, migration) was rejected. Fixed in the VAMS seeder (`required => false`) — **uncommitted in `~/Code/VAMS`, must be seeded on prod before the migration runs there** | `VAMS/database/seeders/ImageColorsSeeder.php` |
| open | Server rendering buys this app nothing (it is a token-gated SPA) and caused two bugs here (stored state reset on load; hydration mismatch still logged for the parent-colour strip). Candidate: `ssr: false` — Hiren's call, it changes the Netlify output | `nuxt.config.ts` |
| open | Upload progress bars never show: `uploadStatus` is a per-call ref, so `ImageControls` and `ActivePreset` each own a private copy (from the 2026-11-06 audit) | `composables/usePresets.js` |
| plan | Extract the colour core as a package (`docs/core-separation-and-audit.md`, V2b): maths + matching on pixels, lists injected, canvas decode as a separate browser entry. On v1/V2 most of it lives in `color/` already | `color/`, `services/imageAnalyzerSupport.js` |
| open | VAMS throttles entries at 60 requests/min per key: a fast play session or a 13-image save sits close to it. Judgements queue and retry; raising the limit on the VAMS routes is still wanted (cutover plan step 1) | `VAMS/routes/api.php` |
| closed | `deno.lock` / `.netlify` are now ignored | `.gitignore` |

## Guide

- **Pipeline**: `useImageAnalysis` → `imageAnalyzer.analyzeImage` (the Facade) → `colorAnalysis.getImageColors` (k-means in LAB, now counting pixels in LAB) → `colorMatcher.matchColors` (CIEDE2000). Settings map through `settingsToAnalysisOptions`.
- **Vocabulary** (`CONTEXT.md`): keep the code's words — Preset, Processed Image, Analysis Settings, Parent Color, Pantone Match, Feedback, Knowledge Base. `reproducibleRuns` seed is opt-in (Hiren likes the RNG variation).
- **Persistence** today: presets → Strapi via `netlify/functions/presets`; images/model → DO Spaces (`netlify/functions/shared/storage-config.js` centralises bucket/endpoint/URL). Moving to **VAMS** (see that project's cockpit).
- **Design patterns** (`docs/design-patterns.md`): Knowledge Base = Decorator; persistence = Adapter/gateway; keep the Facade; avoid Strategy/Singleton/Builder/State.

## Hard parts

### Counting colour shares in LAB, not RGB

🔭 **What it does** — k-means groups pixels in CIELAB. The old code converted the centroids back to RGB and then assigned every pixel by RGB distance — a different geometry, so the percentages described a *different* partition than the swatches shown. Now each pixel is converted with `rgbToLab` (sRGB gamma-decode → XYZ under D65 → Lab, the same constants chroma-js uses) and assigned to the nearest LAB centroid.

⚖️ **Why this way** — `chroma(r,g,b).lab()` per pixel builds an object for half a million pixels; a bare function is the same math at a fraction of the cost. Counting from the k-means labels was the other option, but it turns "share of the painting" into an estimate of the downscaled sample.

🗣️ **Say it to a senior** — "We cluster and count in the same space now, LAB both ways, so the percentages belong to the swatches they're shown with."

---

### A Vue ref mistaken for the composable

🔭 **What it does** — `useAnalysisSettings()` returns `{ settings, updateSettings, ... }`. `app.vue` did `const { settings: analysisSettings }`, so `analysisSettings` *was* the ref. Every later `analysisSettings.settings.value` was `undefined`, swallowed by `?.`, so reanalysis silently ran with `{}` — all defaults. Two sliders were also dropped when the options object was rebuilt by hand.

⚖️ **Why this way** — Rather than patch the call sites, the pipeline now takes the whole settings object through one tested `settingsToAnalysisOptions`, so a dropped setting fails a test instead of a user.

🗣️ **Say it to a senior** — "Destructuring renamed the ref to look like the composable, so reads were undefined and swallowed by optional chaining — I moved the settings→options mapping into one tested function."

---

### One `parentColors` for the whole app (`useState`, not per-call refs)

🔭 **What it does** — A composable is a function; `const x = ref(...)` inside it makes a *new* ref every call, so `app.vue` and `ImageControls` each owned a private copy of settings and parent colours, kept roughly in sync only by the prop/emit chain. `useState(key, init)` returns the same ref for a key for the life of the app — one instance for every caller.

⚖️ **Why this way** — Hoisting the `ref` to module scope works in a pure SPA, but SSR is on: a module-level ref lives for the whole Node process and leaks one request's state into the next render. `useState` is the per-request-safe form of the same idea and survives hydration.

🗣️ **Say it to a senior** — "Per-call refs gave every caller its own state; I moved the shared ones onto `useState` keys so there's one instance app-wide without SSR cross-request leakage."

---

### Lifecycle hooks only belong to a component (`getCurrentInstance()` guard)

🔭 **What it does** — `onMounted` attaches to the component currently in `setup()`, found via Vue's internal "current instance" pointer. The reset button called `useParentColors()` from a click handler — no instance — so the hook had nothing to attach to and warned. `getCurrentInstance()` reads that pointer; null → skip registering.

⚖️ **Why this way** — Dropping `onMounted` would also work (the eager load already runs), but the guard keeps the composable safe from both setup and handlers without changing component behaviour.

🗣️ **Say it to a senior** — "Lifecycle hooks need an active instance; I guard `onMounted` with `getCurrentInstance()` so the composable is callable from event handlers too."

---

### Testing Nuxt composables without Nuxt (`#app` alias → mock)

🔭 **What it does** — `#app` is a Nuxt virtual module that only resolves inside Nuxt's Vite config. Plain Vitest can't, so any test importing a composable that imports `#app` dies at module load — even if it only wanted a pure helper. `vitest.config.js` aliases `#app` to `tests/mocks/nuxt-app.js`: a keyed-ref `useState` plus `useRoute`/`useRuntimeConfig` stubs.

⚖️ **Why this way** — Relying on auto-imports (no explicit import) breaks the moment a test *calls* the composable; `@nuxt/test-utils` boots a whole Nuxt per test. The alias is the thin seam.

🗣️ **Say it to a senior** — "`#app` is a Nuxt virtual module; I aliased it to a keyed-ref mock so composables stay unit-testable in plain Vitest."

---

### Auto-import names carry the folder — a tier move is a rename

🔭 **What it does** — With default `components/` settings Nuxt derives the tag from the path: `molecules/ParentColors.vue` → `<MoleculesParentColors>`. Promote it to `organisms/` and the tag becomes `<OrganismsParentColors>`; the old tag silently resolves to nothing. That's why V1a touched call sites, not just files.

⚖️ **Why this way** — `pathPrefix: false` makes tags folder-independent, but then atomic tiers are only a filing convention invisible at the call site. The prefix is what makes the tier readable in a template.

🗣️ **Say it to a senior** — "Nuxt prefixes auto-imported components with their directory, so an atomic-tier move is a rename at every call site — I kept the prefix because it makes the tier visible."

---

### Normalized presets in VAMS + the Strapi-shape adapter (`netlify/functions/shared/vams.js`)

🔭 **What it does** — Strapi embedded every analysed image inside one preset row (hence the 413s). VAMS stores one `preset` entry + one `processed-image` entry per image, linked by an `entry_relation` (array of entry uuids in `content.preset`). The gateway fetches both types, groups images by that uuid with a `Map`, sorts by `order`, and re-emits the legacy `{ data: [{ id, attributes: { Name, processed_images } }] }` — so `usePresets` and the components are untouched. Preset `id` = the VAMS uuid, so update/delete target the right entry.

⚖️ **Why this way** — Rewriting the UI to VAMS's native shape couples v2 to the CMS while both are in flux. Keeping Strapi's shape at the boundary is an anti-corruption layer: the CMS can change again and only `vams.js` moves. Update is replace-all-images — simple and correct; diff only if saves get big.

🗣️ **Say it to a senior** — "Presets are normalized in VAMS; the gateway re-stitches them into the legacy Strapi shape at the boundary, so the CMS swap is invisible above the function layer."

## Roadmap — near future

v2 sequence, in Hiren's order (2026-10-01). Each a sitting or two; research before any model work.

- [ ] V1: clean up + implement atomic design across `components/` (atoms/molecules/organisms honest, dead code out) <!-- id:v1 cu:123kjkdm9kp -->
- [x] V1a (mechanical, done 2026-10-01): typo `OverallAnalaysis`→`OverallAnalysis`; stray root `AlternativeMatches`→`molecules/`; oversized molecules promoted to organisms: `ColorDetailsTable` (390), `ColorFamilyBreakdown` (183), `ParentColors` (198) — tags + test paths updated, 32 tests green <!-- cu:123kjkdm9kq -->
- [ ] V1b: real page layer — `layouts/default.vue` (header/status/toolbar/controls shell) + `pages/index.vue`; `app.vue` becomes `<NuxtLayout><NuxtPage/>` instead of a 396-line god component <!-- cu:123kjkdm9kr -->
- [ ] V1c: `atoms/BaseModal` — 6 modals each hand-roll `fixed inset-0 … z-50` (one is `z-60`), mixed `isVisible`/`v-if`, no shared Escape/backdrop close; migrate `ColorEditModal`, `ScreenshotModal`, then the ML ones when V4 clears them <!-- cu:123kjkdm9kt -->
- [ ] V1d: dedupe colour display — `ColorFamilyCompact` (155) vs `ColorFamilyBreakdown` (183) both take `colors: Array`; `ColorPercentages` / `ColorPercentageTooltip` / `ColorListItem` / `ColorCard` / `MobileColorGrid` overlap on one colour object; keep `atoms/ColorSwatch` as the atom they all compose <!-- cu:123kjkdm9ku -->
- [ ] V1e: split `organisms/ImageControls` (675) into upload / settings-sliders / parent-colours pieces (needs `atoms/BaseSlider`, `atoms/BaseCard`) <!-- cu:123kjkdm9kv -->
- [ ] V1f/B2 (step 1 done 2026-10-01): `parentColors` + `analysisSettings` are shared `useState` — the duplicate-instance bug is gone; `#app` aliased to `tests/mocks/nuxt-app.js` for Vitest. Step 2: same for presets/images, then `useNotifications` replaces the `headerRef.showNotification` bus; then the prop/emit plumbing can go. B2 comes **before** V1b — the layout can only own header/toolbar once state is shared <!-- cu:123kjkdm9kw -->
  - ML stack removed on `V2` (2026-10-30): `services/learning/**`, `PlayModal`, `TrainModal`, `KnowledgeBaseModal`, `DebugPanel`, `KnowledgeBaseManager`, seven function folders, TensorFlow. `FeedbackModal` (slimmed) + `FeedbackManager` stay: they are the working correction path
- [ ] B1: one `color/` module — merge the two colorUtils; one `calculateConfidence` = score, rename the distance one <!-- id:b1 cu:123kjkdhp5u -->
- [ ] B2: a store (Pinia/useState) + one `useNotifications()`; kill the `headerRef.showNotification` bus and duplicate composable instances <!-- id:b2 cu:123kjkdhp5v -->
- [ ] Rename the HSL "color family" grouping → Hue Group <!-- id:b3 cu:123kjkdhp5w -->
- [ ] V2: package-currency pass — `npm outdated`, patch/minor now, Nuxt 4 / Tailwind 4 / Vitest 5 behind the build+test check; one chart library, imported not CDN (today: Highcharts via CDN `<script>` in app.vue — note Highcharts is paid for commercial use). Candidates for Vue: vue-echarts, vue-chartjs, Unovis. TanStack Charts 1.0 (2026-10) is Grammar-of-Graphics, SVG-default, but ships React + vanilla-DOM entries only, no Vue adapter yet — watch, don't adopt; confirm it still runs <!-- id:b4 cu:123kjkdhp5x -->
- [ ] V3: audit `netlify/functions/*` — what each does, which are dead; pick the design patterns to apply (refactoring.guru; `docs/design-patterns.md`) <!-- id:v3 cu:123kjkdm9kx -->
- [x] V4 (done 2026-10-30): what was being attempted is written down and judged in `docs/v2-core-audit-and-plan.md` §2–3 — three learning stacks, 0 feedback ever stored; the parent list drifted to 51 names on disk; the CSS anchors sit ≥10 ΔE from what people mean by 13 of 32 names; 41 % of real swatches are near-ties <!-- id:v4 cu:123kjkdm9ky -->
- [ ] V5: correct the colour analysis using research (colour analysis only — not the model): decode, clustering space, CIEDE2000 matching, percentages <!-- id:v5 cu:123kjkdm9kz -->
- [ ] V6: persist "matching to other colours" — parent-colour + Pantone matches saved with each processed image in the preset (VAMS `processed-image.colors` already carries `parent`/`pantone`; make sure the app round-trips it) <!-- id:v6 cu:123kjkdm9m0 -->
- [x] V6b (done 2026-10-30 as Core v2 Phase 2): parent colours are versioned Parent Colour Sets — `parent-colors` entries via `netlify/functions/parent-sets`, the working list carries its source, every new result is stamped with the set id, images can be re-matched against any version from their stored hexes. Left: run the migration that stamps the 173 existing images <!-- id:v6b cu:123kjkdm9m2 -->
- [ ] V7: research only — updating the colour-matching model, play mode, feedback loop; decide after reading, no build <!-- id:v7 cu:123kjkdm9m3 -->
- [ ] **Core v2** (plan: `docs/v2-core-audit-and-plan.md` §5, branch `V2`) — where it stands on 2026-11-12:
  - [x] Phase 1 `color/` module: Parent Colour Sets with stable ids, Comparers (Strategy), Assignment with margin, evaluation harness, learning stacks deleted
  - [x] Phase 2 versioned Parent Colour Sets on VAMS (= V6b); migration run on local VAMS (173/173 stamped, 51 names → 32) — **prod run pending** (key + seeder)
  - [x] Phase 3 Judgements on VAMS (corrections + play mode "Sort this colour"), Evaluation panel, the judgement-aware Comparer, Comparer as a setting
  - [ ] **Collect judgements** — nothing is learned until people play: ~30 for a first read, a few hundred for a reliable one, two people on the same colours for the ceiling. Then let the Evaluation decide the default Comparer
  - [ ] Go live: VAMS seeder on prod (judgement type, optional source URL) → migration `--apply` on prod → push `V2` → Netlify env (`CMS_SOURCE=vams`, key, tokens) → smoke test. Folds into the cutover plan (`docs/vams-cutover-plan.md`), whose gateway hardening is done on `V2`
  - [ ] Phase 4 naming-model Comparer (Heer & Stone / xkcd survey): P(name | colour) mapped onto the active set; ships only if the Evaluation beats CIEDE2000
  - [ ] Phase 5 extraction (= V5): OKLab clustering option, colour-managed decode, Web Worker; the harness answers "does it change assignments?"
  - [ ] Parent-colour workshop with Itamar (v1): derive a set from his presets, rename, freeze as his version 2
  - V7's question is answered by the plan's §3

## Roadmap — far future

- [x] C: Strapi→VAMS: VAMS api-key write API built + tested; 22 presets/173 images migrated; v2 reads+writes VAMS via `CMS_SOURCE=vams` (`netlify/functions/shared/vams.js`). Left: deploy VAMS branch to prod, flip env, retire Strapi <!-- id:c1 cu:123kjkdhp5y -->
- [ ] Colour-managed decode (ICC) + linear-light/OKLab clustering option <!-- id:d1 cu:123kjkdhp5z -->
- [ ] Parent-colour list workshop with Itamar (versioned) <!-- id:d2 cu:123kjkdhp60 -->
- [ ] Museum workflow redesign: collections, batch upload with wall labels, review queue, exports <!-- id:e1 cu:123kjkdhp61 -->
- [ ] Knowledge Base decision: keep-or-prune the ML stack, then Feedback that persists + evaluation harness <!-- id:f1 cu:123kjkdhp62 -->
- [ ] Mood study (research, not a shipped feature) <!-- id:f2 cu:123kjkdhp63 -->

---

## Diary

### 2026-11-15 — two tracks; v1 cleaned up
- Client is Itamar Gilboa (docs said Benjamin; corrected). No contract; he sells pie-chart screenshots and wants the tool exclusive. Decision: v1 for him, v2 as Hiren's product, one colour library shared later.
- Branch `v1` cut from `V2`, 8 commits: one matching seam (CIEDE2000 behind the Strategy registry, learning from corrections as a Decorator + Settings switch; OKLab and the judgement comparer stay on V2); grouping only by parent colour and names only from the colour survey (HSL family and grayscale rules gone); **login** (signed HttpOnly cookie, required by presets/upload/parent-sets/judgements) and **upload hardening** (real images only, 10 MB, clean names) — the public access token is gone, which is what let anyone upload and got the site flagged; play mode out, Evaluation → Training; half-built leftovers removed; two bugs found in the browser fixed (presets not loading after login, re-match not updating the settings card).
- Verified on local VAMS end to end, test correction removed. 132 tests, build green. Left: go live, clean the bucket, workshop — see `docs/v1-plan.md`.

### 2026-11-12 — local VAMS, the migration for real, Phase 3
- No production key to hand, so everything now runs locally: VAMS served from the working tree on :8787 (launch config `vams-local`), a dedicated local user `image-colors-dev@vams.test` with its own key and its own copy of the 22 presets / 173 images (`scripts/local-vams/setup.php` writes `.env`; the key is never printed), the app with its functions on :8899 (`image-colors-netlify`).
- **Running the migration against a real VAMS found what the dry runs could not:** 27 images have no source URL and VAMS rejected their update (`source_image_url` was `required`). The same would have broken saving such a preset from the app. Seeder now makes it optional (VAMS working tree, uncommitted), the gateway's saves are all-or-nothing (a rejected image rolls back what was created), the migration carries on past a rejected image. Result locally: 173/173 stamped with human-32 v1, 51 parent names → 32, every colour keeps its `legacyParent`, 731 colours flagged for review; a second run is a no-op.
- **Phase 3 landed (16 commits, 30 on `V2`):** VAMS `judgement` entry type + `judgements` function; `useJudgements` (a localStorage queue that only lets go when VAMS confirms); corrections are recorded as Judgements, keep the parent id and survive a re-match; play mode "Sort this colour" (near-ties first, tile order hides the machine's pick, keys 1–3/N/S/Esc); a third Comparer, `deltaE2000+judgements`, that settles near-ties by nearby judgements and never overrides the Distance; the Evaluation panel (agreement per Comparer with an Agresti–Coull margin, held-out for the judgement-built one, inter-rater ceiling, top confusions, comparers on the images on screen); the Comparer as a setting.
- **Bugs found by actually using it, all older than this session:** the toolbar had been hidden under the header since the atomic refactor, so its buttons (and the old play/train/knowledge ones) could never be clicked — the two actions now sit in the header and `MainToolbar` is gone; state initialised from localStorage inside `useState` came back as the server's default on every load, so analysis settings had not survived a reload since 2026-10-01 (`useStoredState` fixes the class); the settings emit/re-apply plumbing looped until Vue aborted with "Maximum recursive updates exceeded" (removed — one shared state needs no plumbing); a malformed SVG path logged an error per table row; two timers fired after teardown and made the suite flaky under load.
- Browser-checked against local VAMS: 22 presets load; the saved human-32 version is offered and loaded; "10 Best" shows human-32 parents and 3–7 flagged colours per image with reasons; play mode recorded answers that reached VAMS (and, when I killed the functions server by running a build, waited in the queue and went out after a reload); the Evaluation read them back; a correction changed its row and was stored; switching the Comparer to OKLab and re-matching changed 12 of 40 rows and switching back restored them. The smoke-test judgements were deleted again: local VAMS holds 0.
- Not done: nothing pushed; prod untouched; VAMS seeder change uncommitted in `~/Code/VAMS` (pushing VAMS `main` deploys); no real judgements exist yet, so the Evaluation has nothing to say about which Comparer is better.

### 2026-11-06 — research: split the algorithm; audit what was attempted (on `image-colors-v2`, other laptop; merged into `v1` and `V2` on 2026-11-16)
- Question 1 (can v2 develop the algorithm v1 later uses?): **yes**. Ran the maths core in plain Node: `imageAnalyzerSupport.js` recovers a synthetic 60/30/10 palette exactly, seeded. Only `colorMatcher.js` (Nuxt `@/assets` alias + tfjs hook) and the Blob→pixels loader are coupled. Design for `packages/core` (`image-colors-core`): colour lists injected, frozen result shape + golden test, `browser.js` adapter, publish tagged versions for v1. New roadmap **V2b**. Doc: `docs/core-separation-and-audit.md` Part A.
- Question 2 (what was attempted; dead/redundant/naming/patterns): two read-only audits, cross-checked at the cited lines. Six attempts A–F (2025-03-16 drop, TensorFlow 04-07/08, settled on the in-app override 04-11); `netlify/functions/learning/` has never been routable (Netlify wants `learning/learning.js`); four incompatible feedback contracts; `match.js` uses its own 18-colour palette and a different confidence formula. Prune set **5,807 lines** + tfjs/tfjs-node. **V4 is answered; the prune decision is Hiren's.** Dead code, 15 redundancies, naming, pattern smells: Part B2–B6.
- **Regression found and fixed (mine, `9237251`):** after B2 step 1 shared `settings` via `useState`, `ImageControls.vue:654` deep-watched it and emitted, `app.vue` replaced `settings.value` → endless loop on any slider move (Vue dev caps at 100; prod no cap). Removed the watcher (shared state needs no emit; Apply still emits). Tests green; slider verified in the browser.
- Pre-existing breakage surfaced (not fixed, listed in Issues + V1g): undeclared `toast` → ReferenceError; `BaseButton` no slot; blank Reanalyze icon; confidence read as distance; `node-fetch` undeclared; upload progress never shows.
- No other code changed. ClickUp synced.

### 2026-10-30 — core audit + v2 plan; branch `V2`
- Read the whole colour core, the three learning stacks and the play/train/feedback UI; measured the 32 parent colours against the 2 310 reference colours, the xkcd colour survey (CC0) and the 173 analysed paintings on prod VAMS (read-only). Findings, design and phases in `docs/v2-core-audit-and-plan.md`; scripts in `docs/experiments/` (the corpus dump stays out of git).
- Headlines: 60 % of painted surface lands in five greys; CSS anchors differ from the human meaning of the same name by ≥10 ΔE for 13 of 32 names (Chocolate 36.9, Brown 21.8); swapping anchor hexes changes 41 % of assignments, swapping the metric 24–32 %; 41 % of swatches are near-ties (<3 ΔE); "problematic" (= ΔE > 26.1) flags 0 % of real swatches; the parent list on disk drifted to 51 names (`Grey`+`Gray`, three `Brown` hexes); deleting one default parent colour deletes all 32 (`ParentColors.vue:158`). A corpus-derived 16-parent set, auto-named from the survey (almost black, dark brown, slate grey, faded blue, putty, clay brown …), is the workshop starter for Benjamin.
- Proposed decisions (plan §6): delete the learning stacks; Strategy for Comparers (reverses the Sept design note — now ≥3 real implementations and a harness); Parent Colour Sets versioned with stable ids; Play v2 = Judgements; human-32 as version 1.
- Branch `V2` opened from `image-colors-v2`. Hiren's rule for it: each commit functional on its own, one clear sentence. Nothing pushed.
- **Phase 1 landed the same day, 7 commits, each green on tests + build:** (1) the audit/plan; (2) `color/` — spaces, Parent Colour Sets with stable ids (`css-32` v0, `human-32` v1), ΔE₀₀ + OKLab Comparers (Strategy), Assignment with margin, matching, evaluation harness, 26 tests; (3) the pipeline routed through `color/`, inert ML branch gone, one confidence curve; (4) the three learning stacks, six modals, seven function folders, `data/colors.js` and TensorFlow removed (−31 k lines; the correction modal stays, slimmed); (5) parent colours carry stable ids — editing a default no longer overwrites Red, deleting one no longer wipes all 32; (6) problematic = distance > `maxParentDistance` or margin < `minParentMargin`, both ΔE₀₀ (the old confidence slider flagged nothing); (7) `npm run eval`. Smoke-tested in the browser: editor, sliders, an analysis whose review list says *why* ("Forest Green is only 0.3 ΔE further", "ΔE 18.2 from Gray · Olive is only 1.0 ΔE further").
- Pre-existing, not touched: console shows a hydration mismatch and a malformed SVG `d` attribute in an icon (not from V2).
- **Phase 2 landed the same evening, 6 more commits:** (8) `rematchImage` — any analysed image re-assigned against any set from stored hexes, legacy parent kept as `legacyParent`; derived sets named from the xkcd survey (`color/names.js`, 949 CC0 centroids); (9) VAMS gateway as an injectable factory with tests against a fake VAMS, `parent-sets` function (GET versions / POST a version), every saved image stamped with `parent_colors`, `average_confidence`, `problematic_count`, metadata rebuilt on read; (10) `useParentSets` + the working list knows its source (`useParentColors.activeParentSet`, draft = local v0); (11) `ParentSetBar` in the Parent Colors tab: load a version, save the list as a new version, derive from the images on screen, re-match them; (12) preset update creates before it deletes; (13) `scripts/migrate-parent-sets.mjs` (dry run by default, `--apply` writes, paced for the 60/min throttle). Browser-checked: load human-32 → analyse → derive ("Faded Blue", "Tree Green", "Dark Taupe" …) → re-match → the review list explains the near-ties.
- Offline dry run of the migration over the corpus dump: 56 % of the 2 261 stored colours change parent under human-32, 51 names become 32, 731 colours would be flagged for review at 15/2 ΔE. The live run needs `VAMS_API_KEY` in the shell (the assistant may not read the key from the VAMS DB): `VAMS_API_KEY=… node scripts/migrate-parent-sets.mjs` (dry), then `--apply`.
- Still Hiren's call: the default set after the migration (human-32 as v1 is what the script writes) and the vocabulary additions in the plan §4.1.

### 2026-10-14 — re-assessment (update pass)
No code moved since the story-deck push earlier today. Branch `image-colors-v2` is up to date with origin and the working tree is clean apart from two untracked files: `deno.lock`, which netlify-cli writes during dev and which is not in `.gitignore`, and `docs/v2-analysis-kickoff.md`, an uncommitted kickoff prompt from the earlier v2-analysis sitting that still names the superseded `v2-analysis-renewal` branch. Neither file has ever been tracked, so both are safe to leave, ignore, or commit as docs. Re-ran the suite and it is green: 7 files, 32 tests, exit 0. Did not re-run `nuxt build` this pass; the last recorded state is green. Nothing is staged and nothing is blocking, so the branch is safe to push as is (it already matches origin). Resume point is unchanged: B2 step 2, sharing presets/images on `useState`, then `useNotifications`.

### 2026-10-14 — story deck + mirror push
- Published **Image Colors for Nami** (16-slide story of the v2 + VAMS arc, how a painting travels, where it's saved, V1–V7): https://claude.ai/artifact/STRK8vebpYFv6mbz3aSTtH (press N for speaker notes).
- Everything pushed: this branch, VAMS `main`, and a clean `vams-cms` snapshot of Itamar's site on the `Hersh3yy/ItaGil` mirror (includes the atomic sort + package minors once held back).
- ClickUp mirrored on 2026-10-08 (23 items). Chart-library note on V2.

### 2026-10-06 — hand-off to another machine; branch hygiene
- Pushed `image-colors-v2` to origin (22 commits over `main`: Track A + the v2 work). It is now the single work branch.
- Branch clean-up (rule 3) — **assessed, not executed** (branch deletion needs Hiren's hand): `v2-analysis-renewal` is identical to `tests-and-more-atomic-design-efforts` (`c4ca52d`) and both are fully contained in `image-colors-v2`; remote `refactored-for-modularity` (2025-04) and `simplify-and-add-machine-learning` (2025-03) have 0 commits unique vs `main`. All four are superseded. To finish:
  ```bash
  git branch -D v2-analysis-renewal tests-and-more-atomic-design-efforts
  git push origin --delete tests-and-more-atomic-design-efforts refactored-for-modularity simplify-and-add-machine-learning
  ```
- VAMS side: the API-key write API + preset migration reached VAMS `main` and were pushed (auto-deploy) by a later sitting, so prod VAMS can create/update/delete entries now. VAMS branch `image-colors-v2` deleted (superseded).
- ClickUp not synced: `CLICKUP_API_KEY` not in this shell.
- Repo left on `image-colors-v2`.

### 2026-10-01 — v2 arc: VAMS persistence wired (branch `image-colors-v2`)
- Prio from Hiren: **make new presets in VAMS** (migration secondary). VAMS api-key routes were read-only by design, so built `storeWithApiKey`/`updateWithApiKey`/`destroyWithApiKey` on VAMS (reuses `EntryService` + field_config validation + per-user entry-type grant; writes scoped to the key owner; deliberately no plan/rate gate). 5 feature tests green. VAMS commit `73174f4`.
- Migrated the 22 Strapi presets → 22 `preset` + 173 `processed-image` entries on prod VAMS (`strapi:import-image-colors`, idempotent by `strapi_id`). VAMS commit `9b7ceb7`.
- img-clrs: `netlify/functions/shared/vams.js` gateway + `CMS_SOURCE=vams` toggle in the presets function — read, create, update (replace-images), delete, all re-stitched into the Strapi shape so `usePresets`/components are untouched. Preset `id` = VAMS entry uuid. Commits `77197f3`, `e9799d6`.
- Gotchas found: VAMS local docker `api` is php 8.3 but composer needs 8.4 → ran artisan on **host** (php 8.5); VAMS `.env` points at the **prod DO DB** (port 25060), so host artisan = prod. netlify-cli 27 dropped `--targetPort`. Itamar's VAMS api_key goes in `VAMS_API_KEY` (gitignored `.env`, never committed).
- Not done: VAMS branch not deployed to prod (write routes live only on host-served `:8787`); nothing pushed. Roadmap rewritten to Hiren's v2 sequence V1–V7.

### 2026-09-06 — Track A done + renewal docs
- A1–A6: tests+CI, deleted 11 dead components, dropped unused non-ML deps, fixed the LAB percentage bug + removed the lightness fudge + optional seed, wired the settings sliders (an `app.vue` destructured-ref bug), removed the `'banana'` token + made objects private + centralised storage config.
- Wrote the audit + roadmap docs under `docs/` (atlas, renewal plan, design-patterns, cms-data-model, kickoff) and `CONTEXT.md`.
- Kept the whole ML/feedback stack by request, pending a read of `docs/audit-ml-feedback.md`.
- 8 commits on `tests-and-more-atomic-design-efforts`, none pushed.
