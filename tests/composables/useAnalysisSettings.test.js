import { describe, it, expect, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import { useAnalysisSettings, defaultSettings } from '@/composables/useAnalysisSettings'
import { __resetNuxtState } from '#app'

const stored = () => JSON.parse(localStorage.getItem('image-analysis-settings'))

describe('useAnalysisSettings', () => {
  beforeEach(() => { localStorage.clear(); __resetNuxtState() })

  it('every caller shares one settings object, and a change made through one is stored', async () => {
    const a = useAnalysisSettings()
    const b = useAnalysisSettings()
    a.settings.value.k = 9
    await nextTick()
    expect(b.settings.value.k).toBe(9)
    expect(stored().k).toBe(9)
    a.settings.value.learnFromCorrections = true
    await nextTick()
    expect(stored().learnFromCorrections).toBe(true)
  })

  it('updateSettings validates, and applying the same settings again does not replace the object', async () => {
    const { settings, updateSettings } = useAnalysisSettings()
    expect(updateSettings({ k: 99, comparerId: 'nope' })).toBe(true)
    expect(settings.value).toMatchObject({ k: 20, comparerId: 'deltaE2000' })
    const before = settings.value
    updateSettings({ ...settings.value })
    updateSettings()
    expect(settings.value).toBe(before) // unchanged settings are not re-assigned: nothing downstream re-triggers
    await nextTick()
    expect(stored().k).toBe(20)
  })

  it('resetSettings goes back to the defaults and stores them', async () => {
    const { settings, resetSettings } = useAnalysisSettings()
    settings.value.k = 5
    resetSettings()
    await nextTick()
    expect(settings.value).toEqual(defaultSettings)
    expect(stored()).toEqual(defaultSettings)
  })
})
