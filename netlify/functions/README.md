# Netlify Functions

Serverless functions for Image Colors. Everything the browser needs beyond static files.

```
netlify/functions/
├── shared/
│   ├── storage-config.js   # bucket / endpoint / public URL for DigitalOcean Spaces (reads env)
│   └── vams.js             # gateway: VAMS entries ⇄ the preset shape the app speaks
├── presets/presets.js      # GET / POST / PUT / DELETE presets (VAMS when CMS_SOURCE=vams, Strapi otherwise)
├── parent-sets/            # GET every Parent Colour Set version / POST a new version (VAMS only)
├── judgements/             # GET every Judgement / POST a batch from play mode or a correction (VAMS only)
└── upload/                 # POST an image to Spaces (multipart via busboy)
```

The learning / feedback / play / match functions of the first learning attempt were
removed on `V2` (2026-10-30); see `docs/v2-core-audit-and-plan.md`. Judgements and
Play v2 arrive with Phase 3 of that plan and will talk to VAMS, not to Spaces JSON.

## Presets

```
GET    /api/presets?access=ACCESS_TOKEN
POST   /api/presets?access=ACCESS_TOKEN
PUT    /api/presets/:presetId?access=ACCESS_TOKEN
DELETE /api/presets?access=ACCESS_TOKEN&presetId=PRESET_ID
```

`/api/*` is redirected to `/.netlify/functions/*` (netlify.toml).

## Parent Colour Sets (VAMS only)

```
GET  /api/parent-sets?access=ACCESS_TOKEN   -> { data: [{ id, name, version, colors, notes, createdAt }] }
POST /api/parent-sets?access=ACCESS_TOKEN   -> { data: { id, ... } }   body: { name, version, colors:[{ id, name, hex }], notes }
```

## Judgements (VAMS only)

```
GET  /api/judgements?access=ACCESS_TOKEN   -> { data: [{ id, hex, parentId, parentName, parentHex, suggestedParentId, comparer, parentSet, source, participant, context, createdAt }] }
POST /api/judgements?access=ACCESS_TOKEN   -> { data: [created…], failed: [{ index, localId, status, message }] }   body: { judgements: [… ≤ 20] }
```

One VAMS `judgement` entry per statement "this colour belongs to that parent" (`source`: `play` or
`review`). A failed entry is reported next to its `localId` and does not stop the batch; the
browser keeps what failed in its queue and sends it again.

One VAMS `parent-colors` entry per version; the entry uuid is the set id a processed image is
stamped with (`parent_colors`). Without `CMS_SOURCE=vams` GET returns an empty list and the app
uses its built-in sets. The gateway (`shared/vams.js`) is a factory, `createVamsGateway({ http })`,
so `tests/functions/vams.test.js` runs it against a fake VAMS.

## Environment variables

See `.env.example` at the repo root: Spaces credentials (`MY_AWS_*`, optional `SPACES_*`),
the function access token (`PRESET_ACCESS_TOKEN` + `NUXT_PUBLIC_PRESET_ACCESS_TOKEN`),
and the CMS source (`CMS_SOURCE=vams`, `VAMS_API_KEY`, `VAMS_BASE_URL`).

Object visibility on Spaces: uploaded **images are `public-read`** (the app displays them by URL).

## Local development

```bash
npx netlify-cli dev --port 8899 --target-port 3001 --command "npx nuxt dev --port 3001"
```
