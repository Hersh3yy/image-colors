# Image Colors v1 — Itamar's app

Written 2026-11-15 on branch `v1` (cut from `V2` at `c8d5e36`). Client: Itamar Gilboa. v1 is his private tool: it gets fixed, half-built ideas are finished or removed, colour corrections and light training stay in, and the parent-colour improvements are included. Research (play mode, more metrics, deeper learning, accounts for others) happens on `V2`, Hiren's own product. Both will share one colour library later.

## How matching works in v1 (the design)

- **Strategy** — a *Comparer* ranks the parent colours of a set for one colour. They are registered in `packages/core/src/comparers/index.js` and picked by id. v1 registers one metric, CIEDE2000. Adding a metric is one file plus one line. It should only become the default when the Training panel shows it agrees with Itamar's corrections more often.
- **Decorator** — "Learn from my corrections" (`packages/core/src/comparers/withCorrections.js`) wraps whichever metric is chosen. Near-ties follow the corrections made on similar colours. It never overrides a clear match and can be switched off without losing anything. This is v1's model training: the corrections are the model.
- **Parent Colour Sets** are plain data: versioned, stable ids per parent, saved on VAMS, re-matchable from the stored colours. Swapping "colour profiles" means loading another set (Parent Colors tab) and/or switching learning on (Settings).
- **One grouping, one name.** Colours are grouped only by their parent colour (chart, swatches and screenshot agree). They are named only from the colour survey (`packages/core/src/names.js`). The HSL "family" rules and the grayscale rule are gone.

## Done on `v1`

| Commit | What |
|---|---|
| refactor(color) | One metric behind the Strategy registry; learning as a Decorator and a Settings switch; OKLab and the separate judgement comparer left for V2 |
| refactor(ui) | Grouping by parent colour only; names from the colour survey; HSL family and grayscale rules removed |
| fix(security) | Server-checked login (signed HttpOnly cookie) on every data function; uploads accept only real JPEG/PNG/WebP/GIF ≤ 10 MB with clean names; no stack traces or header logs |
| refactor(ui) | Play mode removed from v1 (stays on V2); Evaluation became the Training panel about his corrections |
| chore | Hand-written page edits, a debug "Last refresh" line, a dead preference event and an unused feedback history removed |
| fix | Presets load straight after login; a re-match updates each image's recorded settings |

Inherited from `V2` and part of v1: parent colours with stable ids (the editor no longer wipes the list), saved parent-set versions and re-match, corrections kept on VAMS, all-or-nothing preset saves, settings that survive a reload, distance-and-margin review list.

Verified against a local VAMS:
- the app shows only the login, and the functions and upload answer 401 without a session (the old `?access` token too);
- a fake "PNG" upload gets 415;
- after login the 22 presets load, and the session survives a reload;
- one correction plus learning moved a similar uncorrected colour (#CB9C20, Gold to Tan) on re-match;
- Training showed the correction.

Test data was removed again.

## Local test pass against the live site (2026-11-15)

The live site (coloranalyzer.art, `main`) was walked through read-only first. Then every flow it offers was run on local v1, against the local VAMS:

| Flow | Live | Local v1 |
|---|---|---|
| Get in | `?access=` token in the URL | Password login; without it, the page and every function refuse (401), the old token included |
| Preset list and loading | 22 presets | 22 presets, images load |
| Overall analysis, per-image chart, table, grid/list | Works | Works; parent-colour groups instead of HSL families; survey names |
| Colours needing attention | Always 0 | Lists near-ties and far matches, with the reason |
| Improve Match (correction) | Changes the row in memory only | Changes the row, is stored as a correction, and survives Save Changes and a reload |
| Save Changes | Strapi | Works: preset updated, image count unchanged (173) |
| Save as New, then Delete Preset | Strapi | Both work; back to 22 presets / 173 images |
| Reanalyze | Icon-only button | Works, now labelled |
| Screenshot board | Works; the controls panel covers it | Works; nothing covers it; Download labelled and produces the board as a PNG |
| Zoom image, enlarge chart | Works | Works |
| Parent colours: edit, JSON editor, reset | Works (editing a default corrupted the list) | Works; plus saved versions, derive, re-match |
| Settings and reset | Works | Works; "Learn from my corrections" switch |
| Training | none | Shows corrections and whether learning helps |
| Upload a new image and analyse | Works | Analysis works |
| Save a new upload as a preset | Works | Works with real Spaces keys: the image lands in the bucket under a clean name, is public and served as `image/png`, and the preset is created. Without keys, the app says so in one clear line |
| Log out | none | Works |

Found and fixed during the pass. The first two are also wrong on the live site today:
- the per-image Screenshot, Delete and Reanalyze buttons, and Download, had no labels, and Reanalyze had no icon;
- the floating controls panel covered the screenshot board and other windows;
- a failed save gave a doubled, unclear message and retried refusals;
- the presets did not load right after logging in.

The upload and Download were tested once the Spaces keys were in the local `.env`. The test preset was deleted in the app, and the test image was removed from the bucket. The same test showed that images matched against a built-in parent set did not record which set was used; that is fixed too.

Not covered locally:
- the real production data (local VAMS holds a copy of it);
- the Netlify production settings.

The first live deploy should check one login, one preset load, and one save.

## Left for v1

1. **Go live.** See "Go-live checklist" below (rewritten 2026-12-04; the older one-paragraph version left out the fresh import and the way back).
2. **Clean the bucket.** Anyone could upload until now. List `image-colors/` on the `bengijzel` Space and remove anything that is not one of the presets' images. This needs the Spaces keys, which are not in the local `.env`.
3. **Ask for a Chrome review** once the site is clean, if it is still flagged (Google Search Console → Security issues).
4. **Parent-colour workshop with Itamar.** Derive a set from his presets, rename it, and save it as his version.
5. **Polish, if he pays for it:**
   - merge the overlapping colour-display components (`ColorCard` / `ColorListItem` / `MobileColorGrid`);
   - split `ImageControls` (≈ 670 lines);
   - rewrite the outdated `README.md`.
6. **Decide on server rendering.** It gains this app nothing and caused two bugs. `ssr: false` changes the Netlify output: Hiren's call.

## Go-live checklist (2026-12-04)

Hiren's choice on 2026-12-04: the fixes reach the live site by putting `v1` live, not by patching `main`. Nothing below has been done. Each step says whose hand it needs.

### What would go live

`v1` moved forward to the branch `claude/image-colors-ui-1d1b05` (19 commits: the colour core as a package, then the preset-saving repair), and then `main` moved forward to `v1` (103 commits). Both are plain fast-forwards: `main` is an ancestor of the branch, and `git merge-tree` reports no conflict.

### Checked on 2026-12-04, on this laptop

- A clean copy installs from the lock file (`npm ci`) and builds the way Netlify does (`netlify build --offline`): the site and all five functions (auth, presets, parent-sets, judgements, upload). Node 24 here.
- 195 tests green, `npm run build` green.
- A preset shaped like the ones production holds (old parent name per colour, no ids, no parent-set stamp) loads without errors. Its circle chart shows the old names, as the live site does. A correction, Save Changes, a re-match and a Reanalyze all work on it. Tried on the local VAMS with a throwaway preset.

### Not checkable from here

- Netlify's settings: build command, Node version, environment variables.
- Production VAMS: whether it has the `judgement` type, and whether it holds everything Itamar saved.
- The production key.

### To decide first (Hiren)

1. **Has Itamar saved anything on the live site since the import? Measured on 2026-12-06: no.** The live site still writes to Strapi, and VAMS holds the import of 2026-10-01, so anything saved since would be missing after the switch. Two checks say nothing was:
   - The coordinator session read the live presets (read-only) on 3 December and again on 6 December: 22 presets, the newest created and the newest changed both dated 2026-09-03, and no difference between the two readings.
   - This session compared the 3 December reading with the snapshot file the VAMS import reads (`database/data/image-colors-strapi-snapshot.json` in the VAMS repository): the 22 presets are the same entry for entry, with 173 images and 2,261 colours on both sides. Only the page size in the list's header differs. (The 173 images point to 140 different files, because presets share paintings.)

   So no fresh import is needed, on two conditions. Production VAMS must still hold that import: 22 presets and 173 images were counted there on 2026-10-14, and this was not counted again. And Itamar must not save on the live site between now and the switch: ask him, or read the live presets once more on the day and compare the newest date.
2. **Do not run `scripts/migrate-parent-sets.mjs --apply` on production at go-live** (my advice; it was step two of the old list). It re-assigns every colour of every saved image against the `human-32` set: on the local copy, 50 old parent names became 32. That changes the inner ring of every saved circle chart, the chart Itamar sells and is attached to. Without the migration the saved charts stay as they are, and he can re-match one preset at a time ("Re-match images against this set", then Save Changes) when he wants to.
3. **The `judgement` type on production VAMS.** Corrections are stored there. It arrives with the VAMS seeder commit, which is on the local VAMS `main` and not pushed; pushing VAMS `main` deploys, and the VAMS thread ties it to the Coolify move. The app runs without it: a correction still changes the row, and its Judgement waits in that browser's queue until the type exists (read from `useJudgements.js`: a refused request is not counted as an attempt; not tried against a VAMS without the type). For the learning sprint the type should be there before Itamar makes many corrections.
4. **Leave `fix/live-lab-counting` unmerged.** `v1` already counts colour shares in LAB. Merging that branch into `main` first makes the later move to `v1` conflict in three files under `services/` (checked with `git merge-tree`).

### The switch, in order

| # | Step | Whose hand |
|---|---|---|
| 1 | On the day: read the live presets once more and check the newest change is still 2026-09-03 (decision 1). Only if it is not: a fresh snapshot and `strapi:import-image-colors` on production VAMS | The session for the reading; Hiren on VAMS for an import |
| 2 | Netlify, environment variables: add `APP_PASSWORD`, `APP_SESSION_SECRET` (16 or more random characters), `CMS_SOURCE=vams`, `VAMS_API_KEY` (Itamar's key in VAMS). Keep the two Spaces keys. **Leave the old variables in place for now** (`PRESET_ACCESS_TOKEN`, `NUXT_PUBLIC_PRESET_ACCESS_TOKEN`, `PRESET_CREATION_TOKEN`): the old app needs them if we go back | Hiren |
| 3 | Netlify, build settings: build command `npm run build`, publish directory `dist`, Node 20 or newer. The branch has no `yarn.lock` (`main` has one), so Netlify will install with npm | Hiren |
| 4 | After a fetch: `git push origin claude/image-colors-ui-1d1b05:v1`, then `git push origin claude/image-colors-ui-1d1b05:main`. Both are fast-forwards, so no force is needed; if git refuses, stop, because something moved. The second push makes Netlify deploy | Hiren, or the session on his word |
| 5 | Check on the live site: a wrong password is refused and the right one gets in; the 22 presets list; one opens and its chart looks as before; Save as New on a small preset, then 23 presets on VAMS; a correction and Save Changes on that copy; delete the copy, back to 22; upload one new image, save it as a preset, see it in the bucket, delete both | Hiren, with the session |
| 6 | Tell Itamar: the new password; new analyses give slightly different percentages than before (shares are now counted in LAB), saved presets keep their numbers | Hiren |

### The way back

Netlify, Deploys, pick the last deploy of the old `main`, "Publish deploy". The old app is back within a minute and still finds its variables (that is why step 2 keeps them). Presets created or changed on the new app in the meantime live in VAMS, not in Strapi, so the old app will not show them. Git stays as it is; nothing is force-pushed.

### After a quiet week

Remove the three old variables. Clean the bucket and ask for the Chrome review (items 2 and 3 below). Retire the Strapi server (its snapshot is in the VAMS repository).

## Not in v1 (lives on `V2`)

Play mode, OKLab and other metrics, the inter-rater and research parts of the evaluation, the naming-model comparer, accounts for other people, and mood research.
