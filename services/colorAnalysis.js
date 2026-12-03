// services/colorAnalysis.js — the browser side of extraction: turn an image
// file into pixels on a canvas, then hand them to the core's extractor.
import { extractColors, calculateAspectRatioFit, DEFAULT_MAX_IMAGE_SIZE } from 'image-colors-core/extract'

/**
 * Decode an image file and read its pixels, scaled so the longest side is
 * `maxImageSize` (proportions kept). This is the one step that needs a
 * browser: everything after it works on the plain pixels.
 *
 * @param {Blob} imageBlob
 * @param {Object} [options]  { maxImageSize } (default 800)
 * @returns {Promise<Object>} { data (RGBA, 4 per pixel), width, height, originalWidth, originalHeight }
 */
export const blobToPixels = async (imageBlob, { maxImageSize = DEFAULT_MAX_IMAGE_SIZE } = {}) => {
  const image = await createImageBitmap(imageBlob)
  try {
    const { width, height } = calculateAspectRatioFit(image.width, image.height, maxImageSize, maxImageSize)
    // A page has canvas elements; a worker has OffscreenCanvas.
    const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(1, 1)
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0, width, height)
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
    return {
      data: imageData.data,
      width: canvas.width,
      height: canvas.height,
      originalWidth: image.width,
      originalHeight: image.height,
    }
  } finally {
    image.close?.()
  }
}

/**
 * The dominant colours of an image file: decode it here, then let the core's
 * extractor (k-means in LAB) work on the pixels.
 *
 * @param {Blob} imageBlob
 * @param {Object} [options]  { sampleSize, k, maxImageSize, maxIterations, seed }
 * @returns {Promise<Array>} [{ color, percentage }] largest first
 */
export const getImageColors = async (imageBlob, options = {}) => {
  const { maxImageSize = DEFAULT_MAX_IMAGE_SIZE, sampleSize, k, maxIterations, seed } = options
  const pixels = await blobToPixels(imageBlob, { maxImageSize })
  // yieldToUi: counting a large image pauses between chunks so the page stays responsive.
  return extractColors(pixels, { sampleSize, k, maxIterations, seed, yieldToUi: true })
}
