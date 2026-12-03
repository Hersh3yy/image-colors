// analyze.js — the whole pipeline in one call: extract the dominant colours of
// an image, then match each to a parent colour and a reference name. This is
// the Facade the apps use; extraction (extract.js) and matching (match.js)
// stay usable on their own.
import { extractColors, DEFAULT_MAX_IMAGE_SIZE } from './extract.js';
import { matchColors } from './match.js';
import { DEFAULT_COMPARER_ID, isComparerId } from './comparers/index.js';

/**
 * Fixed facts of the pipeline, reported with every result so older UI and
 * saved presets that display them keep working. They are not settings.
 */
export const COLOR_SPACE = 'lab';
export const DISTANCE_METRIC = 'deltaE'; // CIEDE2000

/** Seed used when Analysis Settings ask for reproducible runs. */
export const REPRODUCIBLE_SEED = 20260906;

/**
 * Turn Analysis Settings (what the UI edits) into the options the pipeline
 * consumes. Pure, so it can be tested without an image: every slider the UI
 * shows must appear in the output, and `reproducibleRuns` becomes a seed.
 *
 * @param {Object} settings - Analysis Settings (see the app's useAnalysisSettings)
 * @returns {Object} - options for extractColors / matchColors
 */
export const settingsToAnalysisOptions = (settings = {}) => {
  const options = {
    sampleSize: settings.sampleSize ?? 10000,       // 1,000-100,000
    k: settings.k ?? 13,                            // 3-20
    maxImageSize: settings.maxImageSize ?? DEFAULT_MAX_IMAGE_SIZE, // 200-1600px
    maxIterations: settings.maxIterations ?? 30,    // 10-100
    maxParentDistance: settings.maxParentDistance ?? 15,   // ΔE₀₀, 5-30
    minParentMargin: settings.minParentMargin ?? 2,        // ΔE₀₀, 0-10
    // Which Comparer assigns a colour to a parent (comparers/); unknown ids fall back.
    comparerId: isComparerId(settings.comparerId) ? settings.comparerId : DEFAULT_COMPARER_ID,
    learnFromCorrections: Boolean(settings.learnFromCorrections),
  };
  if (settings.reproducibleRuns) options.seed = REPRODUCIBLE_SEED;
  return options;
};

/**
 * Extract and match in one call, on pixels: runs in Node, in a worker and in a
 * page alike. (From an image file in the browser: analyzeBlob, in
 * image-colors-core/browser.)
 *
 * @param {Object|Array} pixels  RGBA image data { data, width, height }, or [[r, g, b], ...]
 * @param {Object} [lists]       everything the match is made against — all handed in, none built in:
 * @param {Object|Array} [lists.parentSet]       a Parent Colour Set, or the legacy [{ name, hex }] list;
 *                                               without it colours are extracted and named, not grouped
 * @param {Array|Object} [lists.referenceColors] the list colours are named from ([{ name, hex, pantone? }]);
 *                                               without it the `pantone` field stays empty
 * @param {Array}  [lists.judgements]            corrections made against the set; used only when the
 *                                               settings say learnFromCorrections
 * @param {Object} [settings]    Analysis Settings: { k, sampleSize, maxIterations, maxImageSize, maxParentDistance,
 *                               minParentMargin, comparerId, learnFromCorrections, reproducibleRuns }
 * @param {Object} [runtime]     how to run, not what to compute: { yieldToUi, logger, now }
 * @returns {Promise<Object>}    a Processed Image result: { colors, analysisSettings, metadata }
 */
export const analyzePixels = async (pixels, lists = {}, settings = {}, runtime = {}) => {
  const { parentSet = [], referenceColors = null, judgements = [] } = lists || {};
  const { yieldToUi = false, logger = null, now = () => new Date() } = runtime || {};
  const options = settingsToAnalysisOptions(settings);

  // Step 1: the dominant colours and their shares (k-means in LAB).
  const analyzedColors = await extractColors(pixels, {
    k: options.k,
    sampleSize: options.sampleSize,
    maxIterations: options.maxIterations,
    seed: options.seed,
    yieldToUi,
    logger,
  });

  // Step 2: name each colour from the reference list and assign it to a parent
  // with the chosen Comparer. A match is problematic when it is further than
  // maxParentDistance from its parent or a near-tie (margin below
  // minParentMargin) — both in ΔE₀₀.
  const matched = matchColors(analyzedColors, parentSet || [], {
    referenceColors,
    comparerId: options.comparerId,
    comparerOptions: { judgements: options.learnFromCorrections ? judgements || [] : [] },
    problematic: { maxDistance: options.maxParentDistance, minMargin: options.minParentMargin },
  });

  // Step 3: the result, in the shape the apps show and VAMS stores.
  const result = {
    colors: matched.colors,
    analysisSettings: {
      colorSpace: COLOR_SPACE,
      distanceMethod: DISTANCE_METRIC,
      sampleSize: options.sampleSize,
      k: options.k,
      maxImageSize: options.maxImageSize,
      maxIterations: options.maxIterations,
      maxParentDistance: options.maxParentDistance,
      minParentMargin: options.minParentMargin,
      comparerId: options.comparerId,
      learnFromCorrections: options.learnFromCorrections,
      reproducibleRuns: options.seed !== undefined,
      seed: options.seed,
    },
    metadata: {
      problematicMatches: matched.problematicMatches,
      averageConfidence: matched.averageConfidence,
      parentSet: matched.parentSet,   // { id, version } of the Parent Colour Set used
      comparer: matched.comparer,     // { id, version } of the Comparer used
      timestamp: now().toISOString(),
    },
  };

  logger?.log('Image analysis complete', {
    totalColors: result.colors.length,
    problematicMatches: result.metadata.problematicMatches.length,
    averageConfidence: result.metadata.averageConfidence,
  });
  return result;
};
