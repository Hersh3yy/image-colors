<!--
  EvaluationPanel.vue — do the Comparers agree with people?

  Reads every Judgement made against the active Parent Colour Set and shows,
  per registered Comparer, how often it would have given the parent a person
  gave (held out for the comparer that is built from judgements). Also: how
  often people agree with each other, where people and the default comparer
  differ most, and how the comparers differ on the images on screen.
  A comparer becomes the default only when this panel says it is ahead.
-->
<template>
  <div
    v-if="isVisible"
    class="fixed inset-0 z-50 bg-gray-900 text-white flex flex-col"
    role="dialog"
    aria-modal="true"
    aria-label="Evaluation of the comparers"
  >
    <header class="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-gray-700">
      <div>
        <h2 class="text-lg font-semibold">Evaluation</h2>
        <p class="text-xs text-gray-400">
          {{ report.parentSet.name }} v{{ report.parentSet.version }} ·
          <span data-testid="evaluation-counts">{{ report.judgementCount }} judgement{{ report.judgementCount === 1 ? '' : 's' }}</span>
          <template v-if="report.judgementCount"> ({{ report.bySource.play }} from play, {{ report.bySource.review }} from corrections) · {{ report.participants }} participant{{ report.participants === 1 ? '' : 's' }}</template>
        </p>
      </div>
      <div class="flex items-center gap-2 text-sm">
        <span v-if="status.loading" class="text-gray-400">Loading…</span>
        <span v-else-if="status.error" class="text-amber-400" title="Judgements could not be read from VAMS; showing what this browser holds">offline: {{ status.error }}</span>
        <button @click="refresh" class="px-3 py-1 rounded border border-gray-600 hover:bg-gray-800">Refresh</button>
        <button @click="$emit('close')" class="px-3 py-1 rounded bg-gray-700 hover:bg-gray-600">Close</button>
      </div>
    </header>

    <main class="flex-1 overflow-auto p-6 space-y-8 max-w-4xl w-full mx-auto">
      <section>
        <h3 class="font-medium mb-2">Agreement with people</h3>
        <p v-if="!report.judgementCount" class="text-sm text-gray-300" data-testid="evaluation-empty">
          No judgements have been made against this set yet. Use “Sort colours” for a round, or correct a match on an image: every answer shows up here.
        </p>
        <template v-else>
          <table class="w-full text-sm" data-testid="evaluation-table">
            <thead class="text-left text-gray-400">
              <tr>
                <th class="py-1 pr-4 font-normal">Comparer</th>
                <th class="py-1 pr-4 font-normal text-right">Same parent</th>
                <th class="py-1 pr-4 font-normal text-right">± (95 %)</th>
                <th class="py-1 pr-4 font-normal text-right">In its top 3</th>
                <th class="py-1 font-normal">How it was measured</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in report.rows" :key="row.id" class="border-t border-gray-800" :class="{ 'text-green-300': report.verdict.comparerId === row.id }">
                <td class="py-2 pr-4">{{ row.label }}<span v-if="row.baseline" class="ml-2 text-xs text-gray-400">in use</span></td>
                <td class="py-2 pr-4 text-right tabular-nums">{{ pct(row.agreement) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-gray-400">{{ row.margin === null ? '—' : `±${pct(row.margin)}` }}</td>
                <td class="py-2 pr-4 text-right tabular-nums">{{ pct(row.top3Agreement) }}</td>
                <td class="py-2 text-gray-400">
                  <template v-if="row.heldOut">each colour predicted from the other corrections only{{ row.decidedByJudgements ? `; corrections decided ${pct(row.decidedByJudgements)} of them` : '' }}</template>
                  <template v-else>directly on all {{ row.n }}</template>
                </td>
              </tr>
            </tbody>
          </table>
          <p class="mt-3 text-sm" data-testid="evaluation-verdict" :class="report.verdict.state === 'ahead' ? 'text-green-300' : 'text-gray-300'">{{ verdictText }}</p>
          <p class="mt-1 text-sm text-gray-300">
            <template v-if="report.interRater.pairs">People agree with each other on {{ pct(report.interRater.agreement) }} of {{ report.interRater.pairs }} pairs of answers about the same colour. No comparer should be expected to beat that.</template>
            <template v-else>No colour has been judged by two people yet, so there is no ceiling to compare against.</template>
          </p>
        </template>
      </section>

      <section v-if="report.confusions.length">
        <h3 class="font-medium mb-2">Where people and CIEDE2000 differ most</h3>
        <ul class="space-y-1 text-sm">
          <li v-for="pair in report.confusions" :key="`${pair.human.id}-${pair.machine.id}`" class="flex items-center gap-2">
            <span class="w-4 h-4 rounded border border-gray-600" :style="{ backgroundColor: pair.human.hex || 'transparent' }"></span>
            people say <span class="font-medium">{{ pair.human.name }}</span>,
            <span class="w-4 h-4 rounded border border-gray-600" :style="{ backgroundColor: pair.machine.hex || 'transparent' }"></span>
            the machine says <span class="font-medium">{{ pair.machine.name }}</span>
            <span class="text-gray-400">— {{ pair.count }}×</span>
          </li>
        </ul>
      </section>

      <section>
        <h3 class="font-medium mb-2">On the images on screen</h3>
        <p v-if="!report.onScreen.length" class="text-sm text-gray-300">Load a preset or analyse an image to see how the comparers differ on real colours.</p>
        <table v-else class="w-full text-sm" data-testid="evaluation-onscreen">
          <thead class="text-left text-gray-400">
            <tr>
              <th class="py-1 pr-4 font-normal">Comparer</th>
              <th class="py-1 pr-4 font-normal text-right">Differs from CIEDE2000</th>
              <th class="py-1 pr-4 font-normal text-right">Mean distance to parent</th>
              <th class="py-1 font-normal text-right">Near-ties (&lt; 3)</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in report.onScreen" :key="row.comparer.id" class="border-t border-gray-800">
              <td class="py-2 pr-4">{{ row.label }}</td>
              <td class="py-2 pr-4 text-right tabular-nums">{{ pct(row.disagreementWithBaseline) }}</td>
              <td class="py-2 pr-4 text-right tabular-nums">{{ row.meanDistance.toFixed(1) }}</td>
              <td class="py-2 text-right tabular-nums">{{ pct(row.nearTieShare) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="report.onScreen.length" class="mt-1 text-xs text-gray-400">{{ hexes.length }} distinct colours from {{ images.length }} image{{ images.length === 1 ? '' : 's' }}.</p>
      </section>

      <section v-if="otherSets.length">
        <h3 class="font-medium mb-2">Judgements made against other sets</h3>
        <ul class="text-sm text-gray-300 space-y-1">
          <li v-for="other in otherSets" :key="other.key">{{ other.name }}<template v-if="other.version !== null"> v{{ other.version }}</template> — {{ other.count }}</li>
        </ul>
        <p class="mt-1 text-xs text-gray-400">A choice among one set's parents says nothing reliable about another set, so these are not counted above. Load that set to see its numbers.</p>
      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useParentColors } from '@/composables/useParentColors';
import { useJudgements, judgementsForSet } from '@/composables/useJudgements';
import { buildEvaluationReport, MIN_JUDGEMENTS_FOR_VERDICT } from '@/color/evaluate';

const props = defineProps({
  isVisible: { type: Boolean, default: false },
  /** The images on screen (active preset or the processed list). */
  images: { type: Array, default: () => [] },
});
const emit = defineEmits(['close']);

const { activeParentSet } = useParentColors();
const { all, status, loadJudgements, flush } = useJudgements();

const hexes = computed(() => [...new Set(props.images.flatMap((img) => (img?.colors || []).map((c) => c.color).filter(Boolean)).map((h) => String(h).toUpperCase()))]);

const report = computed(() =>
  buildEvaluationReport({
    parentSet: activeParentSet.value,
    judgements: props.isVisible ? judgementsForSet(all.value, activeParentSet.value) : [],
    hexes: props.isVisible ? hexes.value : [],
  })
);

const otherSets = computed(() => {
  const active = activeParentSet.value;
  const counts = new Map();
  for (const j of all.value) {
    const set = j.parentSet;
    if (!set?.id) continue;
    const sameSet = set.id === active.id && (set.version === undefined || set.version === null || Number(set.version) === Number(active.version));
    if (sameSet) continue;
    const key = `${set.id}@${set.version ?? ''}`;
    const entry = counts.get(key) || { key, name: set.name || set.id, version: set.version ?? null, count: 0 };
    entry.count++;
    counts.set(key, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
});

const pct = (x) => (x === null || x === undefined ? '—' : `${Math.round(x * 100)}%`);

const verdictText = computed(() => {
  const { state, comparerId } = report.value.verdict;
  if (state === 'too-few') return `Too few judgements to tell the comparers apart yet (${report.value.judgementCount}). ${MIN_JUDGEMENTS_FOR_VERDICT} gives a first read, a few hundred a reliable one.`;
  if (state === 'ahead') {
    const row = report.value.rows.find((r) => r.id === comparerId);
    return row?.learns
      ? 'Learning from your corrections gives your parent colour more often than the plain match, by more than the noise. Switch on “Learn from my corrections” in Settings.'
      : `${row?.label} agrees with the corrections more often than CIEDE2000, by more than the noise: a candidate to become the default.`;
  }
  if (state === 'no-difference') return 'Learning from the corrections does not yet give your parent colour reliably more often than the plain match.';
  return '';
});

const refresh = async () => {
  await flush(); // send what is still waiting, so it is counted from VAMS too
  await loadJudgements();
};

const onKey = (event) => {
  if (props.isVisible && event.key === 'Escape') emit('close');
};

watch(() => props.isVisible, (visible) => {
  if (visible) refresh();
});
onMounted(() => {
  window.addEventListener('keydown', onKey);
  if (props.isVisible) refresh();
});
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>
