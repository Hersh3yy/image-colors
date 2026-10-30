/**
 * useParentColors.js — the active parent colours (the list the app matches
 * against), shared app-wide and persisted in localStorage.
 *
 * Every parent carries a STABLE ID. Edits and deletes go by id, never by name
 * (names get edited) and never by position. The defaults are the css-32 set
 * from color/parentSets; lists saved before ids existed are migrated on load.
 */

import { onMounted, getCurrentInstance } from 'vue';
import { useState } from '#app';
import { CSS32_PARENTS } from '@/color/parentSets/css32';
import { slugify } from '@/color/parentSet';
import { isValidColor, normalizeHex } from '@/color/space';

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

  const isBrowser = () => typeof window !== 'undefined' && window.localStorage;

  /** Load saved parent colours from local storage (migrating id-less lists) or use defaults. */
  const loadParentColors = () => {
    if (!isBrowser()) return;
    try {
      const savedColors = localStorage.getItem('parentColors');
      if (savedColors) {
        const normalized = normalizeParentColors(JSON.parse(savedColors));
        parentColors.value = normalized.length ? normalized : defaultParentColors();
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
    } catch (error) {
      console.error('Error saving parent colors:', error);
    }
  };

  /** Replace the list (normalised: ids kept, missing ids assigned). */
  const updateParentColors = (newColors) => {
    parentColors.value = normalizeParentColors(newColors);
    saveParentColors();
  };

  const resetParentColors = () => {
    parentColors.value = defaultParentColors();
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
    updateParentColors,
    resetParentColors,
    getParentColorByName
  };
}
