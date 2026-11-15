import { describe, it, expect } from 'vitest'
import { rematchImage, rematchImages, isLegacyParent } from '@/color/rematch'
import { nearestSurveyName, createSurveyNamer, colorName } from '@/color/names'
import { deriveParentSet } from '@/color/parentSet'
import { human32 } from '@/color/parentSets/human32'
import { css32 } from '@/color/parentSets/css32'

const legacyImage = {
  name: 'painting.jpg',
  colors: [
    { color: '#826644', percentage: 60, pantone: { name: 'ermine', confidence: 90 }, parent: { name: 'Gray', hex: '#808080', distance: 18.2, confidence: 30 } },
    { color: '#F5F5F5', percentage: 40, pantone: { name: 'snow', confidence: 95 }, parent: { name: 'White', hex: '#FFFFFF', distance: 2.1, confidence: 90 } },
  ],
  metadata: { problematicMatches: [], averageConfidence: 76, timestamp: 't0' },
}

describe('rematchImage', () => {
  it('re-assigns every colour from its stored hex, keeps the pre-v2 parent as legacyParent, and stamps the set', () => {
    const out = rematchImage(legacyImage, human32, { problematic: { maxDistance: 15, minMargin: 2 } })
    expect(out).not.toBe(legacyImage)
    expect(legacyImage.colors[0].parent.id).toBeUndefined() // input untouched
    expect(out.colors[0].parent.id).toBeTypeOf('string')
    expect(out.colors[0].legacyParent).toEqual(legacyImage.colors[0].parent)
    expect(out.colors[1].parent).toMatchObject({ id: 'white', name: 'White' })
    expect(out.metadata.parentSet).toEqual({ id: 'human-32', version: 1 })
    expect(out.metadata.comparer).toEqual({ id: 'deltaE2000', version: 1 })
    expect(out.metadata.timestamp).toBe('t0')
    expect(out.metadata.problematicMatches.map((c) => c.color)).toContain('#826644') // still far from everything
    expect(typeof out.metadata.averageConfidence).toBe('number')
  })

  it('re-matches learning from corrections when it is given some', () => {
    const out = rematchImage(legacyImage, human32, { comparerOptions: { judgements: [{ hex: '#826644', parentId: 'olive' }] } })
    expect(out.metadata.comparer).toEqual({ id: 'deltaE2000+corrections', version: 1 })
  })

  it('re-matching twice keeps the original legacyParent', () => {
    const once = rematchImage(legacyImage, human32)
    const twice = rematchImage(once, css32)
    expect(twice.colors[0].legacyParent).toEqual(legacyImage.colors[0].parent)
    expect(twice.metadata.parentSet).toEqual({ id: 'css-32', version: 0 })
    expect(rematchImages([legacyImage], css32)).toHaveLength(1)
  })

  it('leaves a person\'s correction alone while the chosen parent is still in the set, and redoes it when it is gone', () => {
    const corrected = { ...legacyImage, colors: [{ color: '#826644', percentage: 100, pantone: { confidence: 90 }, parent: { id: 'olive', name: 'Olive', hex: '#6E750E', distance: 20, confidence: 10, corrected: true } }] }
    const kept = rematchImage(corrected, human32)
    expect(kept.colors[0].parent).toMatchObject({ id: 'olive', corrected: true })
    const elsewhere = rematchImage(corrected, css32) // css-32 has an Olive too, but a different colour: not the parent the person chose
    expect(elsewhere.colors[0].parent.corrected).toBeUndefined()
    expect(elsewhere.colors[0].parent.id).toBeTypeOf('string')
  })

  it('recognises a legacy parent by the missing id', () => {
    expect(isLegacyParent({ name: 'Gray', hex: '#808080' })).toBe(true)
    expect(isLegacyParent({ id: 'gray', name: 'Gray' })).toBe(false)
    expect(isLegacyParent(null)).toBe(false)
  })
})

describe('survey names', () => {
  it('names a colour from the survey', () => {
    expect(nearestSurveyName('#FFFFFF').name).toBe('white')
    expect(nearestSurveyName('#000000').distance).toBe(0)
  })

  it('colorName gives the survey name for a colour, the same every time', () => {
    expect(colorName('#ffffff')).toBe('white')
    expect(colorName('#FFFFFF')).toBe('white')
    expect(colorName('#5A98C2')).toBe(nearestSurveyName('#5A98C2').name)
    expect(colorName(null)).toBe('colour')
  })

  it('a namer gives title-cased, unique names within one derived set', () => {
    const namer = createSurveyNamer()
    expect(namer('#FFFFFF')).toBe('White')
    expect(namer('#FFFFFF')).toBe('White 2')
    const swatches = [...Array(10).fill({ hex: '#202020', share: 5 }), ...Array(10).fill({ hex: '#E0E0E0', share: 5 })]
    const set = deriveParentSet({ swatches, k: 2, namer: createSurveyNamer(), id: 'd' })
    expect(new Set(set.parents.map((p) => p.name)).size).toBe(2)
  })
})
