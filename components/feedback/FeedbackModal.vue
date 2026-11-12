<!--
  FeedbackModal.vue — a person says which Parent Color a Color belongs to.

  Shows the Color next to the parent the Comparer chose, offers a reason and
  every parent of the active set ranked by ΔE₀₀, and emits the correction.
  The emitted shape is what useColorFeedback.updateCurrentColorMatch consumes;
  the preset's "Save Changes" persists it. No model is trained here.
-->
<template>
  <div v-if="isVisible && match" class="fixed inset-0 z-50 flex items-center justify-center">
    <div class="absolute inset-0 bg-black opacity-50" @click="close"></div>

    <div class="relative bg-gray-800 text-white rounded-lg shadow-xl w-full max-w-2xl p-6 m-4 overflow-auto max-h-[90vh]">
      <h2 class="text-2xl font-bold mb-2">Correct this match</h2>
      <p class="text-gray-300 mb-6">Pick the parent colour this colour belongs to. The change is kept when you save the preset.</p>

      <div class="flex flex-col md:flex-row gap-6 mb-8">
        <div class="flex-1 text-center">
          <div class="w-full h-32 rounded-lg border border-gray-700 mb-2" :style="{ backgroundColor: match.color }"></div>
          <p class="font-medium">Colour</p>
          <p class="text-sm opacity-75">{{ match.color }}</p>
          <p class="text-xs mt-1">{{ getColorDescription(match.color) }}</p>
        </div>

        <div class="flex-1 text-center" v-if="match.parent">
          <div class="relative">
            <div class="w-full h-32 rounded-lg border-2 border-blue-500 mb-2" :style="{ backgroundColor: match.parent.hex }"></div>
            <div class="absolute top-2 right-2 bg-blue-500 text-white text-xs px-2 py-1 rounded">Chosen parent</div>
          </div>
          <p class="font-medium text-blue-300">{{ match.parent.name || 'Unknown' }}</p>
          <p class="text-sm opacity-75">{{ match.parent.hex }}</p>
          <p class="text-xs mt-1">
            ΔE₀₀ {{ (match.parent.distance ?? 0).toFixed(1) }} — {{ getConfidenceDescription(match.parent.distance) }}
            <span v-if="typeof match.parent.margin === 'number' && isFinite(match.parent.margin) && match.parent.margin >= 0">
              · runner-up {{ match.parent.margin.toFixed(1) }} ΔE behind
            </span>
          </p>
        </div>
      </div>

      <div class="mb-6 bg-gray-700 p-4 rounded-lg">
        <h3 class="font-medium mb-2">What is wrong with it?</h3>
        <div class="grid grid-cols-2 gap-2 text-sm">
          <button
            v-for="reason in REASONS"
            :key="reason.id"
            @click="setQuickFeedback(reason.id)"
            class="px-3 py-2 text-left border rounded hover:bg-gray-600 transition"
            :class="{ 'bg-blue-800 border-blue-500': quickFeedback === reason.id }"
          >
            {{ reason.label }}
          </button>
        </div>
      </div>

      <div class="mb-6 bg-gray-700 p-4 rounded-lg">
        <h3 class="font-medium mb-1">It belongs to</h3>
        <p class="text-sm mb-3 text-gray-300">Every parent colour of the active set, nearest first (ΔE₀₀).</p>
        <div class="grid grid-cols-3 md:grid-cols-5 gap-3">
          <div
            v-for="parent in rankedParents"
            :key="parent.id"
            class="flex flex-col items-center cursor-pointer hover:opacity-80 transition-all"
            @click="selectParentColor(parent)"
          >
            <div
              class="w-14 h-14 rounded border border-gray-700 transition-all"
              :style="{ backgroundColor: parent.hex }"
              :class="{ 'ring-2 ring-blue-500 shadow-lg': userCorrection.parentHex === parent.hex }"
            ></div>
            <p class="text-xs mt-1 truncate w-full text-center font-medium">{{ parent.name }}</p>
            <p class="text-xs opacity-75">{{ parent.distance.toFixed(1) }}</p>
          </div>
        </div>

        <div v-if="userCorrection.parentName" class="mt-4 p-3 bg-gray-800 rounded flex items-center">
          <div class="w-12 h-12 rounded border border-gray-700 mr-3" :style="{ backgroundColor: userCorrection.parentHex }"></div>
          <div>
            <p class="font-medium">Selected: {{ userCorrection.parentName }}</p>
            <p class="text-sm opacity-75">{{ userCorrection.parentHex }}</p>
          </div>
        </div>
      </div>

      <div class="mb-6 bg-gray-700 p-4 rounded-lg">
        <div class="flex justify-between items-center mb-2">
          <h3 class="font-medium">Technical detail</h3>
          <button @click="showColorInfo = !showColorInfo" class="text-sm text-blue-300 hover:underline">
            {{ showColorInfo ? 'Hide' : 'Show' }}
          </button>
        </div>
        <div v-if="showColorInfo && colorInfo" class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div class="bg-gray-800 p-3 rounded">
            <h4 class="text-sm font-medium mb-1">CIELAB</h4>
            <div class="grid grid-cols-2 gap-2">
              <div>Colour:</div><div>{{ colorInfo.original.lab.map((v) => v.toFixed(1)).join(', ') }}</div>
              <div>Parent:</div><div>{{ colorInfo.system.lab.map((v) => v.toFixed(1)).join(', ') }}</div>
            </div>
          </div>
          <div class="bg-gray-800 p-3 rounded">
            <h4 class="text-sm font-medium mb-1">Distance</h4>
            <div class="grid grid-cols-2 gap-2">
              <div>ΔE₀₀ (CIEDE2000):</div><div>{{ colorInfo.distances.deltaE.toFixed(2) }}</div>
              <div>OKLab (×100):</div><div>{{ colorInfo.distances.oklab.toFixed(2) }}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-4">
        <button @click="close" class="px-4 py-2 text-gray-300 hover:text-white transition">Cancel</button>
        <button
          @click="submitFeedback"
          class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition disabled:opacity-50"
          :disabled="!isValid"
        >
          Apply correction
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { useColorUtils } from '@/composables/useColorUtils';
import { useJudgements } from '@/composables/useJudgements';
import { useParentColors } from '@/composables/useParentColors';
import { hexToLab, deltaE2000, oklabDistance } from '@/color/space';

const props = defineProps({
  isVisible: { type: Boolean, default: false },
  match: { type: Object, default: () => null },
  parentColors: { type: Array, required: true },
});

const emit = defineEmits(['close', 'feedback-submitted', 'save-match-preference']);

const REASONS = [
  { id: 'too-dark', label: 'Too dark' },
  { id: 'too-light', label: 'Too light' },
  { id: 'wrong-hue', label: 'Wrong hue' },
  { id: 'too-saturated', label: 'Too vibrant' },
  { id: 'too-dull', label: 'Too dull' },
  { id: 'wrong-family', label: 'Wrong family altogether' },
];

const showColorInfo = ref(false);
const quickFeedback = ref('');
const userCorrection = ref({ parentHex: '', parentName: '', reason: '', notes: '' });

const { getColorDescription, getConfidenceDescription } = useColorUtils();
const { recordJudgement } = useJudgements();
const { activeParentSet } = useParentColors();

/** The active parent colours ranked by ΔE₀₀ to the colour under review. */
const rankedParents = computed(() => {
  if (!props.match?.color || !props.parentColors?.length) return [];
  return props.parentColors
    .map((p) => ({ ...p, distance: deltaE2000(props.match.color, p.hex) }))
    .sort((a, b) => a.distance - b.distance);
});

const colorInfo = computed(() => {
  if (!props.match?.parent?.hex) return null;
  try {
    return {
      original: { hex: props.match.color, lab: hexToLab(props.match.color) },
      system: { hex: props.match.parent.hex, lab: hexToLab(props.match.parent.hex) },
      distances: {
        deltaE: deltaE2000(props.match.color, props.match.parent.hex),
        oklab: oklabDistance(props.match.color, props.match.parent.hex),
      },
    };
  } catch (error) {
    console.error('Error calculating color info:', error);
    return null;
  }
});

const isValid = computed(() => Boolean(userCorrection.value.parentHex && userCorrection.value.parentName));

const close = () => {
  emit('close');
  setTimeout(() => {
    userCorrection.value = { parentHex: '', parentName: '', reason: '', notes: '' };
    quickFeedback.value = '';
    showColorInfo.value = false;
  }, 300);
};

const setQuickFeedback = (reason) => {
  quickFeedback.value = reason;
  userCorrection.value.reason = reason;
};

const selectParentColor = (parent) => {
  userCorrection.value = { ...userCorrection.value, parentHex: parent.hex, parentName: parent.name, parentId: parent.id, reason: quickFeedback.value || 'wrong-match' };
};

const submitFeedback = () => {
  if (!isValid.value) return;
  const deltaE = deltaE2000(props.match.color, userCorrection.value.parentHex);
  const feedback = {
    originalColor: props.match.color,
    originalParent: props.match.parent,
    correction: { ...userCorrection.value },
    quickFeedback: quickFeedback.value,
    colorInfo: { distances: { deltaE } },
    updateUI: true,
    colorMatch: props.match,
    timestamp: Date.now(),
  };
  // The correction is also a Judgement: kept on VAMS against the active set, so
  // it counts when Comparers are measured against people.
  try {
    const set = activeParentSet.value;
    recordJudgement({
      hex: props.match.color,
      chosen: { id: userCorrection.value.parentId, name: userCorrection.value.parentName, hex: userCorrection.value.parentHex },
      suggested: props.match.parent,
      parentSet: { id: set.id, version: set.version, name: set.name },
      source: 'review',
      context: {
        reason: quickFeedback.value || null,
        distance: props.match.parent?.distance ?? null,
        margin: props.match.parent?.margin ?? null,
        alternatives: (props.match.parent?.alternatives || []).map((a) => a.parentId),
      },
    });
  } catch (error) {
    console.warn('Correction applied, but not recorded as a judgement:', error.message);
  }
  emit('save-match-preference', { originalColor: props.match.color, matchedColor: userCorrection.value.parentHex });
  emit('feedback-submitted', feedback);
  close();
};
</script>
