# image-colors-core

The colour core of Image Colors as its own package. It does two things, apart
or in one call:

- **extract** — pixels in, the dominant colours and their share of the surface out;
- **match** — a colour in, its parent colour (with distance and margin) and a
  reference name out.

Plain JavaScript. No Vue, no Nuxt, no network. Only one small entry point
needs a browser (to read an image file through a canvas). Everything it
matches against is handed in: the parent colours, the reference list, the
corrections.

## In five lines

```js
import { human32 } from 'image-colors-core'
import { analyzeBlob } from 'image-colors-core/browser'
import { myReferenceList } from './my-reference-list.js' // your own list of { pantone, name, hex }; optional

const result = await analyzeBlob(file, { parentSet: human32, referenceColors: myReferenceList }, { k: 8 })
// result.colors → [{ color: '#141E5A', percentage: 60, parent: { name: 'Navy', distance, margin, … }, pantone: { name, code, … } }, …]
```

Without a browser (Node, a worker), the same call on pixels:

```js
import { analyzePixels, human32 } from 'image-colors-core'
const result = await analyzePixels({ data, width, height }, { parentSet: human32 }, { k: 8, reproducibleRuns: true })
```

## Entry points

| Import | What is in it | Needs a browser |
|---|---|---|
| `image-colors-core` | everything below except the browser part | no |
| `image-colors-core/extract` | the extractor: `extractColors(pixels, options)` and its maths | no |
| `image-colors-core/match` | the matcher: Parent Colour Sets, Comparers, `matchColors`, `rematchImage`, naming, the evaluation harness | no |
| `image-colors-core/play` | the colour matching game's logic: `buildPlayPool`, `drawFromPool`, `playTiles` | no |
| `image-colors-core/browser` | `blobToPixels(file)` and `analyzeBlob(file, lists, settings)` | yes |

Import the part you use: a page that only extracts does not load the game.

The package ships no reference list. The Image Colors app keeps its own list of
2,310 Pantone-like colours in `services/referenceList.js` and hands it in. That
list stays out of the package because nobody recorded where it came from, so
it cannot be passed on to another project with a clear conscience.

## The extractor

```js
import { extractColors } from 'image-colors-core/extract'
const colours = await extractColors(pixels, { k: 13, sampleSize: 10000, maxIterations: 30, seed: 1 })
// [{ color: '#RRGGBB', percentage }] largest first; percentages add up to 100
```

`pixels` is RGBA image data `{ data, width, height }` (what a canvas gives; see-through
pixels are not counted) or a plain list `[[r, g, b], …]`. It runs k-means in
CIELAB on a sample, then counts every pixel against the centres it found. With
a `seed` the result is the same on every run; without one, runs differ slightly.

## The matcher

```js
import { createComparer, assignColor, matchColors, createParentSet, human32 } from 'image-colors-core/match'

const comparer = createComparer('deltaE2000', human32)
assignColor(comparer, '#C89628')   // { parentId: 'gold', distance: 10.0, margin: 0.2, alternatives: [top 3], problematic, reasons }

matchColors([{ color: '#C89628', percentage: 30 }], human32, { referenceColors })   // parent + reference name per colour
```

- **Parent Colour Set** — a versioned list of parent colours with stable ids:
  `createParentSet({ id, version, name, parents: [{ id?, name, hex }] })`. Two
  are built in: `human32` (what people mean by 32 colour names, from the xkcd
  survey, CC0) and `css32` (the old web colours). `deriveParentSet` makes one
  from a set of colours; `rematchImage` re-reads a stored result under another set.
- **Comparer** (Strategy) — ranks the parents for one colour. The package ships
  CIEDE2000 (`'deltaE2000'`). An app adds its own with
  `registerComparer({ id, label }, (parentSet, options) => ({ rank(hex) { … } }))`.
- **Learning from corrections** (Decorator) — pass
  `comparerOptions: { judgements: [{ hex, parentId }] }` and near-ties follow
  what a person said about nearby colours. It never overrides a clear match.
- **Reference list** — only for naming. Any list of `{ name, hex, pantone? }`
  works; `createReferenceIndex(list)` prepares one for repeated use. Without a
  list the `pantone` field of a match stays empty.
- **Names** — `colorName(hex)` gives what people call a colour ("dusty blue"),
  from the xkcd survey.
- **Evaluation** — `buildEvaluationReport({ parentSet, judgements, hexes })`
  says how often each Comparer agrees with people.

## The result of `analyzePixels` / `analyzeBlob`

```
{ colors: [{ color, percentage,
             pantone: { name, code, hex, distance, confidence },
             parent:  { id, name, hex, distance, confidence, margin, alternatives, problematic, reasons, decidedBy? } }],
  analysisSettings: { colorSpace, distanceMethod, sampleSize, k, maxImageSize, maxIterations,
                      maxParentDistance, minParentMargin, comparerId, learnFromCorrections, reproducibleRuns, seed },
  metadata: { problematicMatches, averageConfidence, parentSet: { id, version }, comparer: { id, version }, timestamp } }
```

This is the shape the apps show and VAMS stores. `test/golden.test.js` freezes
it: one made-up image, the exact expected result in `test/golden/expected.json`.
When a change to the result is meant, regenerate that file with
`UPDATE_GOLDEN=1 npm test --prefix packages/core` and review its diff like code.

## Tests

```bash
npm test --prefix packages/core     # this package alone, in plain Node
npx vitest run                    # from the repo root: the app and the package
```

Every fixture is made up; no painting and no client data is in this package.

## Versions, and who uses it

The package lives in this repository, in `packages/core`, and is `private`: it
is not published anywhere. The app depends on it as a local folder
(`"image-colors-core": "file:packages/core"`), which npm links into
`node_modules`. It is deliberately not an npm workspace: with `workspaces` in
the root `package.json`, `netlify dev` takes `packages/core` for the site
folder and every function fails.

- **`v1` and `V2`** each carry their own copy of `packages/core` on their
  branch. Package work happens in commits that touch only `packages/core/` and
  raise `version` in its `package.json`; a release gets a git tag
  `core-vX.Y.Z`. The other branch picks a release up with
  `git checkout core-vX.Y.Z -- packages/core`, then `npm install` and the
  tests, as one commit.
- **Outside this repository** (for example the demos on hiren.ninja):
  `npm pack` in `packages/core` makes one file,
  `image-colors-core-X.Y.Z.tgz`. Put it in the other project (for example under
  `vendor/`) and depend on it with
  `"image-colors-core": "file:vendor/image-colors-core-X.Y.Z.tgz"`. No registry
  is involved; a new version is a new file.
