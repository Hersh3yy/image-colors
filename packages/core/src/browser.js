// browser.js — the one part of the package that needs a browser: turning an
// image file into pixels on a canvas. Its own entry point
// (image-colors-core/browser), so everything else stays loadable in Node.
import { calculateAspectRatioFit, DEFAULT_MAX_IMAGE_SIZE } from './extract.js';
import { analyzePixels, settingsToAnalysisOptions } from './analyze.js';

/**
 * Decode an image file and read its pixels, scaled so the longest side is
 * `maxImageSize` (proportions kept). Works in a page (canvas element) and in a
 * worker (OffscreenCanvas).
 *
 * @param {Blob} imageBlob  a File or Blob of an image the browser can decode
 * @param {Object} [options]  { maxImageSize } (default 800)
 * @returns {Promise<Object>} { data (RGBA, 4 per pixel), width, height, originalWidth, originalHeight }
 */
export const blobToPixels = async (imageBlob, { maxImageSize = DEFAULT_MAX_IMAGE_SIZE } = {}) => {
  const image = await createImageBitmap(imageBlob);
  try {
    const { width, height } = calculateAspectRatioFit(image.width, image.height, maxImageSize, maxImageSize);
    const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(1, 1);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return {
      data: imageData.data,
      width: canvas.width,
      height: canvas.height,
      originalWidth: image.width,
      originalHeight: image.height,
    };
  } finally {
    image.close?.();
  }
};

/**
 * Extract and match in one call, from an image file: decode it, then
 * analyzePixels. Counting pauses between chunks so the page stays responsive.
 *
 * @param {Blob} imageBlob
 * @param {Object} [lists]     { parentSet, referenceColors, judgements } — see analyzePixels
 * @param {Object} [settings]  Analysis Settings; `maxImageSize` is applied here, while decoding
 * @param {Object} [runtime]   { yieldToUi (default true here), logger, now }
 * @returns {Promise<Object>}  a Processed Image result: { colors, analysisSettings, metadata }
 */
export const analyzeBlob = async (imageBlob, lists = {}, settings = {}, runtime = {}) => {
  const { maxImageSize } = settingsToAnalysisOptions(settings);
  const pixels = await blobToPixels(imageBlob, { maxImageSize });
  return analyzePixels(pixels, lists, settings, { yieldToUi: true, ...runtime });
};
