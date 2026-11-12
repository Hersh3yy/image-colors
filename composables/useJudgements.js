/**
 * useJudgements.js — Judgements: a person's statement that a colour belongs to
 * a parent colour (CONTEXT.md: Feedback). They come from play mode and from
 * corrections made while reviewing an image, and they are the only raw material
 * for measuring whether a Comparer agrees with people.
 *
 * Nothing a person says is lost: a judgement goes into a queue kept in
 * localStorage first, and leaves it only when VAMS has confirmed it. A failed
 * or offline save simply waits for the next flush.
 */

import { computed } from 'vue';
import { useState, useRoute, useRuntimeConfig } from '#app';
import { isValidColor, normalizeHex } from '@/color/space';

const FUNCTIONS_BASE = '/.netlify/functions';
const PENDING_KEY = 'pendingJudgements';
const PARTICIPANT_KEY = 'judgementParticipant';
const SOURCES = ['play', 'review'];
const MAX_ATTEMPTS = 5;
export const JUDGEMENT_BATCH = 20;

const randomId = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
const hasStorage = () => typeof window !== 'undefined' && Boolean(window.localStorage);
const readJson = (key, fallback) => {
  if (!hasStorage()) return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key, value) => {
  if (!hasStorage()) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Could not store ${key}:`, error);
  }
};

/**
 * Build one Judgement from what a person chose. Pure; throws on incomplete input.
 *
 * @param {Object} input
 * @param {string} input.hex           the colour that was judged
 * @param {Object} input.chosen        { id, name, hex } — the parent the person picked
 * @param {Object} [input.suggested]   { id } — the parent the Comparer had put first
 * @param {Object} [input.parentSet]   { id, version, name } — the set the choice was made in
 * @param {Object} [input.comparer]    { id, version }
 * @param {'play'|'review'} input.source
 * @param {string} [input.participant] pseudonym
 * @param {Object} [input.context]     alternatives shown, margin, distance, reason…
 */
export const buildJudgement = ({ hex, chosen, suggested = null, parentSet = null, comparer = null, source, participant = null, context = {} } = {}) => {
  if (!hex || !isValidColor(hex)) throw new Error('A judgement needs the colour that was judged');
  if (!chosen?.id || !chosen?.name || !isValidColor(chosen?.hex)) throw new Error('A judgement needs the chosen parent (id, name, hex)');
  if (!SOURCES.includes(source)) throw new Error(`A judgement's source is one of: ${SOURCES.join(', ')}`);
  return {
    localId: randomId('j'),
    hex: normalizeHex(hex),
    parentId: String(chosen.id),
    parentName: String(chosen.name),
    parentHex: normalizeHex(chosen.hex),
    suggestedParentId: suggested?.id ? String(suggested.id) : null,
    comparer: comparer?.id ? { id: comparer.id, version: comparer.version ?? 1 } : null,
    parentSet: parentSet?.id ? { id: parentSet.id, version: parentSet.version ?? 0, name: parentSet.name || '' } : null,
    source,
    participant: participant || null,
    context: context || {},
    createdAt: new Date().toISOString(),
  };
};

/**
 * The judgements made against one Parent Colour Set version, in the shape the
 * evaluation harness reads: [{ hex, parentId, participant, source }]. A choice
 * among one set's parents says nothing reliable about another set, so the
 * match is strict: same set id, and the same version when one was recorded.
 */
export const judgementsForSet = (judgements, set) =>
  (judgements || [])
    .filter((j) => j?.parentSet?.id === set.id && (j.parentSet.version === undefined || j.parentSet.version === null || Number(j.parentSet.version) === Number(set.version)))
    .map(({ hex, parentId, participant, source }) => ({ hex, parentId, participant, source }));

let flushTimer = null;

export function useJudgements({ fetcher, autoFlushMs = 1500 } = {}) {
  const route = useRoute();
  const runtimeConfig = useRuntimeConfig();
  const doFetch = fetcher || ((...args) => globalThis.fetch(...args));

  const saved = useState('judgements', () => []);
  const pending = useState('judgementsPending', () => readJson(PENDING_KEY, []));
  const status = useState('judgementsStatus', () => ({ loading: false, flushing: false, error: null, loaded: false }));
  const participant = useState('judgementParticipant', () => {
    const stored = readJson(PARTICIPANT_KEY, null);
    if (stored?.id) return stored;
    const fresh = { id: randomId('p'), name: '' };
    writeJson(PARTICIPANT_KEY, fresh);
    return fresh;
  });

  const getAccessToken = () => route.query.access || runtimeConfig.public?.presetAccessToken || '';
  const url = () => `${FUNCTIONS_BASE}/judgements?access=${encodeURIComponent(getAccessToken())}`;

  /** Everything known in this browser: confirmed by VAMS, then still waiting. */
  const all = computed(() => [...saved.value, ...pending.value]);

  /** The pseudonym stored with each judgement: "Name · p-xxxx", or the bare id. */
  const participantLabel = computed(() => (participant.value.name ? `${participant.value.name} · ${participant.value.id}` : participant.value.id));

  const setParticipantName = (name) => {
    participant.value = { ...participant.value, name: String(name || '').trim().slice(0, 40) };
    writeJson(PARTICIPANT_KEY, participant.value);
  };

  const loadJudgements = async () => {
    status.value = { ...status.value, loading: true, error: null };
    try {
      const response = await doFetch(url());
      if (!response.ok) throw new Error(`judgements: ${response.status}`);
      const body = await response.json();
      saved.value = Array.isArray(body?.data) ? body.data : [];
      status.value = { ...status.value, loading: false, loaded: true };
    } catch (error) {
      console.warn('Judgements unavailable:', error.message);
      status.value = { ...status.value, loading: false, loaded: true, error: error.message };
    }
    return all.value;
  };

  /**
   * Send what is waiting, in batches. Confirmed judgements move to `saved`;
   * anything VAMS did not confirm stays in the queue for the next flush.
   */
  const flush = async () => {
    const queue = pending.value.filter((j) => (j.attempts || 0) < MAX_ATTEMPTS);
    if (status.value.flushing || queue.length === 0) return { sent: 0, waiting: pending.value.length };
    status.value = { ...status.value, flushing: true, error: null };
    const confirmed = new Map(); // localId -> saved judgement
    const tried = new Set();
    let error = null;
    try {
      for (let i = 0; i < queue.length; i += JUDGEMENT_BATCH) {
        const batch = queue.slice(i, i + JUDGEMENT_BATCH);
        const response = await doFetch(url(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ judgements: batch }),
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body?.message || `judgements: ${response.status}`);
        batch.forEach((j) => tried.add(j.localId));
        (body.data || []).forEach((j) => confirmed.set(j.localId, j));
        if (body.failed?.length) error = `${body.failed.length} not saved yet: ${body.failed[0].message}`;
      }
    } catch (e) {
      error = e.message;
    }
    saved.value = [...saved.value, ...confirmed.values()];
    pending.value = pending.value
      .filter((j) => !confirmed.has(j.localId))
      .map((j) => (tried.has(j.localId) ? { ...j, attempts: (j.attempts || 0) + 1 } : j));
    writeJson(PENDING_KEY, pending.value);
    status.value = { ...status.value, flushing: false, error };
    return { sent: confirmed.size, waiting: pending.value.length };
  };

  const scheduleFlush = () => {
    if (!autoFlushMs || typeof window === 'undefined') return;
    clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
      if (typeof window === 'undefined') return; // the timer outlived its page
      flush();
    }, autoFlushMs);
  };

  /**
   * Record what a person just said. Queued locally at once (so it survives a
   * reload or a dead connection) and sent shortly after.
   */
  const recordJudgement = (input) => {
    const judgement = buildJudgement({ participant: participantLabel.value, ...input });
    pending.value = [...pending.value, judgement];
    writeJson(PENDING_KEY, pending.value);
    scheduleFlush();
    return judgement;
  };

  // Something was left waiting by an earlier visit: send it.
  if (pending.value.length) scheduleFlush();

  return { saved, pending, all, status, participant, participantLabel, setParticipantName, loadJudgements, recordJudgement, flush };
}
