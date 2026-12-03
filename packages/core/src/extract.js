// extract.js — the image colour extractor: pixels in, dominant colours with
// their share of the surface out. k-means in CIELAB over a sample of the
// pixels, then every pixel is counted against the centres k-means found.
//
// Pure: it never touches an image file or a canvas. Turning a file into
// pixels is the browser entry's job (image-colors-core/browser), so this runs
// the same in Node, in a worker and in a page.
import { kmeans } from 'ml-kmeans';
import chroma from 'chroma-js';

/** Longest side an image is scaled to before its pixels are read (the decoder's default). */
export const DEFAULT_MAX_IMAGE_SIZE = 800;

/** The defaults of extractColors: the same numbers the Analysis Settings start from. */
export const DEFAULT_EXTRACT_OPTIONS = Object.freeze({
  k: 13,               // how many colours to look for
  sampleSize: 10000,   // how many pixels k-means sees
  maxIterations: 30,
  alphaThreshold: 25,  // pixels with alpha at or below this (0-255) are see-through and do not count
});

const COUNT_CHUNK = 100000;

/**
 * Every n-th pixel, so that about `sampleSize` are left. Regular steps, not
 * random picks: the same pixels give the same sample.
 */
export const samplePixels = (pixels, sampleSize) => {
  const sampledPixels = [];
  const step = Math.max(1, Math.floor(pixels.length / sampleSize));
  for (let i = 0; i < pixels.length; i += step) sampledPixels.push(pixels[i]);
  return sampledPixels;
};

/**
 * sRGB (0-255) -> CIELAB (D65), same constants chroma-js uses.
 * A plain function, not a chroma object, so it is cheap enough to run on
 * every pixel of an image (hundreds of thousands of calls).
 *
 * @param {Array} rgb - [r, g, b] in 0-255
 * @returns {Array} - [L, a, b]
 */
const LAB_XN = 0.950470, LAB_YN = 1, LAB_ZN = 1.088830;
const LAB_T0 = 0.137931034, LAB_T2 = 0.12841855, LAB_T3 = 0.008856452;
const srgbToLinear = (c) => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const labF = (t) => (t > LAB_T3 ? Math.cbrt(t) : t / LAB_T2 + LAB_T0);

export const rgbToLab = ([r, g, b]) => {
  const rl = srgbToLinear(r), gl = srgbToLinear(g), bl = srgbToLinear(b);
  const x = labF((0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl) / LAB_XN);
  const y = labF((0.2126729 * rl + 0.7151522 * gl + 0.0721750 * bl) / LAB_YN);
  const z = labF((0.0193339 * rl + 0.1191920 * gl + 0.9503041 * bl) / LAB_ZN);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};

/**
 * Index of the LAB centroid nearest to an RGB pixel.
 * Uses squared Euclidean distance in LAB - the same metric k-means clustered
 * with - so the percentages describe the clusters that were actually found.
 *
 * @param {Array} pixel - [r, g, b]
 * @param {Array} centroidsLab - centroids in LAB
 * @returns {Number} - index into centroidsLab
 */
export const closestCentroidIndexLab = (pixel, centroidsLab) => {
  const [L, a, b] = rgbToLab(pixel);
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < centroidsLab.length; i++) {
    const c = centroidsLab[i];
    const d = (L - c[0]) ** 2 + (a - c[1]) ** 2 + (b - c[2]) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
};

/**
 * k-means on pixels, in LAB: the most representative colours of the sample.
 *
 * @param {Array} pixels - [[r, g, b], ...]
 * @param {Object} [options] - { k, maxIterations, tolerance, seed }; without a seed every run starts differently
 * @returns {Object} - the ml-kmeans result, with `centroids` in RGB (for display) and `centroidsLab` (for counting)
 */
export const performKMeans = (pixels, options = {}) => {
  const {
    k = DEFAULT_EXTRACT_OPTIONS.k,
    maxIterations = DEFAULT_EXTRACT_OPTIONS.maxIterations,
    tolerance = 1e-6,
    seed, // undefined -> random start (run-to-run variation is expected and wanted)
  } = options;

  const kmeansResult = kmeans(pixels.map(rgbToLab), k, {
    maxIterations,
    tolerance,
    initialization: 'kmeans++', // better initial centroids
    ...(seed !== undefined ? { seed } : {}),
  });

  // Keep the LAB centroids: pixel counting must use the same space k-means did.
  kmeansResult.centroidsLab = kmeansResult.centroids;
  // RGB centroids are for display (hex swatches).
  kmeansResult.centroids = kmeansResult.centroids.map((centroid) => chroma.lab(...centroid).rgb());
  return kmeansResult;
};

/**
 * How much of the image each centroid covers.
 *
 * @param {Array} pixels - all pixels, [[r, g, b], ...]
 * @param {Array} centroids - RGB centroids from performKMeans
 * @param {Function} findClosestCentroidIndex - (pixel) -> index of its centroid
 * @param {Object} [options]
 * @param {boolean} [options.yieldToUi]  pause between chunks so a page stays responsive (off by default:
 *                                       in Node or a worker there is nothing to keep responsive)
 * @returns {Promise<Array>} - [{ color: hex, percentage }]
 */
export const calculateColorPercentages = async (pixels, centroids, findClosestCentroidIndex, { yieldToUi = false } = {}) => {
  const labelCounts = new Array(centroids.length).fill(0);

  for (let i = 0; i < pixels.length; i += COUNT_CHUNK) {
    if (yieldToUi && i > 0) await new Promise((resolve) => setTimeout(resolve, 0));
    const end = Math.min(i + COUNT_CHUNK, pixels.length);
    for (let p = i; p < end; p++) labelCounts[findClosestCentroidIndex(pixels[p], centroids)]++;
  }

  return centroids.map((centroid, i) => {
    const [r, g, b] = centroid.map(Math.round);
    return {
      color: chroma(r, g, b).hex().toUpperCase(),
      percentage: (labelCounts[i] / pixels.length) * 100,
    };
  });
};

/** The size that fits inside the given bounds with the proportions kept. */
export const calculateAspectRatioFit = (srcWidth, srcHeight, maxWidth, maxHeight) => {
  const ratio = Math.min(maxWidth / srcWidth, maxHeight / srcHeight);
  return { width: srcWidth * ratio, height: srcHeight * ratio };
};

/**
 * RGBA image data -> the opaque pixels as [[r, g, b], ...]. See-through pixels
 * (alpha at or below the threshold) are left out, so a cut-out painting is
 * measured on its own surface, not on its empty background.
 *
 * @param {Object} imageData  { data: Uint8ClampedArray | number[] (RGBA, 4 per pixel), width, height }
 * @returns {{ pixels: Array, transparentPixels: number, opaquePixels: number }}
 */
export const opaquePixelsFromRgba = ({ data }, { alphaThreshold = DEFAULT_EXTRACT_OPTIONS.alphaThreshold } = {}) => {
  const pixels = [];
  let transparentPixels = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] > alphaThreshold) pixels.push([data[i], data[i + 1], data[i + 2]]);
    else transparentPixels++;
  }
  return { pixels, transparentPixels, opaquePixels: pixels.length };
};

const isRgbaImage = (input) => Boolean(input && !Array.isArray(input) && input.data && typeof input.data.length === 'number');

/**
 * The extractor in one call: the dominant colours of an image and the share of
 * its surface each one covers.
 *
 * @param {Object|Array} image  RGBA image data { data, width, height } (what a canvas gives),
 *                              or the pixels as [[r, g, b], ...]
 * @param {Object} [options]
 * @param {number} [options.k]              how many colours to look for (default 13)
 * @param {number} [options.sampleSize]     how many pixels k-means sees (default 10,000)
 * @param {number} [options.maxIterations]  default 30
 * @param {number} [options.seed]           give one for the same result on every run; without it runs differ slightly
 * @param {number} [options.alphaThreshold] for RGBA input: alpha at or below this does not count (default 25)
 * @param {boolean} [options.yieldToUi]     pause while counting so a page stays responsive (default false)
 * @param {Object} [options.logger]         { log(message, details) } to follow along; silent by default
 * @returns {Promise<Array>} [{ color: '#RRGGBB', percentage }] largest first; percentages add up to 100
 */
export const extractColors = async (image, options = {}) => {
  const {
    k = DEFAULT_EXTRACT_OPTIONS.k,
    sampleSize = DEFAULT_EXTRACT_OPTIONS.sampleSize,
    maxIterations = DEFAULT_EXTRACT_OPTIONS.maxIterations,
    alphaThreshold = DEFAULT_EXTRACT_OPTIONS.alphaThreshold,
    seed,
    yieldToUi = false,
    logger = null,
  } = options;

  const pixels = isRgbaImage(image) ? opaquePixelsFromRgba(image, { alphaThreshold }).pixels : image || [];
  if (!pixels.length) {
    logger?.log('No opaque pixels in the image');
    return [];
  }

  const sampled = samplePixels(pixels, Math.min(sampleSize, pixels.length));
  // k-means cannot find more groups than there are samples.
  const clusters = Math.max(1, Math.min(k, sampled.length));
  const { centroids, centroidsLab, iterations } = performKMeans(sampled, { k: clusters, maxIterations, seed });
  logger?.log('k-means done', { pixels: pixels.length, sampled: sampled.length, k: clusters, iterations, seeded: seed !== undefined });

  // Every pixel is assigned in LAB against the LAB centroids k-means found —
  // counting in RGB against RGB-converted centroids gave a different partition.
  const colors = await calculateColorPercentages(pixels, centroids, (pixel) => closestCentroidIndexLab(pixel, centroidsLab), { yieldToUi });

  return colors
    .map(({ color, percentage }) => ({ color, percentage: Number(percentage.toFixed(2)) }))
    .filter((c) => c.percentage > 0)
    .sort((a, b) => b.percentage - a.percentage);
};
