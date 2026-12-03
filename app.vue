<!--
  App.vue - Simplified Main Application Entry Point
  
  This is the root component that orchestrates the image color analysis application.
  It now uses atomic design principles and composables for better organization.
  
  Main Features:
  - Image analysis and color extraction
  - Color matching with parent colors
  - User feedback collection system
  - Preset management
  - Knowledge base integration
-->

<template>
  <div v-if="auth.authenticated === null" class="min-h-screen bg-gray-100"></div>
  <OrganismsLoginScreen v-else-if="!auth.authenticated" />
  <div v-else class="min-h-screen bg-gray-100">
    <!-- Header -->
    <OrganismsAppHeader @training="showEvaluation = true" @logout="logout" />

    <!-- Messages to the user: one list, always on screen -->
    <MoleculesNotificationList />
    
    <!-- Status Bar -->
    <MoleculesAppStatus 
      :analysis-status="analysisStatus" 
      :preset-status="presetStatus" 
    />

    <!-- Main Content -->
    <main class="container mx-auto px-4 py-8">
      <!-- Overall Analysis Overview -->
      <OrganismsOverallAnalysis 
        v-if="shouldShowOverallAnalysis"
        :images="currentImages" 
        class="mt-8" 
      />

      <!-- Active Preset Display -->
      <OrganismsActivePreset 
        v-if="activePreset"
        :preset="activePreset" 
        :images="activePresetImages" 
        :parent-colors="parentColors"
        @reanalyze="handleReanalysis" 
        @deleteImage="handleDeleteImage"
        @selectImage="colorFeedback.handleSelectImage"
        @feedback="(colorMatch) => colorFeedback.handleColorFeedback(colorMatch, feedbackManagerRef)" 
        class="mt-8"
      />

      <!-- Processed Images Display -->
      <div v-else-if="processedImages.length" class="mt-8 space-y-4">
        <OrganismsImageAnalysisResult 
          v-for="(image, index) in processedImages" 
          :key="index" 
          :id="`image-result-${index}`"
          :image="image" 
          :parent-colors="parentColors" 
          @reanalyze="(img) => handleReanalysis(img, index)" 
          @delete="handleDeleteImage(index)" 
          @selectImage="colorFeedback.handleSelectImage"
          @feedback="(colorMatch) => colorFeedback.handleColorFeedback(colorMatch, feedbackManagerRef)"
        />
      </div>

      <!-- Error Display -->
      <div v-if="error" class="mt-8 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
        <p>{{ error }}</p>
      </div>
    </main>

    <!-- Image Controls -->
    <OrganismsImageControls 
      :is-processing="isProcessing" 
      :colors="parentColors" 
      :presets="presets"
      :current-images="currentImages"
      :analysis-status="analysisStatus" 
      :preset-status="presetStatus"
      @analyze="handleAnalysis"
      @update:colors="updateParentColors"
      @rematch="handleRematch"
      @loadPreset="loadPresetFromList"
      @looseImagesSaved="clearLooseImages"
    />
      
    <!-- Feedback System -->
    <OrganismsFeedbackManager
      ref="feedbackManagerRef"
      :parent-colors="parentColors"
      @notification="showNotification"
      @feedback-submitted="handleFeedbackSubmitted"
    />

    <!-- Training: does learning from the corrections give his parent colour more often? -->
    <OrganismsEvaluationPanel
      :is-visible="showEvaluation"
      :images="currentImages"
      @close="showEvaluation = false"
    />

  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from "vue";
import { useImageAnalysis } from '@/composables/useImageAnalysis';
import { usePresets } from '@/composables/usePresets';
import { useAnalysisSettings } from '@/composables/useAnalysisSettings';
import { useParentColors } from '@/composables/useParentColors';
import { useColorFeedback } from '@/composables/useColorFeedback';
import { rematchImages } from 'image-colors-core';
import { useJudgements, judgementsForSet } from '@/composables/useJudgements';
import { useAuth } from '@/composables/useAuth';
import { useNotifications } from '@/composables/useNotifications';

/**
 * Add Highcharts script for data visualization
 */
useHead({
  script: [
    {
      src: 'https://code.highcharts.com/12.1.2/highcharts.js',
      body: true
    }
  ]
});

/**
 * ===================================
 * COMPOSABLE HOOKS
 * ===================================
 */

// Image Analysis
const {
  isProcessing,
  error,
  processedImages,
  analysisStatus,
  handleAnalysis: handleImageAnalysis,
  handleReanalysis: handleImageReanalysis
} = useImageAnalysis();

// Presets Management
const {
  presets,
  activePreset,
  activePresetImages,
  presetStatus,
  hasUnsavedChanges,
  loadPresets,
  handleLoadPreset
} = usePresets();

// Analysis Settings — keep the whole composable: the handlers below use
// analysisSettings.settings.value and analysisSettings.updateSettings().
// (Destructuring `settings` here used to leave both undefined, so every
// reanalysis silently ran with {} and the settings toast never fired.)
const analysisSettings = useAnalysisSettings();

// Parent Colors — the working list, and the Parent Colour Set it stands for
// (stamped on every result so it can be re-read under another version later).
const { parentColors, updateParentColors, activeParentSet } = useParentColors();

// Color Feedback System
const colorFeedback = useColorFeedback();

// Corrections made against the active set: what the comparer learns from when that is switched on.
const { all: allJudgements, loadJudgements } = useJudgements();
const setJudgements = computed(() => judgementsForSet(allJudgements.value, activeParentSet.value));

/**
 * ===================================
 * REFS AND STATE
 * ===================================
 */
const feedbackManagerRef = ref(null);
const showEvaluation = ref(false);

/**
 * ===================================
 * COMPUTED PROPERTIES
 * ===================================
 */

/**
 * Should show overall analysis based on current state
 */
const shouldShowOverallAnalysis = computed(() => {
  return activePreset.value || processedImages.value.length > 0;
});

/**
 * Current images to display in overall analysis
 */
const currentImages = computed(() => {
  return activePreset.value ? activePresetImages.value : processedImages.value;
});

/**
 * ===================================
 * CORE METHODS
 * ===================================
 */

/**
 * Display a notification message (one shared list, see useNotifications)
 */
const { notify } = useNotifications();
const showNotification = (message, type = "success") => notify(message, type);

/**
 * Handle image analysis request
 */
const handleAnalysis = async ({ files, settings: providedSettings }) => {
  const currentSettings = providedSettings || (analysisSettings?.settings?.value || {});
  
  console.log('Analyzing with settings:', currentSettings);
  
  await handleImageAnalysis({
    files,
    parentColors: activeParentSet.value,
    analysisSettings: currentSettings,
    activePreset: activePreset.value,
    activePresetImages: activePresetImages.value,
    judgements: setJudgements.value
  });
};

/**
 * Handle image reanalysis request
 */
const handleReanalysis = async (image, index) => {
  try {
    const currentSettings = analysisSettings?.settings?.value || {};
    
    console.log('Reanalyzing with current settings:', currentSettings);
    
    if (!image) {
      throw new Error('No image provided for reanalysis');
    }
    
    await handleImageReanalysis(
      image,
      activeParentSet.value,
      currentSettings,
      activePreset.value,
      activePresetImages.value || [],
      setJudgements.value
    );
    
  } catch (error) {
    console.error('Error during reanalysis:', error);
    showNotification('Error reanalyzing image: ' + (error.message || 'Unknown error'), 'error');
  }
};

/**
 * ===================================
 * PRESET MANAGEMENT
 * ===================================
 * Saving and deleting live in usePresets; the preset view and the controls
 * panel call it themselves and wait for it.
 */

/**
 * Re-assign every colour of the images on screen to the active Parent Colour
 * Set, from their stored hexes. Nothing is persisted until the preset is saved.
 */
const handleRematch = () => {
  const images = currentImages.value;
  if (!images.length) return;
  const settings = analysisSettings?.settings?.value || {};
  const rematched = rematchImages(images, activeParentSet.value, {
    comparerId: settings.comparerId,
    comparerOptions: { judgements: settings.learnFromCorrections ? setJudgements.value : [] },
    problematic: { maxDistance: settings.maxParentDistance ?? 15, minMargin: settings.minParentMargin ?? 2 }
  });
  // The image's recorded settings follow the match it now shows.
  const recorded = rematched.map((img) => ({
    ...img,
    analysisSettings: { ...(img.analysisSettings || {}), comparerId: img.metadata.comparer?.id?.replace(/\+corrections$/, '') || settings.comparerId, learnFromCorrections: Boolean(settings.learnFromCorrections) }
  }));
  if (activePreset.value) activePresetImages.value = recorded;
  else processedImages.value = recorded;
  const set = activeParentSet.value;
  showNotification(
    `Re-matched ${images.length} image${images.length === 1 ? '' : 's'} against ${set.name} v${set.version}` +
      (activePreset.value ? " — click 'Save Changes' to keep it." : '.'),
    'info'
  );
};

// Loading another preset replaces what is on screen: ask first when the
// loaded one has changes that were never saved.
const loadPresetFromList = (preset) => {
  if (hasUnsavedChanges.value) {
    const current = activePreset.value?.attributes?.Name || 'This preset';
    const next = preset?.attributes?.Name || 'another preset';
    if (!window.confirm(`"${current}" has changes that are not saved.\n\nLoad "${next}" and lose them?`)) return;
  }
  handleLoadPreset(preset);
};

// Closing or reloading the tab with unsaved changes: let the browser ask.
const warnBeforeLeaving = (event) => {
  if (!hasUnsavedChanges.value) return;
  event.preventDefault();
  event.returnValue = '';
};

// The images analysed outside a preset were just saved as one (which is now
// on screen): they are not a second, unsaved list any more.
const clearLooseImages = () => {
  processedImages.value = [];
};

const handleDeleteImage = (index) => {
  if (activePreset.value) {
    activePresetImages.value = activePresetImages.value.filter((_, i) => i !== index);
  } else {
    processedImages.value = processedImages.value.filter((_, i) => i !== index);
  }
};

/**
 * ===================================
 * FEEDBACK HANDLING
 * ===================================
 */

const handleFeedbackSubmitted = (feedback) => {
  console.log('Feedback received in app.vue:', feedback);
  
  // Apply the feedback to update the current image match
  colorFeedback.updateCurrentColorMatch(
    feedback,
    activePreset,
    activePresetImages,
    processedImages,
    showNotification
  );
  
  showNotification('Thank you for your feedback! The match has been updated.');
};

/**
 * ===================================
 * INITIALIZATION
 * ===================================
 */
// The app is private: nothing is loaded until the server says this browser is logged in.
const { state: authState, check: checkLogin, logout: doLogout } = useAuth();
const auth = computed(() => authState.value);

const startApp = async () => {
  await loadPresets();
  // Corrections feed the learning switch; not needed for the first paint.
  loadJudgements();
};

const logout = async () => {
  await doLogout();
};

// Load the data whenever this browser becomes logged in: on the first check,
// and after the login screen (which unmounts the moment login succeeds, so it
// cannot be relied on to tell us itself).
watch(() => authState.value.authenticated, (now, before) => {
  if (now && !before) startApp();
});

onMounted(() => {
  checkLogin();
  window.addEventListener('beforeunload', warnBeforeLeaving);
});

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', warnBeforeLeaving);
});
</script>

<style>
/* Global styles */
</style>
