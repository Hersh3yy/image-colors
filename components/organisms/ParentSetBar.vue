<!--
  ParentSetBar.vue — the working parent list as a Parent Colour Set.

  Shows which set the list came from (a saved version, a built-in, or an
  unsaved draft), loads a version, freezes the list as a new version on VAMS,
  derives a set from the current images (named from the colour survey), and
  asks the app to re-match the current images against the active set.
-->
<template>
  <div class="mb-4 p-3 bg-gray-50 rounded-lg border border-gray-200 text-sm space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div data-testid="parent-set-source">
        <span class="font-medium text-gray-700">Set:</span>
        <span v-if="source" class="ml-1">
          {{ source.name }}
          <span class="text-gray-500">v{{ source.version }}{{ source.builtin ? ' · built-in' : '' }}</span>
        </span>
        <span v-else class="ml-1 text-amber-700">Unsaved draft ({{ parentColors.length }} colours)</span>
      </div>
      <div class="flex items-center gap-2">
        <select v-model="selectedId" class="border border-gray-300 rounded px-2 py-1 text-sm bg-white" aria-label="Saved parent colour sets">
          <option v-for="set in parentSets" :key="set.id" :value="set.id">
            {{ set.name }} v{{ set.version }}{{ set.builtin ? ' (built-in)' : '' }} · {{ set.colors.length }} colours
          </option>
        </select>
        <button @click="load" :disabled="!selectedId" class="px-3 py-1 rounded bg-white border border-gray-300 hover:bg-gray-100 disabled:opacity-50">
          Load
        </button>
      </div>
    </div>

    <div class="flex flex-wrap gap-2">
      <button @click="showSave = !showSave" class="px-3 py-1 rounded bg-blue-600 text-white hover:bg-blue-700">
        Save as version…
      </button>
      <button @click="derive" :disabled="images.length === 0" class="px-3 py-1 rounded bg-white border border-gray-300 hover:bg-gray-100 disabled:opacity-50" title="k-means over the colours of the current images, named from the colour survey">
        Derive from {{ images.length }} image{{ images.length === 1 ? '' : 's' }}
      </button>
      <button @click="$emit('rematch')" :disabled="images.length === 0" class="px-3 py-1 rounded bg-white border border-gray-300 hover:bg-gray-100 disabled:opacity-50" title="Re-assign every colour of the current images to this set, from the stored hexes">
        Re-match images against this set
      </button>
    </div>

    <div v-if="showSave" class="flex flex-wrap items-end gap-2">
      <label class="text-xs text-gray-600">Name
        <input v-model="saveName" type="text" class="block mt-1 border border-gray-300 rounded px-2 py-1 text-sm" placeholder="e.g. Benjamin's palette" />
      </label>
      <label class="text-xs text-gray-600">Notes
        <input v-model="saveNotes" type="text" class="block mt-1 border border-gray-300 rounded px-2 py-1 text-sm w-64" placeholder="why these anchors" />
      </label>
      <button @click="save" :disabled="status.saving || !saveName.trim()" class="px-3 py-1 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
        {{ status.saving ? 'Saving…' : `Save v${nextVersion}` }}
      </button>
    </div>

    <p v-if="message" class="text-xs" :class="messageIsError ? 'text-red-600' : 'text-gray-600'" data-testid="parent-set-message">{{ message }}</p>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useParentColors } from '@/composables/useParentColors';
import { useParentSets } from '@/composables/useParentSets';
import { deriveParentSet } from '@/color/parentSet';
import { createSurveyNamer } from '@/color/names';

const props = defineProps({
  /** The images on screen (active preset or the processed list): what derive and re-match work on. */
  images: { type: Array, default: () => [] },
});

const emit = defineEmits(['update:colors', 'rematch']);

const { parentColors, source, markSavedAs, loadParentSet } = useParentColors();
const { parentSets, status, nextVersion, findParentSet, loadParentSets, saveParentSetVersion } = useParentSets();

const selectedId = ref('');
const showSave = ref(false);
const saveName = ref('');
const saveNotes = ref('');
const message = ref('');
const messageIsError = ref(false);

const say = (text, isError = false) => { message.value = text; messageIsError.value = isError; };

const load = () => {
  const set = findParentSet(selectedId.value);
  if (!set) return;
  try {
    loadParentSet(set);
    say(`Loaded ${set.name} v${set.version} (${set.colors.length} colours). Re-match the images to apply it.`);
  } catch (error) {
    say(error.message, true);
  }
};

const save = async () => {
  try {
    const saved = await saveParentSetVersion({ name: saveName.value, colors: parentColors.value, notes: saveNotes.value });
    markSavedAs(saved);
    selectedId.value = saved.id;
    showSave.value = false;
    say(`Saved as ${saved.name} v${saved.version}. New analyses are stamped with it.`);
  } catch (error) {
    say(`Could not save the version: ${error.message}`, true);
  }
};

const derive = () => {
  const swatches = props.images.flatMap((img) => (img.colors || []).filter((c) => c.color).map((c) => ({ hex: c.color, share: c.percentage || 1 })));
  const k = Math.min(16, swatches.length);
  if (k < 3) return say('Analyse a few images first: deriving needs at least three colours.', true);
  try {
    const set = deriveParentSet({ swatches, k, namer: createSurveyNamer(), id: 'derived', name: `Derived from ${props.images.length} images` });
    emit('update:colors', set.parents.map(({ id, name, hex }) => ({ id, name, hex })));
    say(`Derived ${k} parent colours from ${props.images.length} image${props.images.length === 1 ? '' : 's'}, named from the colour survey. Rename what reads wrong, then save as a version.`);
  } catch (error) {
    say(error.message, true);
  }
};

onMounted(async () => {
  await loadParentSets();
  selectedId.value = source.value?.id && findParentSet(source.value.id) ? source.value.id : parentSets.value[0]?.id || '';
});
</script>
