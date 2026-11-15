import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import AppHeader from '@/components/organisms/AppHeader.vue'

describe('AppHeader', () => {
  it('carries the two actions that open play mode and the evaluation', async () => {
    const wrapper = mount(AppHeader)
    const buttons = wrapper.findAll('header button')
    expect(buttons.map((b) => b.text())).toEqual(['Sort colours', 'Evaluation', 'Log out'])
    await buttons[0].trigger('click')
    await buttons[1].trigger('click')
    await buttons[2].trigger('click')
    expect(wrapper.emitted('play')).toHaveLength(1)
    expect(wrapper.emitted('evaluate')).toHaveLength(1)
    expect(wrapper.emitted('logout')).toHaveLength(1)
  })

  it('still shows a notification when asked', async () => {
    const wrapper = mount(AppHeader)
    wrapper.vm.showNotification('Saved', 'success')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Saved')
  })
})
