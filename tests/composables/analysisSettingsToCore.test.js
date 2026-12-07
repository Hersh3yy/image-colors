import { describe, it, expect } from 'vitest'

// The contract between the app's Analysis Settings and the core's pipeline options.
import { settingsToAnalysisOptions, REPRODUCIBLE_SEED } from 'image-colors-core'
import { defaultSettings, validateSettingsRanges } from '@/composables/useAnalysisSettings'

describe('settingsToAnalysisOptions', () => {
  it('forwards every slider the UI exposes — none may be dropped on the way to the pipeline', () => {
    const settings = { sampleSize: 25000, k: 7, maxImageSize: 400, maxIterations: 55, maxParentDistance: 12, minParentMargin: 1.5, reproducibleRuns: false }
    const options = settingsToAnalysisOptions(settings)

    expect(options).toMatchObject({ sampleSize: 25000, k: 7, maxImageSize: 400, maxIterations: 55, maxParentDistance: 12, minParentMargin: 1.5, comparerId: 'deltaE2000', learnFromCorrections: false })
    expect(settingsToAnalysisOptions({ ...settings, learnFromCorrections: true }).learnFromCorrections).toBe(true)
    expect(settingsToAnalysisOptions({ ...settings, comparerId: 'oklab' }).comparerId).toBe('deltaE2000') // not registered in v1: the default
    expect(options.seed).toBeUndefined() // unseeded by default: run-to-run variation is wanted
  })

  it('turns reproducibleRuns into a fixed seed', () => {
    expect(settingsToAnalysisOptions({ ...defaultSettings, reproducibleRuns: true }).seed).toBe(REPRODUCIBLE_SEED)
  })

  it('accepts the defaults from useAnalysisSettings unchanged; v1 runs are repeatable by default', () => {
    const options = settingsToAnalysisOptions(defaultSettings)
    expect(options).toEqual({ sampleSize: 10000, k: 13, maxImageSize: 800, maxIterations: 30, maxParentDistance: 15, minParentMargin: 2, comparerId: 'deltaE2000', learnFromCorrections: false, seed: REPRODUCIBLE_SEED })
    expect(REPRODUCIBLE_SEED).toBe(20260906)
  })
})

describe('validateSettingsRanges', () => {
  it('clamps numbers, coerces the reproducible flag, and drops retired settings from old localStorage payloads', () => {
    const v = validateSettingsRanges({ sampleSize: 5, k: 99, maxImageSize: 10, maxIterations: 1000, maxParentDistance: 99, minParentMargin: -1,
      reproducibleRuns: 'yes', colorSpace: 'lab', distanceMethod: 'deltaE', confidenceThreshold: 20 })
    expect(v).toEqual({ sampleSize: 1000, k: 20, maxImageSize: 200, maxIterations: 100, maxParentDistance: 30, minParentMargin: 0, reproducibleRuns: true, comparerId: 'deltaE2000', learnFromCorrections: false })
    expect(validateSettingsRanges({ comparerId: 'deltaE2000+judgements' })).toMatchObject({ comparerId: 'deltaE2000', learnFromCorrections: true }) // the old comparer became the switch
    expect(validateSettingsRanges({ comparerId: 'gone' }).comparerId).toBe('deltaE2000')
    expect(validateSettingsRanges({ minParentMargin: 0 }).minParentMargin).toBe(0) // 0 is a value, not "unset"
  })
})
