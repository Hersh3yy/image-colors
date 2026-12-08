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

1. **Go live, on its own domain and on VAMS Rust.** See "Go-live checklist" below (reworked 2026-12-06). `main` stays the live site.
2. **Clean the bucket.** Anyone could upload until now. List `image-colors/` on the `bengijzel` Space and remove anything that is not one of the presets' images. This needs the Spaces keys, which are not in the local `.env`.
3. **Ask for a Chrome review** once the site is clean, if it is still flagged (Google Search Console → Security issues).
4. **Parent-colour workshop with Itamar.** Derive a set from his presets, rename it, and save it as his version.
5. **Polish, if he pays for it:**
   - merge the overlapping colour-display components (`ColorCard` / `ColorListItem` / `MobileColorGrid`);
   - split `ImageControls` (≈ 670 lines);
   - rewrite the outdated `README.md`.
6. **Decide on server rendering.** It gains this app nothing and caused two bugs. `ssr: false` changes the Netlify output: Hiren's call.

## Go-live checklist (reworked 2026-12-06): v1 on its own domain, on VAMS Rust

Hiren set the target on 2026-12-06: "v1 on its own domain, with his data imported, talking to vams rust", with the colour code from the package. The live site (`main`, coloranalyzer.art, Strapi) stays as it is. This replaces the checklist of 2026-12-04, which moved `main` forward and assumed PHP VAMS; nothing of that one was carried out. Nothing below has been done either. Each step says whose hand it needs.

### What changes against the checklist of 4 December

| Was | Is now |
|---|---|
| `main` moves forward to `v1`; Netlify's one site deploys the new app | `main` is not touched. A second site serves the branch `v1` on its own domain |
| Backend: PHP VAMS in production (`app.use-vams.me`) | Backend: VAMS Rust. Three settings point the app at it: `CMS_SOURCE=vams` (the presets, parent-sets and judgements functions all test it), `VAMS_BASE_URL` and `VAMS_API_KEY` |
| The old variables stay in Netlify so the old app can come back | Not needed: the old site keeps running with its own settings. There is nothing to go back from |
| Leave `fix/live-lab-counting` unmerged, because it conflicts with the move to `v1` | It no longer collides with anything: it can go to `main` on its own, as a fix for the live site (Hiren's call, another thread's branch) |
| The `judgement` type arrives with the PHP seeder commit (on PHP VAMS `main` on GitHub as `d49a545` since early December; whether production was seeded is not known) | VAMS Rust needs the four entry types from its first day (below) |

### What v1 is made of

The branch `v1`, moved forward to `claude/image-colors-ui-1d1b05` (a fast-forward: the colour core as the package `image-colors-core` 1.0.0, then the preset-saving repair). Moving `v1` deploys nothing as long as no site serves it.

### Checked on this laptop

- A clean copy installs from the lock file (`npm ci`) and builds the way Netlify does (`netlify build --offline`): the site and all five functions (auth, presets, parent-sets, judgements, upload). Node 24 here. (2026-12-04)
- 195 tests green, `npm run build` green. (2026-12-04)
- A preset shaped like Itamar's stored ones (old parent name per colour, no ids, no parent-set stamp) loads without errors, its circle chart shows the old names as the live site does, and a correction, Save Changes, a re-match and a Reanalyze all work on it. Tried on the local PHP VAMS with a throwaway preset. (2026-12-04)
- The request limit. Against a made-up VAMS that allows 60 requests: a third save of a 13-image preset inside one minute left it with 15 images, and saving 30 images left 32 (old and new side by side); a new preset of 62 images was left half-made with 57. Since `6a5ce67` the gateway counts the cost first and refuses before it writes. Seen on the local PHP VAMS: with 7 requests left, a save needing 11 was refused with a plain message, the preset still held its 5 images, and the same save went through a minute later. What stays true: a preset of 30 images or more cannot be changed in one go on a limit of 60 (Itamar's largest has 13). (2026-12-06)
- Itamar's data has not moved since it was copied: the live presets, read on 3 and on 6 December, are the same entry for entry as the snapshot file VAMS imports from (22 presets, 173 images, 2,261 colours; newest change 2026-09-03). (2026-12-06)

- The app against VAMS Rust, on this laptop, with made-up data on its demo account (VAMS Rust `3d686e5`, local only, not hosted; 2026-12-07). The app's own calls (`netlify/functions/shared/vams.js`), run directly: list, a new preset of 3 images, its order, colours, addresses and settings coming back as sent, a rename with the images replaced and no old images left behind, a parent-set version, a correction with its comparer and context, and a delete that takes the images with it: all as with PHP VAMS. In the browser, with a made-up password and without the Spaces keys (so nothing could reach the real bucket): log in, the preset listed and opened with its circle chart, Save as New, an image removed and Save Changes, Delete Preset; the parent-set and corrections lists answer. VAMS Rust sends `X-RateLimit-Limit` and `X-RateLimit-Remaining` (60 a minute), so the gateway's room check works there as it does on PHP VAMS; the check script itself ran into the limit once, and VAMS Rust refused with 429 as PHP VAMS does. The demo account was left empty. Not tried: an upload, and Itamar's data.
- Seen in the same pass: a browser that has never used the app starts on the parent set "CSS web colours (legacy) v0", not on Human 32 v1. With no old results on the new site (decision 2), the new site should start on Human 32 v1.

- What the re-analysis does to the matching, measured over the 157 paintings with a file (2026-12-07): the share of painting area grouped under a parent colour more than 15 ΔE₀₀ away drops from 17.4% to 11.3%; the average distance from a colour to its parent goes from 10.3 to 9.7 ΔE₀₀ (by area); 50 parent names become 32. A typical painting has 38% of its chart in another slice. Not better yet: dark, muted blue-greys (skies, shadows) now go to Dark Gray, because Human 32 has no dark blue-grey; Dark Gray grows from 10.5% to 18.1% of all painting area. By the numbers that is the closer match, to the eye it is not. A slate or dark-blue parent is a candidate for the next version of the set (v1.5).

- Small fault seen in that pass: a Reanalyze that gives exactly the same colours still marks the preset "Unsaved changes", because it stamps a new time on the image. For v1.5 with the rest of Reanalyze.

### What the app needs from VAMS Rust, and what VAMS Rust has today

Read from `netlify/functions/shared/vams.js` (the app's side) and from the VAMS-rust repository, first at `733c0be` (2026-12-06), then run against it at `3d686e5` on this laptop (2026-12-07).

| The app calls | VAMS Rust today |
|---|---|
| The key in the header `X-API-Key` | Has it |
| `GET /api/entries/by-type/{type}`, answering `{ data: { entries, entry_type } }` | Has it; its cockpit reports the same answers as PHP VAMS on demo data |
| `POST /api/entries` (`entry_type_id`, `title`, `content`), `PUT /api/entries/{id}`, `DELETE /api/entries/{id}` | **Built, local only** (`4b442b0`, 2026-12-07). Its thread compared 32 answers with PHP VAMS on the same rows: all the same. This thread ran the app against it (see "Checked on this laptop") |
| The entry types `preset`, `processed-image`, `parent-colors`, `judgement`, with `source_image_url` optional on `processed-image` | **Built, local only**: `db:seed image_colors`, matched by slug so imported ids survive. As in PHP, a processed image with no colours is refused |
| Itamar's account, his 22 presets and 173 images, and a key for the app | Not there. With decision 2 his presets arrive re-analysed (step 2a), not as the old export |
| An address the Netlify functions can reach over https | Not hosted yet; Coolify set-up and an address are open items there |
| Room for a save. A new preset of N images costs N + 3 requests, replacing a preset's images costs 2N + 2 (13 images: 28; 30 images: 62) | Sends `X-RateLimit-Limit` and `X-RateLimit-Remaining`, 60 a minute, as PHP VAMS does, so the app refuses a save that would not fit instead of leaving it half-done. A preset of 30 images or more still cannot be changed in one go on 60 |

Image files do not pass through VAMS: the upload function writes them to the DO Spaces bucket, as today.

### To decide (Hiren)

1. **Which domain** the new site gets. Answered on 2026-12-06: "for now we dont need porkbun, it will be netlify". Read as: the site starts on the address Netlify gives it (something`.netlify.app`), with no custom domain and no DNS record for now. That reading is the coordinator session's and this one's, not his words.
2. **His data on the new site.** Answered on 2026-12-07: "v1 is new data, and we should have a fixed formula / caluclations right? so lets just renalyze everything for him there", and "no legwacy on v1". So the new site does not carry his old results over and does not run `scripts/migrate-parent-sets.mjs`. What comes over is the preset names, the image files (already in the Spaces bucket, stored at up to 3 MB, far above the 800 px the analysis reads) and their order. Every image is analysed again with one fixed recipe, and only that result is stored: no `legacyParent`, no old parent names, no "old grouping" label.
   - **The fixed recipe (this thread's reading; used for the local v1 on 2026-12-07 on Hiren's go for steps 2a and 3, relayed by the starter session, not yet confirmed word for word; a re-run takes minutes):** the app's default settings (13 colours, 10,000 sampled pixels, 800 px, 30 rounds, ΔE₀₀ limits 15 and 2, the default comparer), the parent set Human 32 version 1, learning from corrections off, and repeatable runs on (the package's fixed seed `20260906`), so the same image gives the same result on every run. Each stored result already says which set, comparer and settings made it (`analysisSettings`, `metadata.parentSet`, `metadata.comparer`).
   - **Repeatable runs are the default for new analyses as well**, and a new browser starts on Human 32 v1 instead of the legacy CSS colours (`5cb0547`, 2026-12-07). Otherwise an image he analyses next week would not match the re-analysis of the same file.
   - **What it does to his charts:** every chart changes. Counted on this laptop from the backup of 3 December, for the regrouping alone: 1,276 of 2,261 colours get another parent, all 22 presets and 172 of 173 images change, and in the typical image 46% of its area lands in another slice. A full re-analysis changes the colours themselves as well. The old site keeps the old charts. Itamar should hear this before he opens the new one (step 8).
   - **How (proposal):** run the re-analysis through the same code the app uses in the browser (decoding and scaling a picture differs slightly between a browser and Node, and a different scaling gives different pixels). It writes one file in the shape VAMS stores, which the VAMS-rust thread imports in step 2, so the 173 analyses do not have to pass the request limit one save at a time. The file is client data: it stays on this laptop, out of git.
3. **When Itamar switches.** From the day his data is copied, anything he saves on the old site is missing on the new one, and the other way round. One day to tell him "use the new address from now on", with one last reading of the live presets on that day (newest change still 2026-09-03, or a fresh copy first).
4. **What happens to the old site afterwards.** It keeps its open upload and its public `?access=` link for as long as it runs (items 2 and 3 of "Left for v1").

### The steps, in order

| # | Step | Whose hand |
|---|---|---|
| 1 | VAMS Rust: the write routes, the four entry types, hosting with an address | The VAMS-rust thread; Hiren for the Coolify clicks |
| 2a | Re-analyse his 173 images with the fixed recipe (decision 2) into one import file; run it twice and check both files are the same. **Done locally 2026-12-07:** 157 images analysed again in the browser from the backed-up files (about 65 seconds a run); 16 images have no file anywhere, so their stored colours were grouped and named again with the same recipe (marked `regroupedFromStoredColours`); 11 had no stored address and the file of the same name was used. 22 presets, 173 images, 2,247 colours; the two runs gave byte-identical files. The file is client data and stays on this laptop | This thread |
| 2 | VAMS Rust: Itamar's account imported with the re-analysed presets from step 2a, and an API key for the app. Check: 22 presets, 173 images, and the colours of the import file | The VAMS-rust thread, with this thread for the check |
| 3 | The app against VAMS Rust on this laptop first: the local `.env` pointed at it, then the browser pass (list, open, Save as New, Save Changes, a correction, delete). **Done on made-up data, 2026-12-07, and on his re-analysed data, 2026-12-08:** the VAMS-rust thread imported the file into a local account through its write API; this thread checked 22 presets, 173 images, 2,247 colours, every colour equal to the file (JSON key order and three trimmed leading spaces in file names aside). In the browser on that account: a fresh browser starts on Human 32 v1 with repeatable runs on; his presets list and open with their charts; on a copy, Save as New, Reanalyze (the colours came out identical to the stored ones, with the file read from the bucket), an image removed, the app asking before another preset is loaded, Save Changes and Delete Preset. Afterwards the account held exactly the import again (22 / 173, no corrections, no parent sets) | This thread |
| 4 | `git push origin claude/image-colors-ui-1d1b05:v1` after a fetch (a fast-forward; if git refuses, stop). `main` is not pushed | Hiren, or this thread on his word |
| 5 | Netlify: a new site from the same repository, production branch `v1`, build command `npm run build`, publish directory `dist`, Node 20 or newer. Variables: `APP_PASSWORD`, `APP_SESSION_SECRET` (16 or more random characters), `CMS_SOURCE=vams`, `VAMS_BASE_URL` (the VAMS Rust address), `VAMS_API_KEY`, and the two Spaces keys | Hiren |
| 6 | Later, not for now: a custom domain pointed at the new site. Until then the address is the one Netlify gives the site | Hiren |
| 7 | Check on the new (Netlify) address: a wrong password is refused and the right one gets in; the 22 presets list; one opens and its chart is the re-analysed one (re-analysing that image again on the site gives the same chart); Save as New on a small preset; a correction and Save Changes on that copy; delete the copy; upload one new image, save it as a preset, see it in the bucket, delete both | Hiren, with this thread |
| 8 | Tell Itamar: the new address and password, the day he switches, and that every painting was analysed again with one fixed recipe, so his charts differ from the old site's, and the same painting now always gives the same chart. The old site keeps the old charts for as long as it runs | Hiren |

For anything built on Laravel Rust: check its latest version first; it is still in beta (Hiren, 2026-12-06). VAMS Rust was on 0.1.6 on 2026-12-04.

### After this (Hiren's stages of 2026-12-06)

- **v1.5**: corrections that work end to end (the correction lands on the image that was clicked, is saved, survives a reload; Reanalyze does not drop corrections without a word), and the package grows. The faults are in the Issues table of `PROJECT.md`. Not built before his go.
- **v2**: learning from the stored corrections, match improvement shown with numbers, and the package used in his other projects.

## Not in v1 (lives on `V2`)

Play mode, OKLab and other metrics, the inter-rater and research parts of the evaluation, the naming-model comparer, accounts for other people, and mood research.
