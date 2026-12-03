<!--
  ParentColorGroups.vue — the colours of one image grouped by their parent colour.

  The single grouping the app uses: the same parent colours as the pie chart,
  so the swatches, the chart and the screenshot always agree. Click a colour to
  correct its parent (not in compact mode).
-->
<template>
  <div :class="compact ? 'bg-gray-50 p-3 rounded-lg border border-gray-200' : 'bg-gray-50 p-4 rounded-lg border border-gray-200'">
    <div class="flex items-center justify-between" :class="compact ? 'mb-2' : 'mb-3'">
      <h4 class="font-medium text-gray-700" :class="{ 'text-sm': compact }">By parent colour</h4>
      <MoleculesInfoTooltip
        v-if="!compact"
        width="lg"
        content="Each colour found in the image, grouped under the parent colour it was matched to — the same groups as the chart. Click a colour to correct its parent."
      />
    </div>

    <div :class="compact ? 'space-y-2' : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4'">
      <div
        v-for="group in groups"
        :key="group.key"
        class="bg-white rounded shadow-sm border border-gray-100"
        :class="compact ? 'p-2' : 'p-3 rounded-lg'"
        data-testid="parent-group"
      >
        <div class="flex items-center gap-2" :class="compact ? 'mb-1' : 'mb-2'">
          <span class="inline-block rounded border border-gray-300" :class="compact ? 'w-3 h-3' : 'w-4 h-4'" :style="{ backgroundColor: group.hexColor }"></span>
          <h5 class="font-medium" :class="compact ? 'text-xs' : 'text-sm'">{{ group.colorGroup }}</h5>
          <span class="ml-auto text-gray-500" :class="compact ? 'text-xs' : 'text-xs'">{{ Math.round(group.totalPercentage) }}%</span>
        </div>
        <div class="flex flex-wrap" :class="compact ? 'gap-1' : 'gap-2'">
          <template v-if="compact">
            <AtomsColorSwatch
              v-for="color in group.colors.slice(0, 3)"
              :key="color.color"
              :color="color.color"
              size="sm"
              :title="colorName(color.color)"
            />
            <span v-if="group.colors.length > 3" class="text-xs text-gray-500 self-center">+{{ group.colors.length - 3 }}</span>
          </template>
          <button
            v-else
            v-for="color in group.colors"
            :key="color.color"
            type="button"
            class="w-6 h-6 rounded-full border shadow-sm transition-transform hover:scale-125 focus:outline-none focus:ring-2 focus:ring-blue-400"
            :style="{ backgroundColor: color.color }"
            :title="`${colorName(color.color)} · ${color.percentage.toFixed(1)}% — click to correct`"
            :aria-label="`${colorName(color.color)}, ${color.percentage.toFixed(1)} percent, correct its parent colour`"
            @click="$emit('feedback', color)"
          ></button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { groupColors } from '@/services/colorUtils';
import { colorName } from 'image-colors-core';

const props = defineProps({
  colors: { type: Array, required: true },
  /** Smaller, read-only version for the screenshot board. */
  compact: { type: Boolean, default: false },
});

defineEmits(['feedback']);

const groups = computed(() => groupColors({ colors: props.colors }));
</script>
