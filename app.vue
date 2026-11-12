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
  <div class="min-h-screen bg-gray-100">
    <!-- Header -->
    <OrganismsAppHeader ref="headerRef" />
    
    <!-- Status Bar -->
    <MoleculesAppStatus 
      :analysis-status="analysisStatus" 
      :preset-status="presetStatus" 
    />

    <!-- Main Toolbar -->
    <OrganismsMainToolbar @play="showPlay = true" @evaluate="showEvaluation = true" />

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
        @save="handleSavePreset"
        @delete="handleDeletePreset" 
        @reanalyze="handleReanalysis" 
        @deleteImage="handleDeleteImage"
        @saveAsNew="handleSaveAsPreset" 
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
      :processed-images="processedImages" 
      :current-images="currentImages"
      :analysis-status="analysisStatus" 
      :preset-status="presetStatus"
      @analyze="handleAnalysis"
      @update:colors="updateParentColors"
      @rematch="handleRematch"
      @loadPreset="handleLoadPreset"
      @saveAsPreset="handleSaveAsPreset" 
      @updateSettings="handleSettingsUpdate" 
    />
      
    <!-- Feedback System -->
    <OrganismsFeedbackManager
      ref="feedbackManagerRef"
      :parent-colors="parentColors"
      @notification="showNotification"
      @feedback-submitted="handleFeedbackSubmitted"
      @save-match-preference="colorFeedback.handleSaveMatchPreference"
    />

    <!-- Play mode: sort colours into parent colours; every answer is a Judgement -->
    <OrganismsPlayMode
      :is-visible="showPlay"
      :images="currentImages"
      @close="showPlay = false"
    />

    <!-- Evaluation: do the comparers agree with the judgements people made? -->
    <OrganismsEvaluationPanel
      :is-visible="showEvaluation"
      :images="currentImages"
      @close="showEvaluation = false"
    />

  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import { useImageAnalysis } from '@/composables/useImageAnalysis';
import { usePresets } from '@/composables/usePresets';
import { useAnalysisSettings } from '@/composables/useAnalysisSettings';
import { useParentColors } from '@/composables/useParentColors';
import { useColorFeedback } from '@/composables/useColorFeedback';
import { rematchImages } from '@/color/rematch';
import { useJudgements, judgementsForSet } from '@/composables/useJudgements';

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
  loadPresets,
  handleLoadPreset,
  handleSaveAsPreset: handlePresetSave,
  handleSavePreset: handlePresetUpdate,
  handleDeletePreset: handlePresetDelete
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

// Judgements made against the active set: what a judgement-aware Comparer reads.
const { all: allJudgements, loadJudgements } = useJudgements();
const setJudgements = computed(() => judgementsForSet(allJudgements.value, activeParentSet.value));

/**
 * ===================================
 * REFS AND STATE
 * ===================================
 */
const headerRef = ref(null);
const feedbackManagerRef = ref(null);
const showPlay = ref(false);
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
 * Display a notification message
 */
const showNotification = (message, type = "success") => {
  headerRef.value?.showNotification(message, type);
};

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
 */

const handleSaveAsPreset = async (presetData) => {
  await handlePresetSave(
    presetData, 
    showNotification, 
    (error) => showNotification(error, "error")
  );
};

const handleSavePreset = async (images) => {
  await handlePresetUpdate(
    images, 
    showNotification, 
    (error) => showNotification(error, "error")
  );
};

const handleDeletePreset = async () => {
  await handlePresetDelete(
    showNotification, 
    (error) => showNotification(error, "error")
  );
};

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
    comparerOptions: { judgements: setJudgements.value },
    problematic: { maxDistance: settings.maxParentDistance ?? 15, minMargin: settings.minParentMargin ?? 2 }
  });
  if (activePreset.value) activePresetImages.value = rematched;
  else processedImages.value = rematched;
  const set = activeParentSet.value;
  showNotification(
    `Re-matched ${images.length} image${images.length === 1 ? '' : 's'} against ${set.name} v${set.version}` +
      (activePreset.value ? " — click 'Save Changes' to keep it." : '.'),
    'info'
  );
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
 * SETTINGS MANAGEMENT
 * ===================================
 */

const handleSettingsUpdate = (newSettings) => {
  console.log("Settings updated:", newSettings);
  
  const success = analysisSettings && typeof analysisSettings.updateSettings === 'function'
    ? analysisSettings.updateSettings(newSettings)
    : false;
    
  if (success) {
    showNotification(
      "Settings updated - changes will apply to next analysis", 
      "success"
    );
  } else if (isProcessing.value) {
    showNotification(
      "Settings will apply after current analysis completes", 
      "info"
    );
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
onMounted(async () => {
  // Load presets from storage
  await loadPresets();
  // Judgements feed a judgement-aware Comparer; not needed for the first paint.
  loadJudgements();
});
</script>

<style>
/* Global styles */
</style>
