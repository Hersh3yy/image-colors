import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useNotifications, NOTIFICATION_DURATION } from '@/composables/useNotifications'
import { __resetNuxtState } from '#app'

describe('useNotifications', () => {
  beforeEach(() => {
    __resetNuxtState()
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('is one list for every caller', () => {
    const a = useNotifications()
    const b = useNotifications()
    a.notify('Preset saved')
    expect(b.notifications.value.map((n) => [n.message, n.type])).toEqual([['Preset saved', 'success']])
  })

  it('removes a message after its time, an error later than a success', () => {
    const { notify, notifications } = useNotifications()
    notify('Saved', 'success')
    notify('Could not upload "a.png"', 'error')
    vi.advanceTimersByTime(NOTIFICATION_DURATION.success)
    expect(notifications.value.map((n) => n.message)).toEqual(['Could not upload "a.png"'])
    vi.advanceTimersByTime(NOTIFICATION_DURATION.error)
    expect(notifications.value).toEqual([])
  })

  it('does not stack the same text, keeps at most four, and ignores an empty message', () => {
    const { notify, notifications } = useNotifications()
    notify('Saved')
    notify('Saved')
    expect(notifications.value).toHaveLength(1)
    expect(notify('   ')).toBeNull()
    ;['one', 'two', 'three', 'four'].forEach((text) => notify(text, 'info'))
    expect(notifications.value.map((n) => n.message)).toEqual(['one', 'two', 'three', 'four'])
  })

  it('treats an unknown type as a success and lets a person close a message', () => {
    const { notify, notifications, dismiss } = useNotifications()
    const id = notify('Hello', 'sparkly')
    expect(notifications.value[0].type).toBe('success')
    dismiss(id)
    expect(notifications.value).toEqual([])
  })
})
