<template>
  <div v-if="problematicMatches?.length" class="mt-6 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
    <div class="flex items-center justify-between mb-2">
      <h4 class="font-medium text-yellow-800">Colors Needing Attention</h4>
      <MoleculesInfoTooltip 
        width="lg"
        content="Colours that are far from their parent colour, or a near-tie between two parents. Both limits are set in Settings (in ΔE₀₀). A person should decide these."
      />
    </div>
    
    <ul class="space-y-2">
      <li v-for="match in problematicMatches" :key="match.color" class="text-sm text-yellow-700 bg-yellow-100 rounded-lg p-2">
        <div class="flex flex-wrap items-center gap-2">
                  <AtomsColorSwatch 
          :color="match.color" 
          size="md"
          @copy="handleCopy"
        />
          <div>
            <span class="font-medium">{{ getColorDescription(match.color) }}</span>
            <span class="ml-2 text-yellow-600 text-xs">
              {{ reasonText(match) }}
            </span>
          </div>
          <AtomsBaseButton 
            @click="$emit('feedback', match)"
            variant="primary"
            size="sm"
            text="Improve Match"
            title="Provide feedback to improve this match"
          />
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup>
// Components auto-imported by Nuxt
// Components auto-imported by Nuxt
import { useColorUtils } from '@/composables/useColorUtils';

const props = defineProps({
  problematicMatches: {
    type: Array,
    default: () => []
  }
});

const emit = defineEmits(['feedback', 'copy']);

/** Why this match is on the list: too far from its parent, a near-tie, or both. */
const reasonText = (match) => {
  const parent = match.parent || {};
  const parts = [];
  if (parent.reasons?.includes('distance')) parts.push(`ΔE ${parent.distance?.toFixed(1)} from ${parent.name}`);
  if (parent.reasons?.includes('margin') && parent.alternatives?.[1]) {
    parts.push(`${parent.alternatives[1].name} is only ${parent.margin?.toFixed(1)} ΔE further`);
  }
  if (!parts.length) parts.push(`Distance: ${parent.distance?.toFixed(1)} Δ`);
  return parts.join(' · ');
};

// Import color utilities
const colorUtils = useColorUtils();
const getColorDescription = colorUtils.getColorDescription;

/**
 * Handle copy event from ColorSwatch
 */
const handleCopy = (colorCode) => {
  emit('copy', colorCode);
};
</script>
