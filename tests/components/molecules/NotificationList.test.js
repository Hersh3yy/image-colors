import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import NotificationList from '@/components/molecules/NotificationList.vue'
import { useNotifications } from '@/composables/useNotifications'
import { __resetNuxtState } from '#app'

describe('NotificationList', () => {
  beforeEach(() => __resetNuxtState())

  it('shows what any part of the app says, fixed on screen, and closes on the cross', async () => {
    const wrapper = mount(NotificationList)
    const { notify } = useNotifications()
    notify('Preset saved successfully')
    notify('Failed to save preset: "a.png" could not be uploaded', 'error')
    await wrapper.vm.$nextTick()

    const list = wrapper.get('[data-testid="notifications"]')
    expect(list.classes()).toContain('fixed')
    expect(list.attributes('aria-live')).toBe('polite')
    const items = wrapper.findAll('[data-type]')
    expect(items.map((i) => i.attributes('data-type'))).toEqual(['success', 'error'])
    expect(items[1].text()).toContain('could not be uploaded')

    await items[0].get('button').trigger('click')
    expect(wrapper.findAll('[data-type]')).toHaveLength(1)
  })
})
