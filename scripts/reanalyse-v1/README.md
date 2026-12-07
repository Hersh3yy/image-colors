# Re-analysing the presets for v1

v1 carries no old results. Every image of every preset is analysed again with
one fixed recipe, and only that result is stored (docs/v1-plan.md, "Go-live
checklist", decision 2). These scripts do that outside the app, so the
analyses do not have to pass the VAMS request limit one save at a time.

The recipe is the app's own state in a browser that has never used it: parent
set Human 32 v1, the default Analysis Settings (13 colours, 10,000 sampled
pixels, 800 px, 30 rounds, limits 15 and 2, the default comparer), learning
from corrections off, and repeatable runs on (seed 20260906). The analysis
runs in headless Google Chrome through the app's own `analyzeImage`, because
decoding and scaling a picture differs slightly between a browser and Node.

Everything these scripts write is client data. Keep OUT_DIR outside the
repository; `fetch-source.mjs` refuses a folder inside it.

## Steps

1. Read the presets and download the images (read only: two GET requests to
   VAMS, one per image to the bucket):

   ```bash
   SOURCE_VAMS_API_KEY=... node scripts/reanalyse-v1/fetch-source.mjs OUT_DIR
   ```

2. Analyse everything twice and compare:

   ```bash
   node scripts/reanalyse-v1/run.mjs OUT_DIR a
   node scripts/reanalyse-v1/run.mjs OUT_DIR b
   cmp OUT_DIR/import-a.json OUT_DIR/import-b.json
   ```

   `HEADFUL=1` runs the same in a visible Chrome window, to check that the GPU
   path of a normal window gives the same file.

3. Turn the file into SQL for one VAMS-rust account, and load it. The SQL is
   one transaction and refuses to load twice:

   ```bash
   node scripts/reanalyse-v1/to-sql.mjs OUT_DIR/import-a.json account@example.com > OUT_DIR/import.sql
   psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f OUT_DIR/import.sql
   ```

4. Read it back the way the app does, and compare with the file:

   ```bash
   VAMS_BASE_URL=... VAMS_API_KEY=... node scripts/reanalyse-v1/check.mjs OUT_DIR/import-a.json
   ```

## The import file

`format: image-colors-v1-import/1`. `entries` is a list of VAMS entries: first
the presets (`entry_type: preset`, content `{ description }`), then the
processed images (`entry_type: processed-image`, content as the app's gateway
writes it: `preset`, `source_image_url`, `colors`, `analysis_settings`,
`parent_colors`, `average_confidence`, `problematic_count`). Ids are the ids
the entries had on the source VAMS, so `content.preset` points at a preset in
the same file. `recipe` says how it was made, `counts` how much is in it.

## Known

- VAMS-rust changes the last digit of some long decimals on the way through
  (serde_json without its `float_roundtrip` feature). No chart changes;
  `check.mjs` counts these and does not call them a difference.
- The same painting gives the same chart in the same browser. Another browser
  (Safari, Firefox) may decode a JPEG slightly differently and get slightly
  different colours.
