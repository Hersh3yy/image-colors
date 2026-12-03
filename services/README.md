# services/

App-side helpers around the colour core. The core itself — extraction
(k-means in CIELAB), matching (Parent Colour Sets, Comparers, Assignment),
naming, re-matching, the evaluation harness and the one-call Facade
`analyzeBlob` / `analyzePixels` — is the package `image-colors-core` in
`packages/core` (see its README). The app imports it by name, never by path.

| File | Role |
|---|---|
| `colorUtils.js` | View-model helpers: group colours by parent (per image and across images), chart data; `calculateConfidence` re-exported from the core's `confidenceFromDistance` |
| `imageService.js` | Upload an image to Spaces through the Netlify function |

Where the pipeline is called: `composables/useImageAnalysis.js` hands the core
an image file plus every list it matches against (the parent colours, the
reference list from `image-colors-core/reference-list`, the corrections).
Nothing in `services/` extracts or ranks colours itself.
