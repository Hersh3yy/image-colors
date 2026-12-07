import { watch } from 'vue';
import { DEFAULT_COMPARER_ID, isComparerId } from 'image-colors-core';
import { useStoredState } from './useStoredState';

// Storage key for persisting settings
const STORAGE_KEY = 'image-analysis-settings';

/**
 * Default settings for image analysis.
 * Colour space (LAB) and distance metric (CIEDE2000) are fixed facts of the
 * pipeline, not settings, so they no longer live here.
 */
export const defaultSettings = {
  // Image Analysis Settings
  sampleSize: 10000,         // Number of pixels to sample from the image (1,000-100,000)
  k: 13,                     // Number of color clusters to find (3-20)
  maxImageSize: 800,         // Maximum image dimension for processing (200-1600px)
  maxIterations: 30,         // Maximum iterations for k-means clustering (10-100)
  reproducibleRuns: true,    // true: fixed seed, so the same image + settings give the same result
                             // (v1's stored analyses were all made this way, so a new one matches them)
                             // false: random start each run, results vary slightly

  // Problematic matches — both limits in ΔE₀₀ (CONTEXT.md "Problematic Match")
  maxParentDistance: 15,     // flag a colour further than this from its parent (5-30)
  minParentMargin: 2,        // flag a near-tie: runner-up parent closer than this (0-10)

  // Which metric assigns a colour to a parent colour (see color/comparers), and
  // whether it learns from the corrections made against the active parent set
  comparerId: DEFAULT_COMPARER_ID,
  learnFromCorrections: false,
};

const num = (value, fallback) => (typeof value === 'number' && !Number.isNaN(value) ? value : fallback);

/**
 * Validate numeric settings to ensure they are within acceptable ranges
 *
 * @param {Object} settings - Settings object to validate
 * @returns {Object} - Validated settings with constrained values
 */
export const validateSettingsRanges = (settings) => {
  const validated = { ...settings };

  // Image Analysis Settings
  validated.sampleSize = Math.max(1000, Math.min(100000, validated.sampleSize || defaultSettings.sampleSize));
  validated.k = Math.max(3, Math.min(20, validated.k || defaultSettings.k));
  validated.maxImageSize = Math.max(200, Math.min(1600, validated.maxImageSize || defaultSettings.maxImageSize));
  validated.maxIterations = Math.max(10, Math.min(100, validated.maxIterations || defaultSettings.maxIterations));
  validated.reproducibleRuns = Boolean(validated.reproducibleRuns);

  // Problematic-match limits
  validated.maxParentDistance = Math.max(5, Math.min(30, num(validated.maxParentDistance, defaultSettings.maxParentDistance)));
  validated.minParentMargin = Math.max(0, Math.min(10, num(validated.minParentMargin, defaultSettings.minParentMargin)));

  // The judgement-aware comparer became a switch: keep the choice of whoever had picked it
  if (validated.comparerId === 'deltaE2000+judgements') validated.learnFromCorrections = true;
  validated.learnFromCorrections = Boolean(validated.learnFromCorrections);
  // An unknown metric (renamed, removed, or a typo in an old payload) falls back to the default
  validated.comparerId = isComparerId(validated.comparerId) ? validated.comparerId : DEFAULT_COMPARER_ID;

  // Drop settings that no longer exist (older localStorage payloads carried them)
  delete validated.colorSpace;
  delete validated.distanceMethod;
  delete validated.confidenceThreshold;

  return validated;
};

/**
 * Composable for managing image analysis settings
 * Provides reactive settings state and methods to manage settings
 *
 * @returns {Object} - Settings state and management functions
 * @property {Object} settings - Reactive settings object
 * @property {Function} updateSettings - Update settings with validation
 * @property {Function} resetSettings - Reset to default settings
 */
export const useAnalysisSettings = () => {
  // One shared state for the whole app (app.vue and ImageControls each used to
  // own a separate copy, so a slider change in one never reached the other).
  // Stored settings are read in the browser, not during server rendering:
  // before, every page load came up with the defaults and wrote them back.
  const settings = useStoredState(
    'analysisSettings',
    STORAGE_KEY,
    () => ({ ...defaultSettings }),
    (stored) => (stored && typeof stored === 'object' ? validateSettingsRanges({ ...defaultSettings, ...stored }) : undefined)
  );

  /**
   * Update settings with validation
   * Can be called with no parameters to just validate/apply current settings
   *
   * @param {Object} newSettings - Optional settings to update
   * @returns {boolean} - Whether settings were successfully updated
   */
  const updateSettings = (newSettings = {}) => {
    try {
      const updatedSettings = Object.keys(newSettings).length > 0
        ? validateSettingsRanges({
            ...settings.value,
            ...newSettings
          })
        : validateSettingsRanges(settings.value);

      // Replace the shared object only when something actually changed, so a
      // caller that reacts to settings can never set off a loop by re-applying them.
      if (JSON.stringify(updatedSettings) !== JSON.stringify(settings.value)) {
        settings.value = { ...updatedSettings };
      }
      return true;
    } catch (error) {
      console.error('Failed to update settings:', error);
      return false;
    }
  };

  /**
   * Reset all settings to default values
   */
  const resetSettings = () => {
    settings.value = { ...defaultSettings };
    console.log('Settings reset to defaults');
  };

  // Single watcher for persisting settings
  watch(
    () => settings.value,
    (newSettings) => {
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(newSettings));
        } catch (error) {
          console.error('Failed to persist settings:', error);
        }
      }
    },
    { deep: true, immediate: true }
  );

  return {
    settings,
    updateSettings,
    resetSettings
  };
};
