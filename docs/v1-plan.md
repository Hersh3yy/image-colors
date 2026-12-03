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

1. **Go live.** Seed the VAMS entry types on prod: the `judgement` type, and `source_image_url` optional. That change is uncommitted in `~/Code/VAMS`, and pushing VAMS `main` deploys. Then run `scripts/migrate-parent-sets.mjs --apply` on prod. Set Netlify env: `APP_PASSWORD`, `APP_SESSION_SECRET`, `CMS_SOURCE=vams`, `VAMS_API_KEY`; remove `PRESET_ACCESS_TOKEN` and `NUXT_PUBLIC_PRESET_ACCESS_TOKEN`. Merge `v1` into `main` (Netlify deploys `main`) and smoke-test.
2. **Clean the bucket.** Anyone could upload until now. List `image-colors/` on the `bengijzel` Space and remove anything that is not one of the presets' images. This needs the Spaces keys, which are not in the local `.env`.
3. **Ask for a Chrome review** once the site is clean, if it is still flagged (Google Search Console → Security issues).
4. **Parent-colour workshop with Itamar.** Derive a set from his presets, rename it, and save it as his version.
5. **Polish, if he pays for it:**
   - merge the overlapping colour-display components (`ColorCard` / `ColorListItem` / `MobileColorGrid`);
   - split `ImageControls` (≈ 670 lines);
   - rewrite the outdated `README.md`.
6. **Decide on server rendering.** It gains this app nothing and caused two bugs. `ssr: false` changes the Netlify output: Hiren's call.

## Not in v1 (lives on `V2`)

Play mode, OKLab and other metrics, the inter-rater and research parts of the evaluation, the naming-model comparer, accounts for other people, and mood research.
