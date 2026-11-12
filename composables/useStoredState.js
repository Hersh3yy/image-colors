/**
 * useStoredState.js — shared state whose home is localStorage.
 *
 * Nuxt runs a useState initialiser on the server, where there is no
 * localStorage, and hands the result to the browser — which then never runs
 * the initialiser itself. Reading localStorage inside the initialiser
 * therefore yields the fallback on every page load, and the first write puts
 * that fallback back into localStorage over what was stored. This reads the
 * stored value in the browser instead: once per state, before anyone writes.
 */

import { useState } from '#app';

const canStore = () => typeof window !== 'undefined' && Boolean(window.localStorage);

/** The parsed value under a localStorage key, or undefined (nothing stored, unreadable, or no browser). */
export const readStored = (storageKey) => {
  if (!canStore()) return undefined;
  try {
    const raw = localStorage.getItem(storageKey);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
};

export const writeStored = (storageKey, value) => {
  if (!canStore()) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
  } catch (error) {
    console.error(`Could not store ${storageKey}:`, error);
  }
};

/**
 * @param {string} key          useState key (one shared ref per key)
 * @param {string} storageKey   localStorage key
 * @param {Function} fallback   () => value when nothing usable is stored
 * @param {Function} [revive]   (stored) => value; return undefined to reject what was stored
 */
export const useStoredState = (key, storageKey, fallback, revive = (stored) => stored) => {
  const state = useState(key, fallback);
  const fromStorage = useState(`${key}:fromStorage`, () => false);
  if (canStore() && !fromStorage.value) {
    fromStorage.value = true;
    const stored = readStored(storageKey);
    if (stored !== undefined) {
      const revived = revive(stored);
      if (revived !== undefined) state.value = revived;
    }
  }
  return state;
};
