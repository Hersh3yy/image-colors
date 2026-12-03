import { describe, it, expect } from 'vitest'
import chroma from 'chroma-js'
import {
  rgbToLab,
  closestCentroidIndexLab,
  performKMeans,
  calculateColorPercentages,
  samplePixels,
  opaquePixelsFromRgba,
  extractColors,
} from 'image-colors-core/extract'

const euclideanDistance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) // plain RGB distance, for contrast

// Deterministic pseudo-random pixels so tests don't depend on Math.random
const lcg = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296
const noisyPixels = (base, n, spread, rnd) =>
  Array.from({ length: n }, () => base.map((c) => Math.max(0, Math.min(255, Math.round(c + (rnd() - 0.5) * spread)))))

describe('rgbToLab', () => {
  it('agrees with chroma-js within rounding tolerance', () => {
    for (const rgb of [[0, 0, 0], [255, 255, 255], [255, 0, 0], [0, 0, 128], [64, 64, 64], [43, 63, 158], [233, 196, 106]]) {
      const ours = rgbToLab(rgb)
      const ref = chroma(...rgb).lab()
      ours.forEach((v, i) => expect(Math.abs(v - ref[i]), `${rgb} channel ${i}`).toBeLessThan(0.05))
    }
  })
})

describe('closestCentroidIndexLab', () => {
  it('assigns by perceptual (LAB) distance, not by RGB distance', () => {
    // Navy is closer to dark grey in RGB (Δ≈111 vs 127) but closer to blue in LAB (ΔE76 ≈57 vs 82).
    const navy = [0, 0, 128]
    const centroidsRgb = [[64, 64, 64], [0, 0, 255]]
    const centroidsLab = centroidsRgb.map(rgbToLab)

    expect(euclideanDistance(navy, centroidsRgb[0])).toBeLessThan(euclideanDistance(navy, centroidsRgb[1])) // RGB says grey
    expect(closestCentroidIndexLab(navy, centroidsLab)).toBe(1) // LAB says blue
  })
})

describe('performKMeans', () => {
  it('returns LAB centroids alongside RGB centroids, and per-sample labels', () => {
    const rnd = lcg(7)
    const pixels = [...noisyPixels([220, 30, 30], 60, 20, rnd), ...noisyPixels([30, 30, 220], 40, 20, rnd)]
    const result = performKMeans(pixels, { k: 2, seed: 1 })

    expect(result.centroids).toHaveLength(2)
    expect(result.centroidsLab).toHaveLength(2)
    expect(result.clusters).toHaveLength(pixels.length)
    // RGB centroids are the LAB centroids converted back — they must describe the same colours
    result.centroids.forEach((rgb, i) => {
      const back = rgbToLab(rgb)
      back.forEach((v, ch) => expect(Math.abs(v - result.centroidsLab[i][ch])).toBeLessThan(1.5))
    })
  })

  it('is reproducible when a seed is given', () => {
    const rnd = lcg(11)
    const pixels = [...noisyPixels([200, 180, 40], 50, 40, rnd), ...noisyPixels([20, 90, 60], 50, 40, rnd), ...noisyPixels([120, 120, 120], 50, 40, rnd)]
    const a = performKMeans(pixels, { k: 3, seed: 42 })
    const b = performKMeans(pixels, { k: 3, seed: 42 })
    expect(a.centroidsLab).toEqual(b.centroidsLab)
    expect(a.clusters).toEqual(b.clusters)
  })
})

describe('calculateColorPercentages', () => {
  it('counts every pixel in LAB against the same centroids k-means produced; percentages sum to 100', async () => {
    const pixels = [...Array(700).fill([255, 0, 0]), ...Array(300).fill([0, 0, 255])]
    const { centroids, centroidsLab } = performKMeans(pixels, { k: 2, seed: 3 })

    const colors = await calculateColorPercentages(pixels, centroids, (pixel) => closestCentroidIndexLab(pixel, centroidsLab))

    const total = colors.reduce((s, c) => s + c.percentage, 0)
    expect(total).toBeCloseTo(100, 6)
    const byHex = Object.fromEntries(colors.map((c) => [c.color, c.percentage]))
    expect(byHex['#FF0000']).toBeCloseTo(70, 6)
    expect(byHex['#0000FF']).toBeCloseTo(30, 6)
  })

  it('gives the same shares whether or not it pauses for the page between chunks', async () => {
    const pixels = [...Array(700).fill([255, 0, 0]), ...Array(300).fill([0, 0, 255])]
    const { centroids, centroidsLab } = performKMeans(pixels, { k: 2, seed: 3 })
    const find = (pixel) => closestCentroidIndexLab(pixel, centroidsLab)
    expect(await calculateColorPercentages(pixels, centroids, find, { yieldToUi: true }))
      .toEqual(await calculateColorPercentages(pixels, centroids, find))
  })
})

// The synthetic "painting" of the 2026-11-06 probe: 60 % navy, 30 % ochre, 10 % off-white.
const PAINTING = [['#141E5A', 600], ['#C89628', 300], ['#F5F5F0', 100]]
const paintingPixels = () => PAINTING.flatMap(([hex, n]) => Array(n).fill(chroma(hex).rgb()))
const rgba = (pixels, alpha = 255) => ({ data: Uint8ClampedArray.from(pixels.flatMap((p) => [...p, alpha])), width: pixels.length, height: 1 })

describe('opaquePixelsFromRgba', () => {
  it('reads RGBA data into [r, g, b] pixels and leaves see-through pixels out', () => {
    const data = Uint8ClampedArray.from([255, 0, 0, 255, /**/ 0, 255, 0, 25, /**/ 0, 0, 255, 26, /**/ 9, 9, 9, 0])
    expect(opaquePixelsFromRgba({ data, width: 4, height: 1 })).toEqual({ pixels: [[255, 0, 0], [0, 0, 255]], transparentPixels: 2, opaquePixels: 2 })
    expect(opaquePixelsFromRgba({ data, width: 4, height: 1 }, { alphaThreshold: 0 }).opaquePixels).toBe(3)
  })
})

describe('samplePixels', () => {
  it('takes pixels at regular steps, so the same image gives the same sample', () => {
    const pixels = Array.from({ length: 1000 }, (_, i) => [i % 256, 0, 0])
    expect(samplePixels(pixels, 100)).toHaveLength(100)
    expect(samplePixels(pixels, 100)[1]).toEqual(pixels[10])
    expect(samplePixels(pixels, 5000)).toHaveLength(1000) // never more than there are
  })
})

describe('extractColors', () => {
  it('gives back the colours of the synthetic painting with their shares, largest first', async () => {
    const colors = await extractColors(paintingPixels(), { k: 3, seed: 20260906 })
    expect(colors).toEqual([
      { color: '#141E5A', percentage: 60 },
      { color: '#C89628', percentage: 30 },
      { color: '#F5F5F0', percentage: 10 },
    ])
  })

  it('takes RGBA image data as a canvas gives it, and does not count see-through pixels', async () => {
    const opaque = rgba(paintingPixels())
    const withHole = { data: Uint8ClampedArray.from([...opaque.data, ...Array(500).fill([255, 0, 255, 0]).flat()]), width: 1500, height: 1 }
    const expected = await extractColors(paintingPixels(), { k: 3, seed: 1 })
    expect(await extractColors(opaque, { k: 3, seed: 1 })).toEqual(expected)
    expect(await extractColors(withHole, { k: 3, seed: 1 })).toEqual(expected) // the hole is not a colour
  })

  it('is the same on every run with a seed, sums to 100, and reports what it does to a logger when given one', async () => {
    const rnd = lcg(5)
    const pixels = [...noisyPixels([200, 40, 40], 400, 60, rnd), ...noisyPixels([40, 60, 200], 400, 60, rnd), ...noisyPixels([230, 220, 200], 200, 30, rnd)]
    const messages = []
    const a = await extractColors(pixels, { k: 5, seed: 7, logger: { log: (message) => messages.push(message) } })
    const b = await extractColors(pixels, { k: 5, seed: 7 })
    expect(a).toEqual(b)
    expect(a.reduce((sum, c) => sum + c.percentage, 0)).toBeCloseTo(100, 1)
    expect(a.every((c, i) => i === 0 || c.percentage <= a[i - 1].percentage)).toBe(true)
    expect(messages).toEqual(['k-means done'])
  })

  it('an image without opaque pixels has no colours, and a tiny one does not ask k-means for more groups than pixels', async () => {
    expect(await extractColors([])).toEqual([])
    expect(await extractColors(rgba([[10, 20, 30]], 0))).toEqual([])
    expect(await extractColors([[255, 0, 0], [0, 0, 255]], { k: 13, seed: 1 })).toHaveLength(2)
  })
})
