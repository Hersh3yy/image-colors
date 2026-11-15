import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ParentColorGroups from '@/components/molecules/ParentColorGroups.vue'

const colors = [
  { color: '#826644', percentage: 40, parent: { id: 'brown', name: 'Brown', hex: '#653700' } },
  { color: '#5A3A1A', percentage: 20, parent: { id: 'brown', name: 'Brown', hex: '#653700' } },
  { color: '#5A98C2', percentage: 30, parent: { id: 'sky-blue', name: 'Sky Blue', hex: '#75BBFD' } },
  { color: '#EEEEEE', percentage: 10, parent: { name: 'White', hex: '#FFFFFF' } }, // pre-v2: no id, grouped by name
]

describe('ParentColorGroups', () => {
  it('groups the colours under their parent colour, largest first, and a click asks to correct that colour', async () => {
    const wrapper = mount(ParentColorGroups, { props: { colors }, global: { stubs: { MoleculesInfoTooltip: true, AtomsColorSwatch: true } } })
    const groups = wrapper.findAll('[data-testid="parent-group"]')
    expect(groups.map((g) => g.find('h5').text())).toEqual(['Brown', 'Sky Blue', 'White'])
    expect(groups[0].text()).toContain('60%')
    const swatches = groups[0].findAll('button')
    expect(swatches).toHaveLength(2)
    expect(swatches[0].attributes('title')).toMatch(/40\.0% — click to correct/)
    await swatches[0].trigger('click')
    expect(wrapper.emitted('feedback')[0][0].color).toBe('#826644')
  })

  it('compact mode shows at most three swatches per parent and nothing clickable', () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ color: `#00000${i}`, percentage: 20, parent: { id: 'black', name: 'Black', hex: '#000000' } }))
    const wrapper = mount(ParentColorGroups, { props: { colors: many, compact: true }, global: { stubs: { AtomsColorSwatch: true } } })
    expect(wrapper.findAll('button')).toHaveLength(0)
    expect(wrapper.text()).toContain('+2')
  })
})
