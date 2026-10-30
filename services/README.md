# services/

Browser-side services around the colour core. The core itself — colour spaces,
Parent Colour Sets, Comparers, Assignment, matching and the evaluation harness —
lives in `color/` (see `docs/v2-core-audit-and-plan.md` §4).

| File | Role |
|---|---|
| `imageAnalyzer.js` | The Facade: `analyzeImage(blob, parentColors, settings)` = extract → match → result; `settingsToAnalysisOptions` maps the UI settings to pipeline options |
| `colorAnalysis.js` | Extraction: load pixels (alpha-aware, resized), sample, k-means in CIELAB, count shares in CIELAB |
| `imageAnalyzerSupport.js` | Extraction helpers: sampling, `rgbToLab`, k-means wrapper, percentage counting |
| `colorUtils.js` | View-model helpers: group colours by parent (per image and across images), chart data; `calculateConfidence` re-exported from `color/confidence` |
| `imageService.js` | Upload an image to Spaces through the Netlify function |

Matching goes through `color/match.js`; nothing in `services/` ranks colours itself.
