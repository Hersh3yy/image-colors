/**
 * useParentSets.js — the saved Parent Colour Set versions (VAMS `parent-colors`
 * entries, via the parent-sets function) plus the two built-in sets the app
 * ships with. Read-mostly: the working list lives in useParentColors; this
 * composable lists versions and freezes a new one.
 */

import { computed } from 'vue';
import { useState, useRoute, useRuntimeConfig } from '#app';
import { css32 } from '@/color/parentSets/css32';
import { human32 } from '@/color/parentSets/human32';

const FUNCTIONS_BASE = '/.netlify/functions';

/** A saved or built-in set as the UI lists it: { id, name, version, colors, notes, createdAt, builtin }. */
const builtinEntry = (set) => ({
  id: set.id,
  name: set.name,
  version: set.version,
  colors: set.parents.map(({ id, name, hex }) => ({ id, name, hex })),
  notes: set.notes,
  createdAt: set.createdAt,
  builtin: true,
});

export const BUILTIN_PARENT_SETS = [builtinEntry(human32), builtinEntry(css32)];

export function useParentSets({ fetcher } = {}) {
  const route = useRoute();
  const runtimeConfig = useRuntimeConfig();
  const doFetch = fetcher || ((...args) => globalThis.fetch(...args));

  const savedSets = useState('parentSets', () => []);
  const status = useState('parentSetsStatus', () => ({ loading: false, saving: false, error: null, loaded: false }));

  const getAccessToken = () => route.query.access || runtimeConfig.public?.presetAccessToken || '';

  /**
   * Saved versions first (newest first), then the built-ins — minus a built-in
   * that has been saved under the same name and version (the migration saves
   * human-32 that way), so the same set is not offered twice.
   */
  const parentSets = computed(() => [
    ...savedSets.value,
    ...BUILTIN_PARENT_SETS.filter((b) => !savedSets.value.some((s) => s.name === b.name && Number(s.version) === Number(b.version))),
  ]);

  /** The next version number for a saved set. */
  const nextVersion = computed(() => savedSets.value.reduce((max, s) => Math.max(max, Number(s.version) || 0), 0) + 1);

  const findParentSet = (id) => parentSets.value.find((s) => s.id === id) || null;

  const loadParentSets = async () => {
    status.value = { ...status.value, loading: true, error: null };
    try {
      const response = await doFetch(`${FUNCTIONS_BASE}/parent-sets?access=${encodeURIComponent(getAccessToken())}`);
      if (!response.ok) throw new Error(`parent-sets: ${response.status}`);
      const body = await response.json();
      savedSets.value = Array.isArray(body?.data) ? body.data.map((s) => ({ ...s, builtin: false })) : [];
      status.value = { ...status.value, loading: false, loaded: true };
    } catch (error) {
      // No VAMS (local dev without a key, old deploys): the built-ins still work.
      console.warn('Parent Colour Set versions unavailable:', error.message);
      status.value = { ...status.value, loading: false, loaded: true, error: error.message };
    }
    return parentSets.value;
  };

  /**
   * Freeze a list as a new version on VAMS.
   * @returns the saved set { id (VAMS uuid), name, version, colors, notes, createdAt }
   */
  const saveParentSetVersion = async ({ name, colors, notes = '', version }) => {
    if (!name?.trim()) throw new Error('Give the version a name');
    if (!Array.isArray(colors) || colors.length === 0) throw new Error('The list is empty');
    status.value = { ...status.value, saving: true, error: null };
    try {
      const response = await doFetch(`${FUNCTIONS_BASE}/parent-sets?access=${encodeURIComponent(getAccessToken())}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), version: version ?? nextVersion.value, colors: colors.map(({ id, name: n, hex }) => ({ id, name: n, hex })), notes }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.message || `parent-sets: ${response.status}`);
      const saved = { ...body.data, builtin: false };
      savedSets.value = [saved, ...savedSets.value];
      status.value = { ...status.value, saving: false };
      return saved;
    } catch (error) {
      status.value = { ...status.value, saving: false, error: error.message };
      throw error;
    }
  };

  return { parentSets, savedSets, status, nextVersion, findParentSet, loadParentSets, saveParentSetVersion };
}
