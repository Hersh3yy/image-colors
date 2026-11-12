<!--
  PlayMode.vue — "Sort this colour": one colour, three parent colours, one key.

  Each answer is a Judgement recorded against the active Parent Colour Set.
  Colours come from the images on screen, near-ties first (where a person's
  answer teaches most); with no images loaded, from the reference list. The
  three tiles are the Comparer's top three in an order that does not reveal its
  pick. Nothing is trained here: the Evaluation panel reads the judgements.
-->
<template>
  <div
    v-if="isVisible"
    class="fixed inset-0 z-50 bg-gray-900 text-white flex flex-col"
    role="dialog"
    aria-modal="true"
    aria-label="Sort colours into parent colours"
  >
    <header class="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-gray-700">
      <div>
        <h2 class="text-lg font-semibold">Sort this colour</h2>
        <p class="text-xs text-gray-400">Which parent colour does it belong to? Keys 1–3 · N none of these · S skip · Esc done</p>
      </div>
      <div class="flex items-center gap-3 text-sm">
        <label class="text-gray-400">
          You
          <input
            v-model="name"
            @change="setParticipantName(name)"
            type="text"
            placeholder="name (optional)"
            class="ml-1 w-36 rounded bg-gray-800 border border-gray-600 px-2 py-1 text-white"
          />
        </label>
        <button @click="close" class="px-3 py-1 rounded bg-gray-700 hover:bg-gray-600">Done</button>
      </div>
    </header>

    <main class="flex-1 flex flex-col items-center justify-center gap-8 p-6 overflow-auto">
      <template v-if="current">
        <div
          class="w-56 h-56 rounded-xl shadow-lg border border-gray-700"
          :style="{ backgroundColor: current.hex }"
          data-testid="play-swatch"
          :aria-label="`Colour ${current.hex}`"
        ></div>

        <div v-if="!showAll" class="grid grid-cols-3 gap-4 w-full max-w-2xl">
          <button
            v-for="(tile, i) in tiles"
            :key="tile.parentId"
            @click="choose(tile)"
            class="rounded-lg bg-gray-800 hover:bg-gray-700 p-3 text-center focus:outline-none focus:ring-2 focus:ring-blue-400"
            :data-testid="`play-tile-${i + 1}`"
          >
            <span class="block h-24 rounded-md border border-gray-700" :style="{ backgroundColor: tile.hex }"></span>
            <span class="block mt-2 font-medium">{{ tile.name }}</span>
            <span class="text-xs text-gray-400">{{ i + 1 }}</span>
          </button>
        </div>

        <div v-else class="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3 w-full max-w-4xl" data-testid="play-all">
          <button
            v-for="parent in ranked"
            :key="parent.parentId"
            @click="choose(parent)"
            class="rounded-md bg-gray-800 hover:bg-gray-700 p-2 text-center focus:outline-none focus:ring-2 focus:ring-blue-400"
          >
            <span class="block h-12 rounded border border-gray-700" :style="{ backgroundColor: parent.hex }"></span>
            <span class="block mt-1 text-xs truncate">{{ parent.name }}</span>
          </button>
        </div>

        <div class="flex gap-3 text-sm">
          <button @click="showAll = !showAll" class="px-3 py-1 rounded border border-gray-600 hover:bg-gray-800">
            {{ showAll ? 'Back to the three' : 'None of these (N)' }}
          </button>
          <button @click="skip" class="px-3 py-1 rounded border border-gray-600 hover:bg-gray-800">Skip (S)</button>
        </div>
      </template>

      <p v-else class="text-gray-300 text-center max-w-md" data-testid="play-empty">
        {{ pool.size ? 'That was every colour in this round. Thank you — close this to see the Evaluation.' : 'No colours to sort yet.' }}
      </p>
    </main>

    <footer class="px-6 py-3 border-t border-gray-700 text-sm text-gray-300 flex flex-wrap gap-x-8 gap-y-1 justify-between">
      <span data-testid="play-stats">
        {{ session.judged }} sorted<template v-if="session.judged"> · agreed with the machine {{ agreement }}%</template>
        <template v-if="session.skipped"> · {{ session.skipped }} skipped</template>
      </span>
      <span>
        {{ set.name }} v{{ set.version }}
        <span v-if="isDraft" class="text-amber-400">— unsaved draft: save it as a version so these answers stay comparable</span>
      </span>
      <span data-testid="play-saved">
        {{ saved.length }} saved · {{ pending.length }} waiting
        <span v-if="status.error" class="text-amber-400">({{ status.error }})</span>
      </span>
      <span>{{ remaining }} of {{ pool.size }} left · from {{ usingReference ? 'the reference list' : 'the images on screen' }}</span>
    </footer>
  </div>
</template>

<script setup>
import { ref, shallowRef, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useParentColors } from '@/composables/useParentColors';
import { useJudgements } from '@/composables/useJudgements';
import { createComparer, DEFAULT_COMPARER_ID } from '@/color/comparers';
import { buildPlayPool, drawFromPool, remainingInPool, playTiles, seededShuffle } from '@/color/play';
import { referenceHexes } from '@/color/reference';

const props = defineProps({
  isVisible: { type: Boolean, default: false },
  /** The images on screen (active preset or the processed list). */
  images: { type: Array, default: () => [] },
});
const emit = defineEmits(['close']);

const REFERENCE_SAMPLE = 300;

const { activeParentSet, isDraft } = useParentColors();
const { recordJudgement, flush, saved, pending, status, participant, setParticipantName } = useJudgements();

const set = computed(() => activeParentSet.value);
const comparer = computed(() => createComparer(DEFAULT_COMPARER_ID, activeParentSet.value));
const usingReference = computed(() => !props.images.some((img) => img?.colors?.length));

const pool = shallowRef({ ties: [], rest: [], size: 0 });
const seen = ref(new Set());
const current = ref(null);
const showAll = ref(false);
const session = ref({ judged: 0, agreed: 0, skipped: 0 });
const name = ref(participant.value.name || '');

const tiles = computed(() => (current.value ? playTiles(current.value) : []));
const ranked = computed(() => (current.value ? comparer.value.rank(current.value.hex) : []));
const remaining = computed(() => remainingInPool(pool.value, seen.value));
const agreement = computed(() => (session.value.judged ? Math.round((100 * session.value.agreed) / session.value.judged) : 0));

const next = () => {
  showAll.value = false;
  current.value = drawFromPool(pool.value, seen.value);
};

const markSeen = (hex) => {
  seen.value = new Set([...seen.value, hex]);
};

const start = () => {
  const images = usingReference.value
    ? [{ name: 'reference list', colors: seededShuffle(referenceHexes(), Date.now() % 2147483647).slice(0, REFERENCE_SAMPLE).map((hex) => ({ color: hex, percentage: 1 })) }]
    : props.images;
  pool.value = buildPlayPool(images, comparer.value);
  seen.value = new Set();
  session.value = { judged: 0, agreed: 0, skipped: 0 };
  next();
};

const round1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);

/** The person picked a parent for the colour on screen: that is a Judgement. */
const choose = (parent) => {
  const item = current.value;
  if (!item || !parent) return;
  const a = item.assignment;
  recordJudgement({
    hex: item.hex,
    chosen: { id: parent.parentId, name: parent.name, hex: parent.hex },
    suggested: { id: a.parentId },
    parentSet: { id: set.value.id, version: set.value.version, name: set.value.name },
    comparer: a.comparer,
    source: 'play',
    context: {
      alternatives: a.alternatives.map((x) => x.parentId),
      shown: showAll.value ? 'all' : tiles.value.map((t) => t.parentId),
      margin: round1(a.margin),
      distance: round1(a.distance),
      image: item.image,
    },
  });
  session.value = {
    ...session.value,
    judged: session.value.judged + 1,
    agreed: session.value.agreed + (parent.parentId === a.parentId ? 1 : 0),
  };
  markSeen(item.hex);
  next();
};

const skip = () => {
  if (!current.value) return;
  session.value = { ...session.value, skipped: session.value.skipped + 1 };
  markSeen(current.value.hex);
  next();
};

const close = () => {
  flush();
  emit('close');
};

const onKey = (event) => {
  if (!props.isVisible) return;
  if (event.target?.tagName === 'INPUT' || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key;
  if (key === 'Escape') return close();
  if (!current.value) return;
  if (!showAll.value && ['1', '2', '3'].includes(key)) {
    event.preventDefault();
    return choose(tiles.value[Number(key) - 1]);
  }
  if (key === 'n' || key === 'N') return (showAll.value = !showAll.value);
  if (key === 's' || key === 'S') return skip();
};

watch(() => props.isVisible, (visible) => {
  if (visible) start();
});

onMounted(() => {
  window.addEventListener('keydown', onKey);
  if (props.isVisible) start();
});
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>
