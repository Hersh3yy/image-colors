// The package is reachable by its name, the way the apps import it, and each
// entry point carries what it says.
import { describe, it, expect } from 'vitest'

describe('image-colors-core entry points', () => {
  it('loads by name in plain Node', async () => {
    const core = await import('image-colors-core')
    expect(Object.keys(core).length).toBeGreaterThan(0)
  })

  it('/match is everything about matching', async () => {
    const match = await import('image-colors-core/match')
    for (const name of ['matchColors', 'createComparer', 'registerComparer', 'createParentSet', 'createReferenceIndex', 'rematchImage', 'buildEvaluationReport', 'human32'])
      expect(match[name], name).toBeDefined()
  })

  it('/reference-list is the default list, on its own: the main entry does not carry it', async () => {
    const { REFERENCE_COLORS, default: list } = await import('image-colors-core/reference-list')
    const core = await import('image-colors-core')
    expect(list).toBe(REFERENCE_COLORS)
    expect(REFERENCE_COLORS).toHaveLength(2310)
    expect(REFERENCE_COLORS.every((c) => c.pantone && c.name && /^[0-9a-f]{6}$/.test(c.hex))).toBe(true)
    expect(core.REFERENCE_COLORS).toBeUndefined()

    const index = core.createReferenceIndex(REFERENCE_COLORS)
    expect(index).toMatchObject({ size: 2310, skipped: 0 })
    expect(core.findClosestReferenceColor('#F3ECE0', index)).toMatchObject({ color: { name: 'egret', pantone: '11-0103' }, distance: 0 })
  })
})
