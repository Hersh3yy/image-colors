/**
 * useParentColors.js — the active parent colours (the list the app matches
 * against), shared app-wide and persisted in localStorage.
 *
 * Every parent carries a STABLE ID. Edits and deletes go by id, never by name
 * (names get edited) and never by position. The defaults are the css-32 set
 * from color/parentSets; lists saved before ids existed are migrated on load.
 */

import { computed, onMounted, getCurrentInstance } from 'vue';
import { useState } from '#app';
import { CSS32_PARENTS, css32 } from '@/color/parentSets/css32';
import { createParentSet, slugify } from '@/color/parentSet';
import { isValidColor, normalizeHex } from '@/color/space';

/** Where the working list came from: a saved/built-in set, or null for an unsaved draft. */
export const DEFAULT_SOURCE = { id: css32.id, version: css32.version, name: css32.name, builtin: true };

/** The shipped defaults, each with its stable id. */
export const defaultParentColors = () => CSS32_PARENTS.map((p) => ({ id: slugify(p.name), name: p.name, hex: p.hex }));

/**
 * Make a list safe: every entry gets a unique string id (kept when present,
 * otherwise a slug of the name), a canonical hex and a trimmed name. Entries
 * without a name or with an invalid colour are dropped.
 */
export const normalizeParentColors = (list) => {
  if (!Array.isArray(list)) return [];
  const taken = new Set();
  const out = [];
  for (const entry of list) {
    if (!entry || typeof entry.name !== 'string' || !entry.name.trim() || !isValidColor(entry.hex)) continue;
    const name = entry.name.trim();
    let id = entry.id !== undefined && entry.id !== null && String(entry.id).trim() ? String(entry.id) : slugify(name);
    if (taken.has(id)) {
      const base = id;
      let n = 2;
      while (taken.has(`${base}-${n}`)) n++;
      id = `${base}-${n}`;
    }
    taken.add(id);
    out.push({ ...entry, id, name, hex: normalizeHex(entry.hex) });
  }
  return out;
};

/** Add a new parent or replace the one with the same id. Pure; returns a new list. */
export const upsertParentColor = (list, colorData) => {
  const current = normalizeParentColors(list);
  if (colorData?.id !== undefined && colorData?.id !== null && current.some((c) => c.id === String(colorData.id))) {
    return current.map((c) => (c.id === String(colorData.id) ? { ...c, ...colorData, id: c.id, hex: normalizeHex(colorData.hex), name: String(colorData.name).trim() } : c));
  }
  return normalizeParentColors([...current, { ...colorData, id: undefined }]);
};

/** Remove the parent with this id. Pure; a missing or empty id removes nothing. */
export const removeParentColor = (list, id) => {
  if (id === undefined || id === null || String(id) === '') return [...list];
  return list.filter((c) => c.id !== String(id));
};

export function useParentColors() {
  // One shared state for the whole app. Every caller (app.vue, ImageControls,
  // the reset handler) used to get its own ref, so edits in one place never
  // showed up in another and the prop/emit chain papered over it.
  const parentColors = useState('parentColors', () => defaultParentColors());
  // The set the working list was loaded from; null once it has been edited.
  const source = useState('parentColorsSource', () => ({ ...DEFAULT_SOURCE }));

  const isBrowser = () => typeof window !== 'undefined' && window.localStorage;

  /**
   * The working list as a Parent Colour Set value for matching. Carries the
   * source's id and version when the list is unedited, so results are stamped
   * with the set they were matched against; an edited list is 'local' v0.
   */
  const activeParentSet = computed(() =>
    createParentSet({
      id: source.value?.id || 'local',
      version: source.value?.version ?? 0,
      name: source.value?.name || 'Local parent colours (unsaved)',
      parents: parentColors.value,
    })
  );

  const isDraft = computed(() => !source.value);

  /** Load saved parent colours from local storage (migrating id-less lists) or use defaults. */
  const loadParentColors = () => {
    if (!isBrowser()) return;
    try {
      const savedColors = localStorage.getItem('parentColors');
      if (savedColors) {
        const normalized = normalizeParentColors(JSON.parse(savedColors));
        parentColors.value = normalized.length ? normalized : defaultParentColors();
        const savedSource = localStorage.getItem('parentColorsSource');
        // Lists saved before sources existed are edited css-32 lists: a draft.
        source.value = savedSource ? JSON.parse(savedSource) : null;
      }
    } catch (error) {
      console.error('Error loading parent colors:', error);
      parentColors.value = defaultParentColors();
    }
  };

  const saveParentColors = () => {
    if (!isBrowser()) return;
    try {
      localStorage.setItem('parentColors', JSON.stringify(parentColors.value));
      localStorage.setItem('parentColorsSource', JSON.stringify(source.value));
    } catch (error) {
      console.error('Error saving parent colors:', error);
    }
  };

  /** Replace the list (normalised: ids kept, missing ids assigned). The list becomes a draft. */
  const updateParentColors = (newColors) => {
    parentColors.value = normalizeParentColors(newColors);
    source.value = null;
    saveParentColors();
  };

  /** Load a saved or built-in set ({ id, name, version, colors }) as the working list. */
  const loadParentSet = (set) => {
    const colors = normalizeParentColors(set.colors || set.parents || []);
    if (!colors.length) throw new Error('That set has no colours');
    parentColors.value = colors;
    source.value = { id: set.id, version: Number(set.version) || 0, name: set.name, builtin: Boolean(set.builtin) };
    saveParentColors();
  };

  /** After the working list was frozen as a version: it is now that version. */
  const markSavedAs = (set) => {
    source.value = { id: set.id, version: Number(set.version) || 0, name: set.name, builtin: false };
    saveParentColors();
  };

  const resetParentColors = () => {
    parentColors.value = defaultParentColors();
    source.value = { ...DEFAULT_SOURCE };
    saveParentColors();
  };

  /** Hex for a parent by name; '#CCCCCC' when the name is not in the list. */
  const getParentColorByName = (name) => {
    const color = parentColors.value.find((c) => c.name === name);
    return color ? color.hex : '#CCCCCC';
  };

  if (isBrowser()) {
    loadParentColors();
  } else {
    parentColors.value = defaultParentColors();
    source.value = { ...DEFAULT_SOURCE };
  }

  // For client-side hydration, load colours once mounted. Only register the hook
  // when called from a component setup (the reset handler calls this inside a
  // click handler, where onMounted would just warn).
  if (getCurrentInstance()) {
    onMounted(() => {
      loadParentColors();
    });
  }

  return {
    parentColors,
    source,
    activeParentSet,
    isDraft,
    updateParentColors,
    loadParentSet,
    markSavedAs,
    resetParentColors,
    getParentColorByName
  };
}
