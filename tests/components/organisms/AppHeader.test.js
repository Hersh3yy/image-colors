import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import AppHeader from '@/components/organisms/AppHeader.vue'

describe('AppHeader', () => {
  it('carries Training and Log out', async () => {
    const wrapper = mount(AppHeader)
    const buttons = wrapper.findAll('header button')
    expect(buttons.map((b) => b.text())).toEqual(['Training', 'Log out'])
    await buttons[0].trigger('click')
    await buttons[1].trigger('click')
    expect(wrapper.emitted('training')).toHaveLength(1)
    expect(wrapper.emitted('logout')).toHaveLength(1)
  })
})
