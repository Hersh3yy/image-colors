<template>
  <div class="mt-4 p-4 bg-gray-50 rounded-lg text-sm">
    <div class="flex justify-between items-center mb-2">
      <h4 class="font-medium text-gray-700">Analysis Settings</h4>
      <MoleculesInfoTooltip 
        width="lg"
        content="These settings determine how colors are analyzed and matched. Different settings may produce different results."
      />
    </div>
    <div class="space-y-1 text-gray-600">
      <div class="flex justify-between">
        <span>Color Space:</span>
        <span class="font-medium">{{ analysisSettings?.colorSpace || 'LAB' }}</span>
      </div>
      <div class="flex justify-between gap-4">
        <span>Comparer:</span>
        <span class="font-medium text-right">{{ comparerLabel }}</span>
      </div>
      <div class="flex justify-between">
        <span>Sample Size:</span>
        <span class="font-medium">{{ analysisSettings?.sampleSize?.toLocaleString() || '10000' }} pixels</span>
      </div>
      <div class="flex justify-between">
        <span>Color Clusters:</span>
        <span class="font-medium">{{ analysisSettings?.k || '13' }}</span>
      </div>
      <div v-if="analysisSettings?.maxParentDistance !== undefined" class="flex justify-between">
        <span>Flag further than:</span>
        <span class="font-medium">{{ analysisSettings.maxParentDistance }} ΔE</span>
      </div>
      <div v-if="analysisSettings?.minParentMargin !== undefined" class="flex justify-between">
        <span>Flag near-ties within:</span>
        <span class="font-medium">{{ analysisSettings.minParentMargin }} ΔE</span>
      </div>
      <div v-if="analysisSettings?.confidenceThreshold !== undefined" class="flex justify-between">
        <span>Confidence threshold (old rule):</span>
        <span class="font-medium">{{ analysisSettings.confidenceThreshold }}%</span>
      </div>
    </div>
  </div>
</template>

<script setup>
// InfoTooltip auto-imported by Nuxt

import { computed } from 'vue';
import { listComparers, DEFAULT_COMPARER_ID } from 'image-colors-core';

const props = defineProps({
  analysisSettings: {
    type: Object,
    default: () => ({})
  }
});

// Results saved before the Comparer was a setting were all made with the default.
const comparerLabel = computed(() => {
  const id = props.analysisSettings?.comparerId || DEFAULT_COMPARER_ID;
  const label = listComparers().find((c) => c.id === id)?.label || id;
  return props.analysisSettings?.learnFromCorrections ? `${label}, learning from corrections` : label;
});
</script>
