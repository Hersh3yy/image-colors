import { describe, it, expect } from 'vitest'
import { planImageMigration } from '../../scripts/migrate-parent-sets.mjs'
import { human32 } from '@/color/parentSets/human32'

describe('planImageMigration', () => {
  it('re-assigns from the stored hexes, keeps the legacy parent, and writes only schema fields', () => {
    const content = {
      preset: ['p-1'],
      source_image_url: 'https://x/a.jpg',
      analysis_settings: { k: 13 },
      colors: [
        { color: '#826644', percentage: 60, pantone: { name: 'ermine', confidence: 90 }, parent: { name: 'Grey', hex: '#808080', distance: 18.2, confidence: 30 } },
        { color: '#F5F5F5', percentage: 40, pantone: { name: 'snow', confidence: 95 }, parent: { name: 'White', hex: '#FFFFFF', distance: 2.1, confidence: 90 } },
      ],
      strapi_leftover: 'ignored',
    }
    const plan = planImageMigration(content, human32)
    expect(Object.keys(plan.content).sort()).toEqual(['analysis_settings', 'average_confidence', 'colors', 'preset', 'problematic_count', 'source_image_url'])
    expect(plan.total).toBe(2)
    expect(plan.changed).toBe(1) // Grey -> Brown; White stays White
    expect(plan.content.colors[0].parent.name).toBe('Brown')
    expect(plan.content.colors[0].legacyParent.name).toBe('Grey')
    expect(plan.content.colors[1].legacyParent.name).toBe('White')
    expect(plan.content.problematic_count).toBe(1)
    expect(typeof plan.content.average_confidence).toBe('number')
  })
})
