# Image Colors v2 — core audit and plan

Written 2026-10-30 on branch `image-colors-v2`. Scope: the colour core (extract → compare → group), the parent-colour list, and the learning / play / train stack. The UI tiers (V1), packages (V2) and the functions audit (V3) stay in `PROJECT.md`. Vocabulary follows `CONTEXT.md`; two words are proposed in §4.1.

Every number below was measured on 2026-10-30; the scripts are in `docs/experiments/` and can be re-run.

---

## 1. Extract — what the core actually is

Strip the dead branches and the pipeline is five pure steps:

```
File/Blob
  └─ loadImageDataWithAlpha     canvas ≤ 800 px, alpha > 25 kept, no colour management
      └─ samplePixels            fixed stride, ≤ sampleSize (default 10 000)
          └─ performKMeans       ml-kmeans, kmeans++, squared-Euclidean in CIELAB (= CIE76), optional seed
              └─ calculateColorPercentages   every opaque pixel → nearest LAB centroid (fixed in A4)
                  └─ matchColors
                       ├─ findClosestPantoneColor   ΔE₀₀ nearest of 2 310 reference colours (linear scan)
                       └─ findClosestParentColor    ΔE₀₀ nearest of the parent list
                            └─ calculateConfidence  100 − (ΔE^0.85 / 20)·100
                                 └─ problematic     confidence < 20  ⇔  ΔE₀₀ > 26.1
```

`services/imageAnalyzer.js` is the Facade over it; `settingsToAnalysisOptions` is the one tested seam between the sliders and the pipeline; `netlify/functions/shared/vams.js` is the persistence adapter. All of that is sound and stays.

The thing to see clearly: **grouping is nearest-prototype classification.** Each parent colour is one point in Lab; a swatch gets the parent whose point is closest under ΔE₀₀. That makes every parent a Voronoi cell. Whether the cells correspond to what a person calls "brown" or "navy" depends entirely on (a) where the 32 points sit and (b) whether human colour categories are shaped like Voronoi cells at all. §3 measures both; neither holds.

What is sound and should be kept as-is: LAB clustering with ΔE₀₀ matching; percentages counted in the clustering space; the opt-in seed; `settingsToAnalysisOptions`; the Facade; the VAMS gateway as an anti-corruption layer; the 32 tests.

## 2. Clean — what 5-years-ago-me did that must go

| # | What | Evidence | Verdict |
|---|---|---|---|
| C1 | **Three learning stacks, none ever ran.** `services/learning/**` (TensorFlow hybrid matcher, enhanced matcher + genetic algorithm + neural net), `services/feedback/**`, the Netlify pattern knowledge base (`match.js`, `process-feedback`, `feedback`, `play`, `learning/*`), `PlayModal`, `TrainModal`, `KnowledgeBaseModal`, `FeedbackModal`, `FeedbackManager`, `DebugPanel`, `KnowledgeBaseManager` | ≈ 8 600 lines. 0 feedback entries were ever stored (the POST body never matched the validator → 400 on every click; the modal only emits; `TrainModal` calls `/training/*`, which does not exist). `colorMatcher.js:51-76` wraps calls to six methods the service does not have in a `try/catch`, so every match silently reports `"mathematical"`. `@tensorflow/tfjs` ships in the client bundle for a model with zero training examples; `@tensorflow/tfjs-node` is unused | **Delete all of it** (Phase 1). Keep nothing but the lesson in §3.4 |
| C2 | **Design flaws inside the ML attempt** worth naming so they are not repeated | Labels are positional (`correctParentColorIndex`) so any edit to the list invalidates every example; the output layer has one unit per parent so the model dies with the list; input features are *duplicated "for emphasis"* (`prepareFeatures`: LAB ×2, HSL ×2 — duplication does not weight anything); the matcher inside uses CIE76 while the app uses ΔE₀₀; an ML "correction" reports `distance: 0`, which poisons the confidence average | Lesson, not code |
| C3 | **Genetic algorithm fitness is not agreement.** `geneticAlgorithm.js:70-101` minimises `|d(system) − d(user)|` with free weights | The optimum is "make every distance small" (all weights to their minimum); it never asks whether the human's parent would have won | Lesson |
| C4 | **Play mode fabricates its answer.** `PlayModal.vue:279-360` takes the top match of four metrics (ΔE₀₀, CIE76, RGB-Euclid, HSL-Euclid) and votes; confidence = `70 + 7·votes − distance/2` | RGB and HSL Euclidean are not perceptual; the vote is a different algorithm from the one the app ships; random colours are drawn uniformly from the sRGB cube, which is mostly saturated colour that never occurs in a painting (§3.2) | Replace (§4.4) |
| C5 | **Parent-colour editor corrupts the default list** (new finding) | The 32 defaults have no `id`. `ColorEditModal.vue:34` emits `delete` with `color.id === undefined`; `ParentColors.vue:158-163` then does `filter(c => c.id !== undefined)` → **deleting one default deletes all 32**. Saving an edited default does `findIndex(c => c.id === undefined)` → index 0 → **editing any default overwrites "Red"**. `:key="color.id"` is `undefined` for every default | Fix in Phase 1 (stable ids per parent, §4.2) |
| C6 | **The parent list has already drifted on disk.** The 173 processed images on VAMS carry **51 distinct parent names**: `Grey` and `Gray` (same hex), `LightBlue` and `Light Blue`, `Brown` with three different hexes plus `Brown M`, the server's own 18-colour list (`play.js`, `match.js`) with `Maroon`/`DarkBlue`, and a 20-colour "distinct colours" list (`Apricot`, `Cream`, `Lavender`, `Mint #AAFFC3`) | Only 69 % of stored assignments reproduce from the current 32-list. Overall Analysis groups by *name*, so `Grey`/`Gray` split and the three `Brown`s merge. `parent_colors` relation set on 0 of 173 images | Versioned parent sets + re-match from stored hexes (Phase 2) |
| C7 | **"Problematic" never fires.** `CONTEXT.md` defines it as Distance > threshold; the code flags confidence < 20, i.e. ΔE₀₀ > 26.1 | On the real corpus: 56 % of swatches sit more than ΔE 10 from their parent (the research doc's own "a different shade"), 20 % more than 15, **0 % more than 26.1**. The 10–50 "%" slider is inert in practice | Two criteria in ΔE units: distance and margin (§4.2) |
| C8 | Two `calculateConfidence` (score vs raw CIE76), two `getConfidenceClass` with different cut-offs, `getConfidenceDescription` buckets on distance while the table buckets on confidence; `useColorUtils.getParentColorDistance` ranks the *hardcoded* list with CIE76 and ignores edits | Known (B1) | Folded into the `color/` module (Phase 1) |
| C9 | `data/colors.js` duplicates the default list (its first version even called `useParentColors()` at module scope from a service); `config.js` configures only dead features; `imageService.js:79` calls an unimported `analyzeImage`; `loadImageData` legacy loader; `DISTANCE_METHODS` leftovers; `processed_colors.json` duplicated under `functions/match/`; `knowledge.json` stale | Known | Delete with C1 |
| C10 | The Pantone-like list has no source or licence | Known (PROJECT.md) | Record provenance before museum use; it is the *naming* list only (§3.6) |

## 3. Fix — what was wrong with the idea (the learnings)

These are the findings the plan is built on. Each has a number behind it.

### 3.1 The 32 anchors are web colours, not what people mean by the names

The xkcd colour survey (≈ 200 000 participants, 3.4 M judgements, CC0) gives the colour people actually mean by each name. Same 32 names, CSS hex vs human centroid, ΔE₀₀:

| Name | CSS | Human | ΔE₀₀ |
|---|---|---|---|
| Chocolate | #D2691E | #3d1c02 | **36.9** |
| Violet | #EE82EE | #9a0eea | **27.3** |
| Magenta | #FF00FF | #c20078 | **23.1** |
| Forest Green | #228B22 | #06470c | **22.6** |
| Brown | #A52A2A | #653700 | **21.8** |
| Dark Orange | #FF8C00 | #c65102 | 19.9 |
| Orange | #FFA500 | #f97306 | 16.4 |
| Pink | #FFC0CB | #ff81c0 | 16.3 |
| Green | #008000 | #15b01a | 16.1 |
| Navy | #000080 | #01153e | 13.8 |
| Coral, Hot Pink, Sky Blue | | | 10–11 |

Mean over the 32 names: **10.5 ΔE₀₀**; 13 of 32 differ by more than 10, which the research doc itself calls "a different colour". CSS "Brown" (#A52A2A) is a red: the corpus shows "dull red" swatches landing in Brown and real browns landing in Dark Gray.

### 3.2 The anchors do not fit paintings

Measured on the 173 analysed paintings (2 261 swatches, share-weighted) and on the 2 310 reference colours as a stand-in for real-world material colour:

- **60 % of all painted surface lands in five achromatic parents** (Dark Gray 21.6, Black 13.3, Silver 9.0, Gray 9.0, White 7.0). Black has a mean ΔE of 10.4 and absorbs dark browns and navies.
- `Lime`, `Magenta` and `Black` are the nearest parent for **0 of 2 310** reference colours; `Green` and `Blue` have mean ΔE 16.5 and 18.8 to the swatches they win. Six anchors are pure primaries at maximum saturation; nothing in a museum is.
- Five anchor pairs sit closer than ΔE 10 (`Green`–`Forest Green` 4.6, `Sky Blue`–`Light Blue` 6.4, `Orange`–`Dark Orange` 8.7, `Dark Red`–`Brown` 9.1, `Salmon`–`Coral` 9.1): near-duplicates that split one human category in two.
- The sRGB cube is carved very differently from a painting: uniformly random RGB (what play mode shows) gives `Blue` 9 %, `Mint` 9 %, `Lime` 6 %; paintings give them 1 %, 0.7 %, 0 %.

### 3.3 Categorisation is not nearest-point, and the anchor matters more than the metric

| Change | Swatches whose parent changes |
|---|---|
| Same 32 anchors, ΔE₀₀ → CIE76 | 24 % |
| Same 32 anchors, ΔE₀₀ → OKLab Euclidean | 32 % |
| Same 32 *names*, CSS hexes → human hexes, ΔE₀₀ | **41 %** |
| Margin best→2nd-best parent < 3 ΔE₀₀ | **41 %** of swatches (< 1: 16 %, < 5: 61 %) |

Two conclusions. First, the comparison algorithm is worth making swappable, but choosing it by taste is pointless: a quarter to a third of assignments flip with the metric, and nothing today measures which flips are right. Second, four in ten swatches are near-ties. That is where people disagree with the machine, where feedback is informative, and where a metric alone cannot decide. Human colour categories are regions with soft edges (pink is light red; brown is dark orange-yellow; navy vs black depends on chroma, not lightness), not balls around a point.

### 3.4 "Learning" was attempted before any data existed — and the data existed all along

Track F's post-mortem (renewal plan) stands: model before data, no evaluation, positional labels, wrong target. The new finding is that the labelled data v1 was waiting for does not have to be collected click by click:

- **xkcd colour survey** — 949 named centroids (CC0, `rgb.txt`) and the full per-answer dump. The human side of "what is this colour called".
- **Heer & Stone, *Color Naming Models for Color Selection, Image Editing and Palette Design* (CHI 2012)** — a probabilistic naming model built from exactly that survey, defining a *name-based colour distance* (how differently two colours are named) and *salience* (how nameable a colour is). This is, literally, comparing colours the way people do. Their `c3` JavaScript library ships the model as JSON (check its licence before bundling).
- Van de Weijer et al. 2009 — 11 basic colour terms learned from images; a ready probability table.

The v1 mismatch was tens of clicks against thousands of parameters. The v2 order is: bootstrap the categorical model from the survey, map it onto the painter's vocabulary, and use play-mode judgements to *calibrate* that map and to evaluate, never to train from scratch.

### 3.5 Dynamic parent colours work — and need versioning to be useful

Weighted k-means on the 2 261 swatches (share-weighted, Lab, seeded), each centre auto-named from the survey, nearest CSS anchor shown for contrast:

| Share | Derived parent | Survey name | Nearest CSS anchor |
|---|---|---|---|
| 14.4 % | #171616 | almost black (ΔE 4.0) | Black 4.4 |
| 13.1 % | #e3e3de | light grey (2.7) | White 6.5 |
| 10.7 % | #2e353c | dark grey (4.8) | Dark Gray 6.3 |
| 8.8 % | #b5a6a4 | pinkish grey (5.4) | Silver 9.3 |
| 8.7 % | #523d2c | dark brown (10.6) | **Dark Gray 12.4** |
| 8.4 % | #676b6d | slate grey (4.9) | Gray 8.9 |
| 7.6 % | #776e42 | grey brown (6.0) | **Olive 12.7** |
| 5.3 % | #5a98c2 | faded blue (6.2) | **Sky Blue 15.7** |
| 4.8 % | #c0b080 | putty (3.3) | Tan 6.5 |
| 3.9 % | #ad7047 | clay brown (2.8) | Chocolate 9.3 |
| 3.3 % | #e3a12d | squash (3.9) | Orange 5.6 |
| 3.0 % | #b13b32 | dull red (3.7) | Brown 4.5 |
| 2.7 % | #bba540 | muddy yellow (5.3) | **Tan 13.8** |
| 2.6 % | #293585 | blueberry (5.5) | **Navy 12.3** |
| 1.7 % | #5dc772 | soft green (2.5) | **Mint 12.6** |
| 0.8 % | #b148a2 | ugly purple (3.4) | **Purple 15.8** |

Sixteen parents, nearest-neighbour ΔE ≥ 10.1 (median 17.4), every one a colour that occurs in the paintings, and six of them 12–16 ΔE from the nearest CSS anchor — the browns, the muted blues and the ochres that the current list has no word for. This is a painter's palette discovered from 173 paintings, and it is the obvious conversation starter for the workshop with Benjamin. (The 24-parent run adds charcoal, gunmetal, dark taupe, dirt, cloudy blue, camo green, greyish blue, greyish pink, cobalt, leather, azure.)

The catch: a derived set moves when the corpus moves. So "dynamic" has to mean *derived, then frozen as a version*. Because every swatch's hex is stored, re-matching old results against any version costs milliseconds and never needs the image.

### 3.6 Naming is fine; grouping is the problem

Pantone matches have a median ΔE₀₀ of 2.4 (p90 6.2) — the reference list is dense enough that nearest-point works. Parent matches have a median of 11.2 (p90 17.2). Keep the reference list for *naming* only, with a recorded source; never derive groups from it.

### 3.7 What play mode was really for

Collecting categorical judgements ("which parent is this colour?") — the raw material for calibration and evaluation. Its right form draws colours from the paintings (or from the near-tie pool, where a judgement teaches most), shows the top-three parents, takes one keypress, stores a Judgement with the parent-set version, and shows the live agreement rate. The TensorFlow "train" button has no replacement; the evaluation page is the replacement.

## 4. The v2 core design

### 4.1 Vocabulary (to add to `CONTEXT.md` on approval)

- **Comparer** — the swappable algorithm that ranks the parents of a Parent Colour Set for one Color. Implementations are named and versioned. *Avoid*: matcher, model, strategy.
- **Parent Colour Set** — a versioned list of Parent Colors, each with a stable id, a prototype (hex + Lab) and optional exemplars. *Avoid*: palette, family set.
- **Assignment** — the result of a Comparer for one Color: best parent, second, margin, distance, top-3 alternatives.
- **Judgement** — a person's statement of which Parent Color a Color belongs to, recorded against a set version. (This is `CONTEXT.md`'s *Feedback*; keep *Feedback* in the UI, *Judgement* in the data.)
- **Evaluation** — agreement of a Comparer + set version with a body of Judgements.

### 4.2 Module layout — `color/` (pure functions, no Vue, no network)

```
color/
  space.js        sRGB ⇄ Lab / OKLab; ΔE₀₀; one implementation (today chroma-js; culori/fn when swapped)
  parentSet.js    { id, version, name, parents:[{ id, name, hex, lab, exemplars?:[lab…] }], derivedFrom?, createdAt }
                  create · validate (no pair < ΔE 8, every hex in gamut) · deriveFromSwatches(swatches, k) · freeze
  comparers/
    index.js            createComparer(id, parentSet, opts) → { id, version, rank(colorLab) → [{ parentId, score, distance }] }
    deltaE2000.js       today's behaviour: nearest prototype by ΔE₀₀                       (baseline, Phase 1)
    oklab.js            nearest prototype by OKLab Euclidean                                (Phase 1)
    exemplarKnn.js      k-nearest exemplars per parent; prototypes + judgements are exemplars (Phase 3)
    naming.js           P(name | colour) from the survey model, mapped to the set's names    (Phase 4)
    withJudgements.js   decorator: re-rank near ties (margin < ε) toward recorded Judgements (Phase 3)
  assign.js       assign(comparer, swatch) → Assignment; problematic = distance > D || margin < M (both ΔE, both settings)
  evaluate.js     evaluate(comparer, parentSet, judgements) → { agreement, perParentConfusion, n }; inter-rater agreement
  extract.js      the existing k-means pipeline, moved; options: clusterSpace lab|oklab, seed, maxImageSize; Web Worker
```

Rules: a comparer is added only together with its harness result; parents are referenced by `id` everywhere (never by name, never by index); nothing in `color/` imports from `composables/` or `components/`.

Persisted shapes (VAMS): `processed-image.content` gains `parent_set` (relation, already exists as `parent_colors`), `comparer: { id, version }`, and per swatch `assignment: { parentId, distance, margin, alternatives: [top-3] }`; the old `parent.name/hex` stays as `legacy_parent` for migrated rows. New entry type `judgement`: `{ swatch_hex, swatch_lab, parent_set (relation), chosen_parent_id, rejected_parent_id?, source: play|review, participant, created_at }`.

### 4.3 Patterns — and one deliberate reversal

- **Strategy** for Comparers. The 2026-09-06 note said *avoid*, because only ΔE₀₀ was wanted. That premise changed: there are now three to four real implementations and a harness that chooses between them, which is exactly refactoring.guru's applicability case. Without the harness it would still be speculative generality.
- **Decorator** for Judgements re-ranking near ties (unchanged from the note).
- **Facade** `analyzeImage` unchanged; **Adapter** `vams.js` unchanged.
- Parent Colour Set is plain data with a few functions. No Singleton, no Builder, no class hierarchy, no TensorFlow.

### 4.4 Play mode v2 — "Sort this colour"

One screen: a swatch drawn from the active preset's near-tie pool (margin < 3) or at random from the corpus; its top-three parents as big tiles; keys 1/2/3 or "none of these" (which opens the full set). Each answer is a Judgement. A footer shows agreement so far and the parent-set version. No training button; the evaluation page (replaces the Knowledge Base modal) compares comparers × set versions over all Judgements and reports held-out agreement and inter-rater agreement.

### 4.5 Dynamic parent colours — three sources, one versioned type

1. **Imported** — the 32 names with *human* hexes from the survey, as version 1. A drop-in that already moves 7 % of painted surface out of the greys and lowers mean ΔE (10.8 → 10.3) with no other change.
2. **Derived** — `deriveFromSwatches` on a preset or on everything (§3.5), survey names proposed, Benjamin renames, then freeze. The default for the workshop.
3. **Hand-made** — the painter's list, edited in the (fixed) editor with ids.

A preset records the set version it was matched against; the Overall Analysis offers "re-match against version N" and does it client-side from stored hexes.

## 5. Plan — phases, each one shippable

| Phase | What ships | Sittings |
|---|---|---|
| **1. Core module + harness** (no UI change) — *landed 2026-10-30* | `color/` with `space`, `parentSet` (stable ids), comparers `deltaE2000` + `oklab`, `assign`, `evaluate`; `extract` moved in; Facade kept so the UI does not notice. Delete C1/C9 (≈ 8 600 lines, both TensorFlow packages, seven function folders, six modals). Fix C5 and C7. `npm run eval` runs the harness against a fixture built from the corpus dump. Tests for every module | 2–3 |
| **2. Versioned parent sets on VAMS** (V6b) — *landed 2026-10-30, except the live migration run* | `parent-colors` entries with `id` per parent; version 1 = human-32; stamp every processed image; migrate the 173 images by re-matching stored hexes (old assignment kept as `legacyParent`); re-match from the Parent Colors tab; `deriveParentSet` + derive-from-the-images-on-screen, named from the survey | 2 |
| **3. Judgements + Play v2 + evaluation page** — *landed 2026-11-12 against a local VAMS* | VAMS `judgement` type; the one-screen play mode; the review list driven by distance and margin; the Evaluation panel; a `deltaE2000+judgements` comparer (near-ties settled by nearby judgements) registered but not the default — it becomes one only if the held-out agreement beats `deltaE2000`. The separate `exemplarKnn` was folded into it: the judgements are the exemplars | 3 |
| **4. Naming-model comparer** | `naming.js` from the survey model (c3 or re-derived from the raw dump), mapped onto the active set; same ship rule | 2 |
| **5. Extraction (V5)** | OKLab clustering option, colour-managed decode (`createImageBitmap` colour-space options, ICC), Web Worker, k heuristics; the harness answers "does it change assignments?" | 2 |
| Workshop | Benjamin's set, with the derived set as the conversation starter; freeze as version 2 | 1 session |

Phase 1 needs no UI change and no VAMS change; it is the fork point for everything else. Phases 2 and 3 touch VAMS types (one seeder change each).

### What running it for real added (2026-11-12)

- 27 of 173 stored images have no source URL; VAMS required the field, so their updates were rejected. Seeder fix + all-or-nothing saves + a migration that continues.
- The stored-state / server-rendering class of bug (settings reset on every load) and the settings feedback loop were both older than the rework and only showed up by clicking through it.
- A fast play session sits close to VAMS's 60 requests/min: judgements queue in the browser and retry, which is also what makes play mode safe offline.
- With zero judgements the three comparers already differ on real paintings: OKLab disagrees with CIEDE2000 on 39 % of the colours of one preset. Which is right is exactly what the judgements are for.

### Risks and open points

- Licence of the reference colour list (C10) and of `c3`; the survey data itself is CC0.
- Entry size: exemplars per parent in `parent-colors.colors` (json) — fine for hundreds, revisit at thousands.
- Which default after Phase 2: human-32 (safe, comparable with today) or derived-16 (better, but a new vocabulary) — Hiren's call, §6.
- `chroma-js` vs `culori`: culori has `differenceCiede2000`, `differenceEuclidean('oklab')` and a tree-shaken `culori/fn` entry; chroma-js already has `oklab()` and `deltaE`. Keep chroma in Phase 1, decide at Phase 5.

## 6. Decisions needed before Phase 1 starts

1. Delete the three learning stacks and both TensorFlow packages now (C1) — the audit has been read; nothing in them is reused.
2. Strategy for Comparers, reversing the September note (§4.3).
3. Default parent set for v2: human-32 as version 1, derived set for the workshop (recommended), or wait for the workshop.
4. Vocabulary additions in §4.1.

---

## Appendix A — measurements (2026-10-30)

**Corpus:** 22 presets, 173 processed images, 2 261 swatches on prod VAMS (`docs/experiments/vams/`). Settings seen: k = 13 on 169 images, k = 20 on 2, unset on 2; all `lab` / `deltaE`.

**Parent ΔE₀₀** p10 / p50 / p90 / max = 4.8 / 11.2 / 17.2 / 25.9. **Pantone ΔE₀₀** = 1.2 / 2.4 / 6.2 / 11.8.

**Surface share by parent (current 32-list, ΔE₀₀):** Dark Gray 21.6, Black 13.3, Silver 9.0, Gray 9.0, White 7.0, Tan 6.0, Olive 5.4, Brown 3.4, Sky Blue 2.9, Chocolate 2.5 … Achromatic total 60.0 % (human-32: 52.7 %).

**Reference-list catchment (2 310 colours):** Dark Gray 11.9 %, Tan 11.5 %, Gray 10.9 %, Silver 8.2 %, Brown 8.0 %, Teal 6.7 % … Lime / Magenta / Black 0. 1.6 % of reference colours have no parent within ΔE 20.

**Everyday colours → nearest parent:** raw umber → Gray 18.2; coffee brown → Dark Gray 17.5; sage → Silver 18.0; prussian blue → Navy 15.9; dark navy → Black 16.5; beige → White 10.7; lavender → White 10.1; burgundy → Dark Red 10.0.

## Appendix B — scripts

| Script | Runs from | What it measures |
|---|---|---|
| `docs/experiments/parent-analysis.mjs` | repo root, `node docs/experiments/parent-analysis.mjs` | §3.2: neighbour pairs, reference-list catchment, everyday colours, sRGB-cube shares |
| `docs/experiments/xkcd-compare.mjs <rgb.txt>` | repo root | §3.1: CSS vs human hex per name (download `https://xkcd.com/color/rgb.txt`, CC0) |
| `docs/experiments/corpus-experiments.mjs <corpus.json> <rgb.txt>` | repo root | §3.3 and §3.5: anchor swap, metric swap, margins, thresholds, derived parents |
| `docs/experiments/vams/vams-stats.php`, `vams-dump.php` | VAMS repo, `php artisan tinker --execute 'include "…";'` with the prod DB env (read-only) | per-parent statistics; dumps `corpus.json` (do not commit it) |

Sources: Heer & Stone 2012 — <https://www.tableau.com/research/publications/color-naming-models-color-selection-image-editing-and-palette-design>; c3 — <https://github.com/StanfordHCI/c3>; xkcd survey centroids — <https://xkcd.com/color/rgb.txt>; culori API — <https://culorijs.org/api/>.
