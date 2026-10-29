import { describe, it, expect } from 'vitest'
import chroma from 'chroma-js'
import { normalizeHex, isValidColor, hexToLab, hexToOklab, labToHex, deltaE2000, oklabDistance } from '@/color/space'

describe('color/space', () => {
  it('normalises hex to upper-case six digits and rejects garbage', () => {
    expect(normalizeHex('#fff')).toBe('#FFFFFF')
    expect(normalizeHex('rgb(255,0,0)')).toBe('#FF0000')
    expect(isValidColor('#12345G')).toBe(false)
    expect(() => normalizeHex('not a colour')).toThrow()
  })

  it('converts to Lab and OKLab and back', () => {
    expect(hexToLab('#FFFFFF')[0]).toBeCloseTo(100, 0)
    expect(hexToLab('#000000')[0]).toBeCloseTo(0, 0)
    expect(hexToOklab('#FFFFFF')[0]).toBeCloseTo(1, 2)
    expect(labToHex(hexToLab('#3A7BD5'))).toBe('#3A7BD5')
  })

  it('ΔE₀₀ is chroma.deltaE (CIEDE2000), symmetric, zero for identical colours', () => {
    expect(deltaE2000('#FF0000', '#FF0000')).toBe(0)
    expect(deltaE2000('#FF0000', '#00FF00')).toBeCloseTo(chroma.deltaE('#FF0000', '#00FF00'), 10)
    expect(deltaE2000('#123456', '#654321')).toBeCloseTo(deltaE2000('#654321', '#123456'), 10)
  })

  it('OKLab distance is scaled so black→white is 100', () => {
    expect(oklabDistance('#000000', '#FFFFFF')).toBeCloseTo(100, 0)
    expect(oklabDistance('#808080', '#808080')).toBe(0)
  })
})
