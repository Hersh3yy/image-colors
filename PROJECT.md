<!--
  PROJECT.md — the cockpit for this repo. One file to open and know where things stand.
  Maintained by the `project-cockpit` skill. The assessment (status/issues/roadmap) is
  refreshed each session; the Diary at the bottom only grows. App-code changes need a
  green light; main is merged to only when sure.
-->
<!-- clickup_list:901507464634 -->

# Image Colors — cockpit

**What it is** · A Nuxt app that reads a painting, finds its dominant colours, sorts each one under a parent colour and names it from a Pantone-like reference list, and saves sets of analysed paintings as presets. Client: the painter Itamar Gilboa (docs before 2026-11-15 say Benjamin Gijzel; that was wrong). Nothing is signed; Itamar sells screenshots of the parent-colour chart and wants the tool to stay exclusive. Two tracks since 2026-11-15: `v1` is Itamar's app, `V2` is Hiren's own product, and both are meant to share one colour library. Long-term question: which colours evoke which moods in museum paintings.
**Stack** · Nuxt 3 · Vue 3 · Tailwind · Netlify Functions · DO Spaces · VAMS (Hiren's CMS) · chroma-js + ml-kmeans
**Status** · 🟡 Target set by Hiren on 2026-12-06 (Roadmap, "Stages"): `v1` goes on its own domain with Itamar's data imported, on VAMS Rust, with the colour code from the package `image-colors-core`; the live site (`main`) stays as it is. Built for it: the package (1.0.0, `feat/image-colors-core`) and the preset-saving repair (`claude/image-colors-ui-1d1b05`, 195 tests and the build green, on `origin`, not merged). Not there yet: VAMS Rust has no write routes, no Image Colors entry types, no import of his data and no address, so the app could only list and open presets against it (checklist in `docs/v1-plan.md`). Earlier in December: December sprint item is `V2b`, the colour library as its own package. `v1` and `V2` are green (134 and 128 tests, both builds) and pushed; neither is live. Since 2026-12-03 the package exists on branch `feat/image-colors-core` (not pushed, not merged): `image-colors-core` 1.0.0 in `packages/core`, 163 tests and the build green, the app running on it; overrides (steps 7 and 9) wait for Hiren's yes on the format. This laptop's checkout moved from the superseded `image-colors-v2` to `v1` on 2026-12-01.
**Repo** · GitHub `Hersh3yy/image-colors` · work branches `v1` (Itamar's app; since 2026-12-06 it gets its own site and domain, and `main` stays the live site) and `V2` (Hiren's product); `V2b` gets its own branch `feat/image-colors-core` cut from `v1`. `image-colors-v2` is superseded and waits for deletion (see Issues).
**Hosting** · Netlify serves `main` (the old app with the `?access=` token) · files on the `bengijzel` DO Spaces bucket · content on VAMS (`app.use-vams.me`)
**ClickUp** · list `901507464634`
**Last assessed** · 2026-12-06

<!-- plain-words: the paragraph below feeds the Image Colors section on hiren.ninja -->
In plain words: Image Colors looks at a photo of a painting and tells you which colours it is made of and how much of each. It then sorts every colour under a short list of main colours that the painter chose, like Ochre or Slate Grey, and gives it the nearest name from a large reference list of printing colours. The part that does the looking and sorting is now being lifted out of the app into a separate colour engine. You hand it the painting, the painter's main colours and the reference list, and it hands back the matches. When the painter disagrees with a match, they can write down a rule, "this shade is Ochre", and the engine follows that rule from then on. Nothing is guessed by a trained model. The painter's own rules decide.

---

## Run it

```bash
git checkout v1            # or V2; image-colors-v2 is the old base
npm ci
npx vitest run             # v1: 28 files, 134 tests green (2026-12-01); V2: 27 files, 128 tests;
                           # feat/image-colors-core: 32 files, 163 tests (2026-12-03), the app and the package in one run
npm test --prefix packages/core   # feat/image-colors-core: the package alone, in plain Node (13 files, 76 tests)
npm run build              # green on both; never while the dev server is up, it wipes .nuxt and kills netlify dev
npm run dev                # UI only; the functions 404, so no presets and no judgements
npm run eval               # harness: Comparers on the corpus dump, Judgements, derive a Parent Colour Set
```

This laptop keeps the repo at `~/Documents/koala/img-clrs` and VAMS at `~/Documents/koala/VAMS`; the block below was written on the other laptop and uses `~/Code/image-colors` and `~/Code/VAMS`. This laptop's VAMS does not have the `judgement` entry type yet: apply `docs/vams-image-colors-seeder.patch` there first (`git am`), and do not push VAMS `main` unless you mean to deploy.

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

Superseded on 2026-12-06 (see the go-live checklist in `docs/v1-plan.md`: own domain, VAMS Rust, `main` untouched). The older plan was: seed prod VAMS, run the migration on prod with Itamar's key, set the Netlify env (`APP_PASSWORD`, `APP_SESSION_SECRET`, `CMS_SOURCE=vams`, `VAMS_API_KEY`, Spaces keys; remove the two old token variables), merge `v1` into `main`, then check one login, one preset load and one save. Then clean the bucket of uploads strangers may have made.

## Status

The colour work moved on the other laptop between 2026-10-30 and 2026-11-16, and this laptop only caught up on 2026-12-01. On `V2` the colour core already lives in `color/` (Parent Colour Sets with stable ids, Comparers behind a registry, Assignment with a margin, re-matching, an evaluation harness), the three learning stacks and TensorFlow are gone, and corrections are stored in VAMS as Judgements. `v1` was cut from `V2` for Itamar: a server-checked login, one metric, "learn from my corrections" as a Decorator, play mode out. Both are tested and build green on 2026-12-01, both are pushed, neither is deployed, and production VAMS has not been seeded for them. So `V2b` is smaller than the 2026-11-06 design says: most of the core is already framework-free, and the plain-Node probe shows exactly one alias import and two extension-less imports in the way.

## Issues

| Sev | Issue | Where |
|---|---|---|
| housekeeping | `image-colors-v2` is superseded: `V2` contains it entirely, and it is 38 commits behind `origin/V2` and 60 behind `origin/v1`. It still carries TensorFlow, the old matcher and the 2026-11-06 map, so nobody should build on it. This laptop's checkout left it for `v1` on 2026-12-01. Delete it locally and on origin once Hiren agrees (rule 3) | `git branch -a` |
| serious | The public copy drafted for hiren.ninja names Benjamin Gijzel as the client and links coloranalyzer.info; the client is Itamar Gilboa, the `v1` plan names coloranalyzer.art, and Itamar wants the tool exclusive. Check with him before the Image Colors section goes public | `hiren-ninja/docs/revamp-copy.md:43,126-142` |
| closed on `feat/image-colors-core` | The reference list is handed to the core as a parameter (`createReferenceIndex(list)`, `matchColors(…, { referenceColors })`); every module of the package loads in plain Node | `packages/core/src/reference.js` |
| closed on `feat/image-colors-core` | Extraction and the Facade moved into the package with explicit `.js` imports; `services/` holds only `colorUtils.js` and `imageService.js` | `packages/core/src/{extract,analyze,browser}.js` |
| open | `netlify dev` and npm workspaces do not go together here: with `"workspaces"` in the root `package.json`, netlify-cli takes `packages/core` for the site folder, compiles the functions into it, and every function answers 500 (the login included). Found in the browser pass on 2026-12-03. The package is therefore linked as `"image-colors-core": "file:packages/core"`, not as a workspace; do not add `workspaces` back without testing `netlify dev`. Not checked: a real Netlify build of this branch | root `package.json` |
| open | The dev server cannot run from a folder whose path has a dot-folder in it (a git worktree under `.claude/worktrees/`, for example): the file watcher then stops skipping `node_modules` and dies with `EMFILE: too many open files`. Tests and `npm run build` are fine there. For a browser check, export the branch to a plain folder first | Nuxt / Vite watcher |
| open | When learning from corrections decides a near-tie, `parent.margin` comes out negative (the runner-up is nearer than the chosen parent). It is what `v1` did before the package, and the golden test now freezes it; decide whether a decided match should carry a margin at all | `packages/core/src/assign.js` |
| open | The VAMS seeder change `v1` needs (a `judgement` entry type, `source_image_url` optional) exists only as `docs/vams-image-colors-seeder.patch` on `v1`. This laptop's VAMS `main` still lists three Image Colors types and has `source_image_url` required. Prod needs it before `v1` goes live | `VAMS/database/seeders/ImageColorsSeeder.php:32,107` |
| open | The 2026-11-16 merges into `v1` and `V2` dropped the `V2b` and `V1g` lines from both maps; their ClickUp tasks are still open. Restored in this map on `v1`; `V2`'s map still lacks them | `PROJECT.md` on `V2` |
| future | The Pantone-like list (2,310 entries) has no recorded source or licence. Hiren's call on 2026-12-02: it ships with the package anyway, under its own entry point, and stays swappable (any list of `{ pantone, name, hex }` takes its place). Still to settle before anything is published or shown publicly | `packages/core/src/referenceList.js` on `feat/image-colors-core` |
| open | Server rendering buys this app nothing and caused two bugs (stored state reset on load, a hydration mismatch). Candidate `ssr: false`, Hiren's call: it changes the Netlify output | `nuxt.config.ts` |
| closed on `claude/image-colors-ui-1d1b05` | Preset saving: the progress never moved, the save buttons did not wait, messages scrolled out of sight, Save as New left the old preset loaded. Fixed in eight commits on 2026-12-04 (Diary). The same faults are still in `main` | `composables/usePresets.js`, `composables/useNotifications.js` |
| serious | Improve Match changes the first image that holds that hex, not the one clicked; Reanalyze replaces the first image with that file name, drops the image's corrections without a word and shows nothing while it runs. Seen in the browser on 2026-12-04, not fixed yet | `composables/useColorFeedback.js:64-82`, `composables/useImageAnalysis.js:141`, `ActivePreset.vue` (`await emit('reanalyze')`) |
| open | A correction (Judgement) does not record which painting or preset it came from, the colour's share or the Comparer, and cannot be withdrawn; against an unsaved parent list it is stamped `local v0`. Matters for the learning sprint | `components/feedback/FeedbackModal.vue:199-234`, `netlify/functions/judgements` |
| open | Parent colours: saving one with an empty name deletes it; Delete, Reset and Derive replace the working list with no question and no undo; Reset goes to the legacy `css-32` set. Seen in the browser on 2026-12-04, not fixed yet | `components/organisms/ParentColors.vue`, `ParentSetBar.vue`, `components/molecules/ColorEditModal.vue` |
| rule | Do not change the circle chart (`GroupedColorsDoughnut`): Itamar is attached to it (Hiren, 2026-12-04) | `components/molecules/GroupedColorsDoughnut.vue` |
| eased on `claude/image-colors-ui-1d1b05` | VAMS allows 60 requests a minute per key. Replacing a preset's images costs 2N + 2 requests, so a third save of a 13-image preset inside a minute, or any save of 30 images, hit the limit half-way and left old and new images side by side (measured against a made-up VAMS, 2026-12-06). Since `6a5ce67` the gateway reads what VAMS has left and refuses before it writes. Still true: 30 images or more cannot be changed in one go. The lasting cure is on the VAMS side (a higher limit for writes or one call for a whole preset) or a save that only sends what changed | `netlify/functions/shared/vams.js` (`requireRoom`), `VAMS/routes/api.php` |
| housekeeping | Untracked `docs/v2-analysis-kickoff.md` (written 2026-09-10, never committed): a kickoff prompt for the old "v2 analysis" sitting. It names the dead branch `v2-analysis-renewal` and Benjamin as client, and its candidates (versioned parent list, OKLab option) were since done or planned on `V2`. Stale. Delete it or leave it; this session did not touch it | `docs/` |
| housekeeping | Superseded branches still exist: local `tests-and-more-atomic-design-efforts` and `v2-analysis-renewal`, remote `refactored-for-modularity` and `simplify-and-add-machine-learning` (commands in the 2026-10-06 diary), and now `image-colors-v2` local and remote | `git branch -a` |

## Guide

Branches: `main` is what Netlify serves today. `v1` is Itamar's app and the next `main`. `V2` is Hiren's product and research (play mode, OKLab, the judgement Comparer, the full Evaluation). `image-colors-v2` is the old base. Rule for both work branches: every commit works on its own and says what it does in one sentence.

The pipeline on `v1` today. `useImageAnalysis` calls the Facade `services/imageAnalyzer.analyzeImage(blob, parentColors, settings, { judgements })`. `services/colorAnalysis.getImageColors` decodes the image on a canvas, samples pixels and runs k-means in CIELAB (`services/imageAnalyzerSupport.js`), then counts every pixel against the LAB centroids. `color/match.matchColors` names each colour from the reference list (`color/reference.js`, naming only, never grouping) and assigns it to a parent with a Comparer: CIEDE2000 from the registry in `color/comparers/index.js`, wrapped in the `withCorrections` Decorator when "Learn from my corrections" is on. `color/assign.assignColor` keeps the distance, the margin to the runner-up, the top three alternatives and the reasons a match goes to the review list.

Where the lists come from today. Parent colours are Parent Colour Sets (`color/parentSet.js`, stable ids per parent): two built in (`css-32`, `human-32` in `color/parentSets/`), saved versions in VAMS `parent-colors` entries through `netlify/functions/parent-sets` and `useParentSets`, the working list in `useParentColors`. The Pantone-like list is a static import of `assets/processed_colors.json`. Judgements (a person's "this colour belongs to that parent") are VAMS `judgement` entries through `netlify/functions/judgements` and `useJudgements`, queued in the browser until VAMS confirms. All CMS traffic goes through the gateway `netlify/functions/shared/vams.js`.

Vocabulary: keep the code's words (`CONTEXT.md` on `v1`): Preset, Processed Image, Analysis Settings, Parent Color, Pantone Match, plus the v2 words Parent Colour Set, Comparer, Assignment, Judgement, Evaluation. New with `V2b`: Override.

```mermaid
flowchart TD
    UI["useImageAnalysis"] --> FAC["services/imageAnalyzer: analyzeImage"]
    FAC --> EXT["services/colorAnalysis: canvas decode, k-means in LAB"]
    FAC --> MATCH["color/match: matchColors"]
    SETS["Parent Colour Set: built in, or VAMS parent-colors"] --> MATCH
    MATCH --> CMP["Comparer registry: CIEDE2000"]
    JUD["Judgements: VAMS judgement"] -.->|"learning on"| DEC["withCorrections: settles near ties"]
    CMP --> DEC
    MATCH --> ASG["assign: distance, margin, reasons"]
    MATCH --> REF["color/reference: nearest Pantone name"]
    PJ["assets/processed_colors.json via @/assets"] --> REF
```

What `V2b` changes: the colour core becomes one package that is handed every list instead of importing any.

```mermaid
flowchart LR
    VAMS["VAMS: parent-colors with overrides, judgement"] --> APP["app: v1 now, V2 later"]
    APP -->|"pixels, Parent Colour Set, reference list, judgements, overrides"| CORE["image-colors-core in packages/core"]
    CORE -->|"Processed Image result, same shape as today"| APP
```

### The package as built (2026-12-03, branch `feat/image-colors-core`)

One package, `image-colors-core` 1.0.0, in `packages/core`. It is plain JavaScript, `private`, and published nowhere. Its README has the API; in short:

| Import | What it gives | Needs a browser |
|---|---|---|
| `image-colors-core` | everything pure: `analyzePixels` (extract and match in one call), the extractor, the matcher, the game logic | no |
| `image-colors-core/extract` | `extractColors(pixels, options)`: pixels in, dominant colours with their share out | no |
| `image-colors-core/match` | Parent Colour Sets, the Comparer registry (`createComparer`, `registerComparer`), `matchColors`, `rematchImage`, names, the evaluation harness | no |
| `image-colors-core/play` | the colour matching game's logic, carried over from `V2` | no |
| `image-colors-core/browser` | `blobToPixels(file)` and `analyzeBlob(file, lists, settings)`: the only code that touches a canvas | yes |
| `image-colors-core/reference-list` | the default Pantone-like list, slimmed to `{ pantone, name, hex }` | no |

The app on this branch imports the package by name only. `composables/useImageAnalysis.js` calls `analyzeBlob(file, { parentSet, referenceColors, judgements }, settings)`; `color/` and the three pipeline files in `services/` are gone. The result shape below is unchanged and frozen by `packages/core/test/golden.test.js`. Until this branch is merged, the two paragraphs above ("The pipeline on `v1` today", "Where the lists come from today") still describe `v1`.

How a branch picks up a new version of the package. Package work happens in commits that touch only `packages/core/` and raise `version` in its `package.json`. A release gets a git tag `core-vX.Y.Z` (local until Hiren pushes it). The other branch takes it with `git checkout core-vX.Y.Z -- packages/core`, then `npm install` and `npx vitest run`, as one commit. `v1` gets 1.0.0 by merging `feat/image-colors-core` (a fast-forward, Hiren's call). A project outside this repository (the demos planned for hiren.ninja) takes the file `npm pack` makes in `packages/core` and depends on it with `"image-colors-core": "file:vendor/image-colors-core-1.0.0.tgz"`.

What `V2` still has to do to adopt it:

1. Catch up on `v1` first: `V2` lacks `v1`'s 18 commits (the login, the upload rules, the clean-up). Merge `v1` (or `feat/image-colors-core`, which contains it) into `V2`; expect conflicts in `color/`, `services/imageAnalyzer.js`, `services/colorUtils.js` and `services/imageService.js`.
2. Delete `V2`'s `color/` and the three pipeline files in `services/`, and point its imports at `image-colors-core` (the same change this branch made, plus `PlayMode.vue` and `tests/color/play.test.js`, which now import `image-colors-core/play`).
3. Register `V2`'s own Comparers at app start, in one file: `registerComparer(META, createOklabComparer)` for OKLab (it needs `hexToOklab` and `oklabDistance`, which stay in `V2` or move into the package's `space.js` in a 1.1.0). Its `deltaE2000+judgements` Comparer is the same algorithm as the package's corrections Decorator: either drop it and use `comparerOptions.judgements` (results are then stamped `deltaE2000+corrections`), or register it with `usesJudgements: true` to keep the old id.
4. `V2` always passed judgements to the Comparer; the package's Facade passes them only when `settings.learnFromCorrections` is on. Decide which `V2` wants and set the setting accordingly.
5. `V2`'s Evaluation panel read `rows` with `heldOut`; the package's report has those fields plus `learns`, and one plain and one learning row per metric. Check the panel against it.
6. `referenceHexes()` (colours to play with when no image is loaded) is now `createReferenceIndex(list).hexes()`.
7. Run `V2`'s 128 tests and a browser pass (in a folder without a dot-folder in its path, see Issues).

### Where the 2026-11-06 design and the code have drifted

`docs/core-separation-and-audit.md` Part A was written on `image-colors-v2` and is still right about the shape (a workspace, lists injected, a browser adapter, a golden test). Its details are out of date against `v1` and `V2`:

1. Base branch. The doc builds in `packages/core` on `image-colors-v2` and treats `main` as v1. Now `v1` is a branch of its own and the base for the package; `image-colors-v2` is superseded.
2. The four service files. `services/colorMatcher.js` no longer exists; matching moved into `color/` (`match.js`, `assign.js`, `comparers/`, `reference.js`, `confidence.js`, `rematch.js`, `parentSet.js`, `names.js`, `evaluate.js`, about 1,800 lines with the built-in sets). `colorAnalysis.js`, `imageAnalyzer.js` and `imageAnalyzerSupport.js` are still in `services/`.
3. The tfjs hook. Gone. `useColorMatcherService`, the learning stacks and both TensorFlow packages were removed on 2026-10-30 (`38e3786`, `8e4f672`). The build is 3.5 MB instead of 11.6 MB.
4. The coupling that is left. `color/reference.js` imports `@/assets/processed_colors.json` (the Pantone list is still baked in, only from a new place), and two `services/` files import without extensions. Everything else in `color/` and `imageAnalyzerSupport.js` loads and runs in plain Node 24.
5. Parent colours. The doc says they come from `data/colors.js` or localStorage and should become a parameter. They already are one: `matchColors` takes a Parent Colour Set or the legacy list, and sets are versioned in VAMS `parent-colors`. The doc's "`parent-colors` is empty" is true only of prod.
6. The result contract. It grew. The doc freezes `parent: { name, hex, distance, confidence }` and `confidenceThreshold`; `v1` writes the shape below, and the golden test must freeze this one.
7. Learning. The doc's Part B1 is still the history, but the conclusion has landed: corrections are Judgements in VAMS and the `withCorrections` Decorator (`v1`) or `deltaE2000+judgements` Comparer (`V2`) uses them for near ties, with nothing trained.
8. `v1` and `V2` differ inside `color/`: `V2` has `comparers/oklab.js`, `comparers/withJudgements.js` and `play.js`; `v1` has `comparers/withCorrections.js` instead, and `evaluate.js`, `match.js`, `names.js`, `reference.js`, `space.js` differ. The package starts from `v1`; `V2` plugs its extras in later through a `registerComparer`.
9. Publishing. The doc recommends public npm. Itamar's exclusivity wish came after it (2026-11-15); see the decision in `V2b`.

The result `v1` produces today (`services/imageAnalyzer.js`, `color/assign.js`, `color/match.js`):

```
ProcessedImageResult = {
  colors: [{ color (hex), percentage,
             pantone: { name, code, hex, distance, confidence },
             parent:  { id, name, hex, distance, confidence, margin,
                        alternatives: [{ parentId, name, hex, distance }]  (top 3),
                        problematic, reasons: ['distance' | 'margin'],
                        decidedBy? ('judgements'), corrected? (set by a person) },
             legacyParent? (stored images matched before parent ids) }],
  analysisSettings: { colorSpace: 'lab', distanceMethod: 'deltaE', sampleSize, k, maxImageSize,
                      maxIterations, maxParentDistance, minParentMargin, comparerId,
                      learnFromCorrections, reproducibleRuns, seed },
  metadata: { problematicMatches, averageConfidence, parentSet: { id, version },
              comparer: { id, version }, timestamp }
}
```

The UI reads `parent.distance` (18 places), `parent.hex` (15), `parent.name` (11), `metadata.problematicMatches` (8), `parent.margin` (6), `pantone.code` (5), `parent.alternatives` (4). Old saved images still carry `analysisSettings.confidenceThreshold`; `AnalysisSettingsCard` shows it only when present.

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

### Stages (set by Hiren on 2026-12-06)

His words: "my tunnel vision should be v1 on its own domain, with his data imported, talking to vams rust with the color-utils or whatever we call it is a package. v1.5 is working match correcting handling and further progress in the color-utils package which can be used to analyze colors in an image and if parent colors array is given then it places the colors in the correct boxes. v2 is working learning and match improvement and a way for me to use this package in" (the sentence stops there). Earlier, on 3 December: "keep the live thing live".

The stage names v1, v1.5 and v2 are not the branch names: the branch `V2` is his research codebase and feeds stage v2.

- [ ] **v1**: Itamar's app on its own address (for now the one Netlify gives the new site; a custom domain later), his presets and images brought over and every image analysed again with one fixed, repeatable recipe (no old results, Hiren 2026-12-07), backend VAMS Rust (`Hersh3yy/VAMS-rust`), colour code from `image-colors-core`. `main` stays the live site. Done means: he logs in on the new address, sees his presets, analyses a painting and saves. Steps and what VAMS Rust still lacks: `docs/v1-plan.md`, "Go-live checklist"
- [ ] **v1.5**: correcting a match works end to end (lands on the image that was clicked, is saved, survives a reload; Reanalyze does not drop corrections without a word), and the package keeps growing as the one place that analyses an image's colours and, given parent colours, sorts them. The faults are in Issues. Not built before his go
- [ ] **v2**: learning from the stored corrections, match improvement shown with numbers, and a way to use the package in his other projects (which ones: his sentence stopped; to be confirmed)
- Rule for anything built on Laravel Rust: check its latest version first, it is still in beta
- Not placed in a stage by him: the rest of the 2026-12-04 review (parent-colour editing made safe, the set picker and suggestions, the controls panel split, the shared window component). The empty-name fault in Issues is a bug; the rest is polish

### December sprint

- [ ] V2b: extract the colour core as its own package, `image-colors-core`. It takes a painting's pixels (or colours already extracted), a Parent Colour Set, the Pantone-like list, and optional Judgements and Overrides, and gives back the matches in the result shape above. Build it from the steps below; background in `docs/core-separation-and-audit.md` Part A, read together with the drift list in Guide <!-- id:v2b cu:123kjkdpv08 -->

  Each step is one commit that works on its own. Code changes start only after Hiren's green light.

  Progress, 2026-12-03, on `feat/image-colors-core` (not pushed, not merged): steps 1 to 6, 8 and 10 are done; steps 7 and 9 (overrides) wait for Hiren's yes on the format below. Where the build left the written steps, and why:
  - Step 2: no npm workspace. The package is linked with `"image-colors-core": "file:packages/core"`, because `netlify dev` breaks on a workspace (Issues). The checks of step 2 hold either way.
  - Steps 3 to 5 each switched the app's imports for the part they moved, instead of leaving all of it to step 8: otherwise the commits in between would not have run. Step 8 was then only the checks.
  - Hiren's decisions of 2026-12-02 were added: the reference list ships in the package under its own entry point (so step 10's "no `processed_colors.json`" became "the list is in `src/referenceList.js`, and nothing loads it unless it asks"), and the game logic from `V2` is in the package as `image-colors-core/play`.
  - Step 6: the golden test has two Judgements and no Overrides yet; add the two Overrides with step 7 and regenerate (`UPDATE_GOLDEN=1 npm test --prefix packages/core`).
  - Step 8's browser pass (2026-12-03, local VAMS): the presets and the saved parent sets load, a new image is analysed through the UI, and a re-match against `human-32` moves its colours. Not done: a correction with learning switched on, because it stores a Judgement in VAMS; that path is covered by the package's tests only.

  1. Base. Cut `feat/image-colors-core` from `origin/v1`. Not from `image-colors-v2` (stale, still has TensorFlow) and not from `main`. Run `npm ci`, `npx vitest run` and `npm run build` before changing anything. Check: 28 files and 134 tests green, build green, as on 2026-12-01.
  2. Workspace. Root `package.json` gets `"workspaces": ["packages/*"]`. `packages/core/package.json`: name `image-colors-core`, `"private": true` until the publish decision, `"type": "module"`, `exports` `"."` to `./src/index.js` and `"./browser"` to `./src/browser.js`, dependencies `chroma-js` and `ml-kmeans` only. Check: after `npm install`, `node -e "import('image-colors-core').then(m => console.log(Object.keys(m).length))"` from the repo root prints a number.
  3. Move `color/`. `git mv color packages/core/src` so history follows. Two changes only. `reference.js` stops importing `@/assets/processed_colors.json`: a new `createReferenceIndex(list)` prepares the list once, `findClosestReferenceColor(hex, index)` takes it, and `matchColors` gets `options.referenceColors`; without a list, `pantone` is the empty field the code already returns when nothing matches. And the registry exports `registerComparer(meta, create)`, so `V2` can add OKLab and its judgement Comparer later without a fork. Check: `grep -rn "@/" packages/core` finds nothing; a test registers a dummy Comparer; the plain-Node probe loads every module.
  4. Move the extraction maths. From `services/imageAnalyzerSupport.js` to `packages/core/src/extract.js`, with `.js` on every import: `samplePixels`, `rgbToLab`, `performKMeans`, `closestCentroidIndexLab`, `calculateColorPercentages`, `calculateAspectRatioFit`, `DEFAULT_MAX_IMAGE_SIZE`. Leave behind what nothing calls (`loadImageData`, `euclideanDistance`, `CHUNK_SIZE`, `COLOR_SPACES`, `SAMPLE_SIZE`; grep each first). The `setTimeout` chunking becomes an option, off by default in Node; logging goes through an optional `logger`, silent by default. Check: the probe's synthetic painting (60 % `#141E5A`, 30 % `#C89628`, 10 % `#F5F5F0`, seed 20260906) comes back as exactly those three colours and shares.
  5. Facade on pixels. `src/analyze.js` holds `settingsToAnalysisOptions` (moved unchanged from `services/imageAnalyzer.js`) and `analyzePixels(pixels, { parentSet, referenceColors, judgements, overrides }, settings)`, which returns the result shape above. `src/browser.js` holds `blobToPixels(blob, { maxImageSize })` (today's `colorAnalysis.loadImageDataWithAlpha`) and `analyzeBlob(blob, lists, settings)`. Check: the cases in `tests/services/imageAnalyzer.test.js` pass against the new facade, and `grep -rn "document\|createImageBitmap" packages/core/src` finds `browser.js` only.
  6. Golden test. `packages/core/test/golden.test.js`: a fixed pixel fixture, the seed, `human-32`, a five-entry reference list, two Judgements and two Overrides, and the exact expected result as JSON. Check: green; renaming or dropping any field of the result turns it red.
  7. Overrides in the package (format below). `src/overrides.js`: `validateOverrides(parentSet, overrides)` returns `{ valid, skipped }`, and `assignColor` applies the winning override after the Comparer has ranked. Check: unit tests for an exact hex, an HSL range, a hue range across 0, a grey against a rule with `h`, the precedence order, an override for a parent that is not in the set (skipped and reported, never thrown), and the `decidedBy: "override"` marker.
  8. Switch the app. `composables/useImageAnalysis.js` imports `analyzeBlob` from `image-colors-core/browser` and passes the Pantone list it loads from `assets/processed_colors.json`. The 21 `@/color/...` imports in 15 files (`grep -rn "@/color"`) and the two scripts in `scripts/` import `image-colors-core`. `color/` and `services/{colorAnalysis,imageAnalyzer,imageAnalyzerSupport}.js` are deleted. Check: vitest green with the same number of tests (some moved), `npm run build` green, `npm run eval` runs, and a browser pass on local VAMS: log in, load a preset, analyse one new image, re-match, one correction with "Learn from my corrections" on.
  9. Overrides from VAMS. The `parent-colors` entry type gets a `json` field `overrides` (one line in VAMS `ImageColorsSeeder`, shipped together with the pending `judgement` patch so prod is seeded once), and `vams.js` passes `overrides` through `entryToParentSet` and `createParentSetInVams`. No editing UI in December: the first rules are written as JSON. Check: the gateway test against the fake VAMS round-trips a set with two overrides, and an analysis with that set shows `decidedBy: "override"` on the matching colour.
  10. Package check. `npm pack --dry-run` in `packages/core`. Check: the list holds `src/`, `package.json` and a README, and no `processed_colors.json`. Nothing is published in December.

  Overrides as data, the proposed format. One JSON object per rule, kept as a list:

  ```json
  [
    { "id": "ochre-band", "parentId": "ochre",
      "match": { "hsl": { "h": [35, 50], "s": [40, 100], "l": [25, 60] } },
      "note": "these read as ochre to Itamar, not gold or tan", "createdAt": "2026-12-05T10:00:00Z" },
    { "id": "c89628-tan", "parentId": "tan", "match": { "hex": "#C89628" } }
  ]
  ```

  `parentId` is the stable id in the Parent Colour Set, never a name or a list position, the same rule Judgements follow. `match` holds exactly one of `hex` or `hsl`. A `hex` matches exactly, after normalising to upper-case six digits. An `hsl` rule uses CSS HSL: hue in degrees from 0 to 360, saturation and lightness in percent from 0 to 100, each written `[min, max]` and inclusive. Leave an axis out to accept all of it. A hue range whose min is larger than its max wraps through red, so `[340, 15]` covers the reds on both sides of 0. A grey has no hue (chroma returns `NaN`), so it never matches a rule that sets `h`; write rules for greys with `s` and `l` only. The package computes HSL from the hex with chroma and scales its 0 to 1 values to percent.

  Which one wins, from strongest to weakest: a correction a person made on that colour of that image (`parent.corrected`, already kept by `rematchImage`); an exact `hex` override; the narrowest `hsl` override, measured as hue span times saturation span times lightness span; on equal width, the rule later in the list; then the Judgements Decorator for near ties; then the plain metric. So the probe's ochre `#C89628`, which CIEDE2000 gives to Gold at 10.0 with Tan at 10.2, goes to Tan under the second rule above, and every other colour between hue 35 and 50 goes to Ochre under the first, if the set has an Ochre.

  How the result shows it: `parent.decidedBy: "override"` and `parent.overrideId: "ochre-band"`, next to the `decidedBy: "judgements"` that `v1` already writes. `distance` and `confidence` stay the real ΔE to the chosen parent, so a rule that fights the maths stays visible. `alternatives` keep the metric's own top three. The `margin` reason is dropped because a person decided, but the `distance` reason stays, so a rule that lands far from its anchor still shows up on the review list.

  Where overrides live in VAMS: inside the `parent-colors` entry of the set they belong to, as a `json` field `overrides` next to `version`, `colors` and `notes`. A rule only means something against that set's parent ids, the set is already versioned, and every `processed-image` is already stamped with the set it was matched against (its `parent_colors` relation). That way any result can be traced back to the exact rules that decided it. The cost is that changing a rule saves a new set version, which is what you want for research. I weighed a separate `parent-color-override` entry type, one entry per rule like `judgement`: single edits are easier, but a result could then no longer be tied to the rules in force without a second version scheme. On prod, `parent-colors` holds no entries yet as far as any map records (VAMS map 2026-10-14; the migration that writes `human-32` has only run on a local VAMS). Not checked live.

  Decision, recorded 2026-12-01: no learner in the package. Part B1 of `docs/core-separation-and-audit.md` counts six learning attempts between March and June 2025 (a knowledge-base library, a serverless pattern store, a batch processor, a TensorFlow matcher, play mode, the in-app correction), and only the last one ever kept a correction; the others never closed the loop, and the TensorFlow model was never even reachable. What works since then is data, not training: Judgements in VAMS and a Decorator that uses them only for near ties. Overrides add the painter's stated rules on top. A trained model stays research (`V7`). Hiren did not object to this in the planning chat of 2026-11-30.

  Decisions for Hiren before the build session starts:
  - Publish to public npm, to a private registry, or not at all. My recommendation is not at all in December: both consumers live in this repo, a workspace serves them, and Itamar wants the tool exclusive with nothing signed, so publishing the engine is a business question first. If a consumer outside this repo turns up, GitHub Packages (private) before public npm. This reverses the 2026-11-06 doc, which recommended public npm before the exclusivity wish was known.
  - The overrides format and its home in `parent-colors`, as proposed above.
  - `V4` before or after `V2b`: the question has gone away. `V4` (removing the dead learning code and TensorFlow) landed on `V2` on 2026-10-30 and is in `v1`. It only matters if someone builds from `image-colors-v2` or `main`, which still carry the tfjs hook in the matcher. Building from `v1`, as step 1 says, is the recommendation; the last few dead exports go in step 4.
  - The base branch: `v1` (recommended, Itamar's app is the first consumer and the next to go live) or `V2`.

### Parked until January

Everything here is unchanged and waits until the sprint is over.

- [ ] V1: clean up + implement atomic design across `components/` (atoms/molecules/organisms honest, dead code out) <!-- id:v1 cu:123kjkdm9kp -->
- [ ] V1b: real page layer — `layouts/default.vue` (header/status/toolbar/controls shell) + `pages/index.vue`; `app.vue` becomes `<NuxtLayout><NuxtPage/>` instead of a 396-line god component <!-- cu:123kjkdm9kr -->
- [ ] V1c: `atoms/BaseModal` — 6 modals each hand-roll `fixed inset-0 … z-50` (one is `z-60`), mixed `isVisible`/`v-if`, no shared Escape/backdrop close; migrate `ColorEditModal`, `ScreenshotModal`, then the ML ones when V4 clears them <!-- cu:123kjkdm9kt -->
- [ ] V1d: dedupe colour display — `ColorFamilyCompact` (155) vs `ColorFamilyBreakdown` (183) both take `colors: Array`; `ColorPercentages` / `ColorPercentageTooltip` / `ColorListItem` / `ColorCard` / `MobileColorGrid` overlap on one colour object; keep `atoms/ColorSwatch` as the atom they all compose <!-- cu:123kjkdm9ku -->
- [ ] V1e: split `organisms/ImageControls` (675) into upload / settings-sliders / parent-colours pieces (needs `atoms/BaseSlider`, `atoms/BaseCard`) <!-- cu:123kjkdm9kv -->
- [ ] V1f/B2 (step 1 done 2026-10-01): `parentColors` + `analysisSettings` are shared `useState` — the duplicate-instance bug is gone; `#app` aliased to `tests/mocks/nuxt-app.js` for Vitest. Step 2: same for presets/images, then `useNotifications` replaces the `headerRef.showNotification` bus; then the prop/emit plumbing can go. B2 comes **before** V1b — the layout can only own header/toolbar once state is shared <!-- cu:123kjkdm9kw -->
- [ ] V1g: quick fixes from the 2026-11-06 audit (one sitting): undeclared `toast` in ActivePreset → notifications; `BaseButton` slot + `refresh` icon + `palette.svg` + `/api/placeholder`; `node-fetch` require; FeedbackModal confidence→distance bucket; delete the 0-ref files (3 MB `rainbow-to-pixels.png`, unused svgs, `server/`, stale READMEs) + three unused deps; `README.md` typo. List: `docs/core-separation-and-audit.md` B6 <!-- id:v1g cu:123kjkdpv09 -->

  Most of V1g landed on `v1` on 2026-11-15 and 2026-11-16 (the `toast`, the button labels, the Reanalyze icon, `palette.svg`; `node-fetch` went with the learning code). Check what is left against `v1` before January.
- [ ] B2: a store (Pinia/useState) + one `useNotifications()`; kill the `headerRef.showNotification` bus and duplicate composable instances <!-- id:b2 cu:123kjkdhp5v -->
- [ ] Rename the HSL "color family" grouping → Hue Group <!-- id:b3 cu:123kjkdhp5w -->

  On `v1` the HSL family rules are gone (one grouping, by parent colour); `V2` still has `ColorFamilyBreakdown`.
- [ ] V2: package-currency pass — `npm outdated`, patch/minor now, Nuxt 4 / Tailwind 4 / Vitest 5 behind the build+test check; one chart library, imported not CDN (today: Highcharts via CDN `<script>` in app.vue — note Highcharts is paid for commercial use). Candidates for Vue: vue-echarts, vue-chartjs, Unovis. TanStack Charts 1.0 (2026-10) is Grammar-of-Graphics, SVG-default, but ships React + vanilla-DOM entries only, no Vue adapter yet — watch, don't adopt; confirm it still runs <!-- id:b4 cu:123kjkdhp5x -->
- [ ] V3: audit `netlify/functions/*` — what each does, which are dead; pick the design patterns to apply (refactoring.guru; `docs/design-patterns.md`) <!-- id:v3 cu:123kjkdm9kx -->
- [ ] V5: correct the colour analysis using research (colour analysis only — not the model): decode, clustering space, CIEDE2000 matching, percentages <!-- id:v5 cu:123kjkdm9kz -->
- [ ] V6: persist "matching to other colours" — parent-colour + Pantone matches saved with each processed image in the preset (VAMS `processed-image.colors` already carries `parent`/`pantone`; make sure the app round-trips it) <!-- id:v6 cu:123kjkdm9m0 -->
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

The `v1` go-live itself (seed prod VAMS, run the migration on prod, Netlify env, merge `v1` into `main`, smoke test, clean the bucket) is in `docs/v1-plan.md` on `v1` and is not in the December sprint either; it touches Itamar's live app and the VAMS move in track D, so it waits for Hiren's call.

### Done

- [x] V1a (mechanical, done 2026-10-01): typo `OverallAnalaysis`→`OverallAnalysis`; stray root `AlternativeMatches`→`molecules/`; oversized molecules promoted to organisms: `ColorDetailsTable` (390), `ColorFamilyBreakdown` (183), `ParentColors` (198) — tags + test paths updated, 32 tests green <!-- cu:123kjkdm9kq -->
- [x] B1: one `color/` module — merge the two colorUtils; one `calculateConfidence` = score, rename the distance one <!-- id:b1 cu:123kjkdhp5u -->
- [x] V4 (done 2026-10-30): what was being attempted is written down and judged in `docs/v2-core-audit-and-plan.md` §2–3 — three learning stacks, 0 feedback ever stored; the parent list drifted to 51 names on disk; the CSS anchors sit ≥10 ΔE from what people mean by 13 of 32 names; 41 % of real swatches are near-ties <!-- id:v4 cu:123kjkdm9ky -->
- [x] V6b (done 2026-10-30 as Core v2 Phase 2): parent colours are versioned Parent Colour Sets — `parent-colors` entries via `netlify/functions/parent-sets`, the working list carries its source, every new result is stamped with the set id, images can be re-matched against any version from their stored hexes. Left: run the migration that stamps the 173 existing images <!-- id:v6b cu:123kjkdm9m2 -->

B1 is ticked on 2026-12-01: on both `v1` and `V2` there is one confidence curve, `color/confidence.js`, and `services/colorUtils.js` only re-exports it.

## Roadmap — far future

- [x] C: Strapi→VAMS: VAMS api-key write API built + tested; 22 presets/173 images migrated; v2 reads+writes VAMS via `CMS_SOURCE=vams` (`netlify/functions/shared/vams.js`). Left: deploy VAMS branch to prod, flip env, retire Strapi <!-- id:c1 cu:123kjkdhp5y -->
- [ ] Colour-managed decode (ICC) + linear-light/OKLab clustering option <!-- id:d1 cu:123kjkdhp5z -->
- [ ] Parent-colour list workshop with Itamar (versioned) <!-- id:d2 cu:123kjkdhp60 -->
- [ ] Museum workflow redesign: collections, batch upload with wall labels, review queue, exports <!-- id:e1 cu:123kjkdhp61 -->
- [ ] Knowledge Base decision: keep-or-prune the ML stack, then Feedback that persists + evaluation harness <!-- id:f1 cu:123kjkdhp62 -->
- [ ] Mood study (research, not a shipped feature) <!-- id:f2 cu:123kjkdhp63 -->

---

## Diary

### 2026-12-08 — the local v1 runs on Itamar's re-analysed data
- The VAMS-rust thread imported the import file into a local account on VAMS Rust (port 8615) through its write API. Checked here: 22 presets, 173 images, 2,247 colours, every colour equal to the file.
- Browser pass on that account with the app (made-up app password, no Spaces keys): fresh browser on Human 32 v1, presets open with their charts, and on a copy Save as New, Reanalyze (identical colours: the same painting gives the same chart, also through the app), remove an image, the ask before switching presets, Save Changes, Delete Preset. The account was left with exactly the import.
- Seen: Reanalyze with an identical result still shows "Unsaved changes" (new time stamp). v1.5.
- For the demo: the local app and the before/after page are copied to a folder outside git on this laptop (client data and a local key; not in the repository).

### 2026-12-07 (evening) — Itamar's paintings analysed again for the local v1
- Hiren (relayed by the starter session): "by tomorrow i want locally runnning v1 and vams-rust with the client's presets loaded and reanalyzed / main goal, to show the imprvement in color matching, improved UX".
- Built: a new browser starts on Human 32 v1 and analyses with a fixed seed (`5cb0547`; nine tests now expect human-32 instead of css-32).
- Re-analysed: 157 paintings from the backed-up files, in the browser with the package, twice, byte-identical; 16 images without any file were grouped and named again from their stored colours. 22 presets, 173 images, 2,247 colours. The import file and a before/after page are client data and stay on this laptop (session scratchpad and the shared notes folder).
- Measured: area far (over 15 ΔE₀₀) from its parent 17.4% → 11.3%; dark blue-greys now go to Dark Gray (10.5% → 18.1% of all area), which the eye does not agree with. Recorded in `docs/v1-plan.md`.
- `docs/v1-demo-script.md`: six clicks that show the preset-saving fixes.
- Waiting on the VAMS-rust thread: Itamar's account on the local VAMS Rust and a key; then this thread loads the file through the app's gateway, checks 22 / 173 / colours, and does the browser pass on his data.

### 2026-12-07 — v1 starts from new data: every painting analysed again
- Hiren, on the parent-colour migration: "v1 is new data, and we should have a fixed formula / caluclations right? so lets just renalyze everything for him there", and "no legwacy on v1". So the new site takes his preset names, image files and their order, analyses every image again with one fixed recipe, and stores only that. `scripts/migrate-parent-sets.mjs` is not used for v1.
- Counted first, on this laptop from the backup of 3 December (nothing written): the regrouping alone moves 1,276 of 2,261 colours to another parent, changes all 22 presets and 172 of 173 images, and moves 46% of the area of the typical image to another slice. A full re-analysis changes more. The old site keeps the old charts.
- Checked for the plan: `analyzePixels` in the package runs in Node and with a seed gives the same result each run (`REPRODUCIBLE_SEED` 20260906); stored image files are originals or at most 3 MB, well above the 800 px the analysis reads. In the app, repeatable runs are off by default today.
- Written into the go-live checklist (`docs/v1-plan.md`, decision 2, step 2a): the recipe (this thread's reading: the app's defaults, Human 32 v1, learning off, repeatable on), repeatable runs as the default for new analyses too, the re-analysis run through the browser code into one import file for the VAMS-rust thread. Not built: waits for Hiren's go on the recipe.
- Later the same day: VAMS Rust gained the write routes and the four Image Colors entry types (its thread, local only, on Hiren's go). This thread ran the app against it with made-up data on its demo account: the gateway's calls directly (11 checks), then the browser (log in, list, open, Save as New, Save Changes after removing an image, Delete Preset), with a made-up password and without the Spaces keys. Everything worked as on PHP VAMS, including the request-limit headers. Not tried: an upload, Itamar's data. Found on the way: a browser that never used the app starts on the parent set "CSS web colours (legacy) v0"; the new site should start on Human 32 v1.
- Still open with Hiren: the day Itamar switches, what becomes of the old site.

### 2026-12-06 — the target moved: v1 on its own domain, on VAMS Rust
- Hiren first chose "put v1 live" over patching `main` (4 Dec), then set the stages above (6 Dec). So the go-live checklist of 4 December, which moved `main` forward and assumed PHP VAMS, was reworked the same week and never carried out. `main` and `v1` on `origin` are as they were.
- Measured for the import: the live presets, read by the coordinator session on 3 and 6 December, are the same entry for entry as the snapshot file VAMS imports from (22 presets, 173 images, 2,261 colours, newest change 2026-09-03). The backup is client data and stays out of git.
- Checked for the build: a clean copy installs with `npm ci` and builds with `netlify build --offline`, all five functions bundle. A preset shaped like his stored ones works in the new app (local PHP VAMS, throwaway preset).
- Read, not run: VAMS Rust at `733c0be` has the key check and `GET /api/entries/by-type/{slug}` and nothing else the app calls. Writes, the four entry types, his data and an address are its open items.
- The branch was pushed to `origin` on 4 December on Hiren's relayed word ("and per chat, push if we must"); no pull request.
- Added the same day, after a report from the VAMS-rust thread: a save could hit VAMS's limit of 60 requests a minute half-way and corrupt the preset. Measured, then fixed in the gateway (`6a5ce67`, 7 tests): it counts the cost first and refuses with a plain message. Seen working on the local PHP VAMS. 202 tests green.
- The address: Hiren, 6 Dec, "for now we dont need porkbun, it will be netlify". So the new site starts on the address Netlify gives it; a custom domain is for later.
- Waiting on Hiren: whether the parent-colour migration is left out (my advice: yes), the day Itamar switches, and what becomes of the old site.

### 2026-12-04 — preset saving repaired (branch `claude/image-colors-ui-1d1b05`, cut from `feat/image-colors-core`; on `origin` as a branch since 2026-12-04, no pull request, not merged)
- Asked for by Hiren: look at preset saving, the controls, parent-colour editing, the UI, and later Reanalyze and Improve Match. First a review with the app running on the local VAMS, then a proposal in six blocks (A preset saving, F corrections and Reanalyze, B1 and B2 parent colours, C controls, D polish, E docs). His answer so far: fixes go to both lines, `v1` runs on VAMS, and the circle chart is not to be touched.
- Built: block A, eight commits `021cb69` to `8e2c920`. Presets, the loaded preset and the progress of a save are one shared state (`useState`), like parent colours and settings already were. One message list (`useNotifications`, `MoleculesNotificationList`) replaces the header banner, the toast in the controls panel and the toast per image, and stays on screen under the header. `saveAsPreset`, `savePreset` and `deletePreset` resolve when the work is done, and the preset view and the controls panel call them directly (the `save` / `saveAsNew` / `delete` / `saveAsPreset` emits and their wrappers in `app.vue` are gone). A new preset becomes the loaded one. A loaded preset is a copy of the saved one and shows "Unsaved changes" when the screen differs; the app asks before another preset is loaded or the tab is closed over them. The presets function is VAMS only (501 without `CMS_SOURCE=vams`); the Strapi branch is deleted.
- Changed on purpose: a new preset is no longer written when one of its images cannot be uploaded (before, it was written without that image). The one-second pause after every five images of a save is gone.
- Checks: `npx vitest run` 38 files, 195 tests (32 new: `usePresets`, `useNotifications`, `NotificationList`, `ActivePreset`, `ImageControls`, the presets function); `npm run build` green, 3.33 MB. Browser pass on the local VAMS with a copy of `testnew`: Save as New keeps its window open with "Saving…" and loads the copy; Save Changes shows "Saving…" and is blocked meanwhile; the message sits 80 px from the top while the page is scrolled 2,500 px down, for its full four seconds; removing an image shows "Unsaved changes", loading another preset asks, loading the same one again gives the saved five images back; Delete shows "Deleting…" and closes when the preset is gone. Afterwards 22 presets and 173 images again, 0 judgements.
- Not checked: a save that uploads a new image (the local `.env` holds the real Spaces keys, so it would write to the `bengijzel` bucket; that path has unit tests only), the tab-close warning, a real Netlify build.
- Not built yet: blocks F, B1, B2, C, D, E, and anything on `main`. `main` has no tests and its presets function talks to the production Strapi, so save fixes there cannot be tried out locally without writing to live data.
- Still open from the review, with file and line: the Issues table above.

### 2026-12-03 — the colour core is a package (`feat/image-colors-core`, in a worktree; `v1` untouched)
- Built `V2b` steps 1 to 6, 8 and 10 on `feat/image-colors-core`, cut from `origin/v1` (`5b73a94`). `image-colors-core` 1.0.0 lives in `packages/core`: `color/` moved in with its history, the extraction maths and the Facade followed, and the app now imports the package by name only. One call extracts and matches (`analyzePixels` on pixels, `analyzeBlob` on a file). Tests went from 134 to 163 (76 of them in the package, in plain Node); the build is green and a little smaller (3.34 MB).
- On Hiren's word of 2026-12-02: one package, not two; the reference list ships with it under its own entry point and stays swappable; the game logic from `V2` is in it, for the demos planned on hiren.ninja.
- The browser pass found what the tests could not: with npm workspaces, `netlify dev` broke every function. Fixed by linking the package as a local folder dependency (Issues). It also showed the dev server cannot run from a worktree under a dot-folder; the pass was run from an export of the branch in a temp folder.
- Not done: overrides (steps 7 and 9, waiting for the format decision), the VAMS seeder patch that goes with step 9, a correction with learning in the browser, a real Netlify build of this branch, a ClickUp sync. Nothing pushed, nothing published, `main` and `~/Code/VAMS` untouched. How branches pick up a version and what `V2` still has to do are in Guide.

### 2026-12-01 — map brought up to date for the December sprint (this laptop)
- Found that this checkout never followed the other laptop: `image-colors-v2` is 38 commits behind `origin/V2` and 60 behind `origin/v1`, and both contain it. Rebuilt this map from the `v1` map (the newest, 2026-11-15) instead of the 2026-11-06 one, so the entries below include the ones written on the other laptop. `git fetch --all --prune` ran first; it only moves remote-tracking refs.
- Ran everything on 2026-12-01. `image-colors-v2`: 7 files and 32 tests green, build green (11.6 MB). `v1` and `V2` exported with `git archive` into a scratch folder, `npm ci` in each, then `v1`: 28 files and 134 tests green, build green (3.5 MB); `V2`: 27 files and 128 tests green, build green. Nothing red. Not run: the dev server, a browser pass, anything against VAMS.
- Reran the plain-Node probe from Part A on `v1` and `V2`. Every `color/` module loads except `reference.js`, and with it `match.js` and `index.js`, which fail on `@/assets`. `services/colorAnalysis.js` and `imageAnalyzer.js` fail on extension-less imports. `imageAnalyzerSupport.js` recovers the synthetic 60/30/10 painting exactly with the seed, and `human-32` gives its ochre `#C89628` to Gold at 10.0 ΔE with Tan at 10.2, a near tie. The probe script is in the session notes folder, not in the repo.
- Wrote down nine places where the V2b design and the code have drifted (Guide), rewrote V2b as ten build steps with a check each, proposed the overrides format and its home in VAMS `parent-colors`, recorded "no learner in the package" with its reason, and regrouped the near roadmap into December sprint, parked until January, and done. Restored the V2b and V1g lines that the 2026-11-16 merges had dropped. Ticked B1. Added the plain-words paragraph for hiren.ninja.
- Found that the hiren.ninja copy (track A) still names Benjamin as the client; flagged in Issues, not touched.
- Left uncommitted: this `PROJECT.md` and a pointer at the top of `docs/core-separation-and-audit.md`. The untracked `docs/v2-analysis-kickoff.md` was read and left alone. No app code changed, no branch created, nothing pushed, ClickUp not synced.
- Then, on Hiren's yes, moved this laptop's checkout from `image-colors-v2` to `v1` (a new local branch tracking `origin/v1`, at `c7c0dc6`) and carried both edited files over. The "Pick up on another machine" block from the `v1` map is back in Run it. In the real checkout after a clean `npm ci` (TensorFlow gone from `node_modules`): 28 files and 134 tests green, build green (3.49 MB). Still uncommitted.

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
