/**
 * usePresets.js — the saved Presets, the one that is loaded, and saving.
 *
 * One shared state for the whole app (useState): app.vue, the controls panel
 * and the preset view each used to get their own copy from every call, so the
 * progress of a save was counted in a copy nobody showed.
 *
 * A save is all or nothing: every image that is not in storage yet is uploaded
 * first, and the Preset is only written when all of them made it.
 *
 * saveAsPreset, savePreset and deletePreset each resolve when the work is
 * done, with true or false, and say what happened themselves (useNotifications).
 * So a button can wait for them and show that it is busy.
 */

import axios from "axios";
import { computed, nextTick } from 'vue';
import { useState } from '#app';
import { uploadImage } from "@/services/imageService";
import { useNotifications } from './useNotifications';

const NETLIFY_FUNCTIONS_BASE = "/.netlify/functions";
const UPLOAD_CHUNK = 5;

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Retry what can succeed on a second try (network, 5xx); a refusal (401 not
// logged in, 413 too large, 415 not an image) will not, so it fails at once.
const retryOperation = async (operation, maxRetries = 3, delayMs = 1000) => {
  let lastError;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (error.status >= 400 && error.status < 500) break;
      if (attempt < maxRetries) {
        await delay(delayMs * attempt);
      }
    }
  }
  throw lastError;
};

/** Nothing is being saved: the state the status returns to after every save. */
export const idlePresetStatus = () => ({
  isCreating: false,
  isUpdating: false,
  isDeleting: false,
  total: 0,     // images in the save
  current: 0,   // images dealt with so far (already stored, or uploaded now)
  failed: []    // names of images that could not be uploaded
});

/** True when the image's file already sits in storage (a web address, not a blob: of this browser). */
export const isStoredImage = (image) => /^https?:\/\//.test(image?.sourceImage || '');

/** What the server said, or else what the network said. */
const reason = (error) => error?.response?.data?.message || error?.message || 'unknown error';

/**
 * @param {Object} [deps]            only tests pass these
 * @param {Object} [deps.http]       client with get/post/put/delete (axios)
 * @param {Function} [deps.upload]   (image, presetName) => image with a stored sourceImage
 * @param {number} [deps.retryDelayMs]
 */
export const usePresets = ({ http = axios, upload = uploadImage, retryDelayMs = 1000 } = {}) => {
  const presets = useState('presets', () => []);
  const activePreset = useState('activePreset', () => null);
  const activePresetImages = useState('activePresetImages', () => []);
  const presetStatus = useState('presetStatus', idlePresetStatus);
  // The loaded Preset's images as they were when loaded or last saved, as text.
  const savedSnapshot = useState('activePresetSnapshot', () => '[]');
  const { notify } = useNotifications();

  /**
   * The loaded Preset shows something that is not saved: a correction, a
   * re-match, a re-analysis, an added or removed image.
   */
  const hasUnsavedChanges = computed(() => Boolean(activePreset.value) && JSON.stringify(activePresetImages.value) !== savedSnapshot.value);

  /** A save or a delete is running: nothing else may start until it is done. */
  const isBusy = () => presetStatus.value.isCreating || presetStatus.value.isUpdating || presetStatus.value.isDeleting;

  // The functions check the session cookie set at login (see useAuth); the
  // browser sends it along by itself, so there is no token to pass around.

  const loadPresets = async () => {
    try {
      const response = await http.get(`${NETLIFY_FUNCTIONS_BASE}/presets`);
      const list = response.data?.data;
      presets.value = Array.isArray(list) ? list : [];
    } catch (err) {
      console.error("Failed to load presets:", err);
    }
  };

  /**
   * Put a Preset on screen. Its images are a copy: what is changed on screen
   * (a correction, a re-match, a removed image) stays out of the list of saved
   * Presets until it is saved, so loading the Preset again gives the saved one.
   */
  const handleLoadPreset = (preset) => {
    if (!preset) return;

    activePreset.value = preset;
    const images = preset.attributes?.processed_images || preset.processed_images || [];
    const list = Array.isArray(images)
      ? images
      : typeof images === "string"
        ? JSON.parse(images)
        : [];
    activePresetImages.value = JSON.parse(JSON.stringify(list));
    savedSnapshot.value = JSON.stringify(activePresetImages.value);
  };

  /**
   * After a write: the Preset that was written is the loaded one, and nothing
   * on screen counts as unsaved. When the images saved are the ones already on
   * screen they stay the same objects and only take their stored addresses, so
   * no image card and no chart is drawn again; images that were not in a
   * Preset yet are put on screen as stored.
   */
  const showSaved = async (id, name, onScreen, stored) => {
    activePreset.value =
      presets.value.find((p) => p.id === id) ||
      { id, attributes: { Name: name, processed_images: stored, sourceImage: stored[0]?.sourceImage || null } };
    if (onScreen === activePresetImages.value && onScreen.length === stored.length) {
      onScreen.forEach((image, index) => {
        if (image.sourceImage !== stored[index].sourceImage) image.sourceImage = stored[index].sourceImage;
      });
    } else {
      activePresetImages.value = stored;
    }
    savedSnapshot.value = JSON.stringify(activePresetImages.value);
    // Let the screen catch up first, so a message that follows is seen for its full time.
    await nextTick();
  };

  const validateImageData = (image) => {
    if (!image.name || !Array.isArray(image.colors) || !image.analysisSettings) {
      throw new Error(`Image ${image.name} is missing required data`);
    }
  };

  /** One image: counted as done when it is in storage, uploaded first when it is not. */
  const storeImage = async (image, presetName) => {
    if (!isStoredImage(image)) {
      try {
        image = await retryOperation(() => upload(image, presetName), 3, retryDelayMs);
      } catch (error) {
        presetStatus.value.failed.push(image.name);
        throw new Error(`"${image.name}" could not be uploaded (${error.message})`);
      }
    }
    presetStatus.value.current++;
    return { ...image };
  };

  /** Every image in storage, a few uploads at a time; stops at the first one that fails. */
  const storeImages = async (images, presetName) => {
    if (!images.length) throw new Error("there are no images to save");
    images.forEach(validateImageData);
    const stored = [];
    for (let i = 0; i < images.length; i += UPLOAD_CHUNK) {
      const results = await Promise.allSettled(images.slice(i, i + UPLOAD_CHUNK).map((image) => storeImage(image, presetName)));
      const failure = results.find((result) => result.status === 'rejected');
      if (failure) throw failure.reason;
      stored.push(...results.map((result) => result.value));
    }
    return stored;
  };

  const presetPayload = (name, images) => ({
    data: {
      Name: name,
      processed_images: images,
      sourceImage: images[0]?.sourceImage || null,
    },
  });

  /**
   * Save images as a new Preset, which then becomes the loaded one.
   * @returns {Promise<boolean>} true when it was written
   */
  const saveAsPreset = async ({ name, images }) => {
    if (isBusy()) return false;
    const presetName = String(name || '').trim();
    presetStatus.value = { ...idlePresetStatus(), isCreating: true, total: images.length };

    try {
      if (!presetName) throw new Error("the preset needs a name");
      const stored = await storeImages(images, presetName);
      const response = await http.post(`${NETLIFY_FUNCTIONS_BASE}/presets`, presetPayload(presetName, stored), {
        headers: { "Content-Type": "application/json" },
        timeout: 60000,
      });
      await loadPresets();
      // The new Preset is the loaded one from here on: the next "Save Changes"
      // goes to it, not to the Preset it was copied from.
      await showSaved(response?.data?.data?.id, presetName, images, stored);
      notify(`Preset "${presetName}" created and loaded`);
      return true;
    } catch (error) {
      console.error("Failed to create preset:", error);
      notify(`Failed to create preset: ${reason(error)}`, 'error');
      return false;
    } finally {
      presetStatus.value = idlePresetStatus();
    }
  };

  /**
   * Save the loaded Preset with these images (all of them: the stored set is replaced).
   * @returns {Promise<boolean>} true when it was written
   */
  const savePreset = async (images) => {
    if (isBusy()) return false;
    presetStatus.value = { ...idlePresetStatus(), isUpdating: true, total: images.length };

    try {
      const presetId = activePreset.value?.id;
      if (!presetId) throw new Error("no preset is loaded");
      const name = activePreset.value.attributes.Name;

      const stored = await storeImages(images, name);
      await http.put(`${NETLIFY_FUNCTIONS_BASE}/presets/${presetId}`, presetPayload(name, stored), {
        headers: { "Content-Type": "application/json" },
        timeout: 30000,
      });
      await loadPresets();
      // The images on screen now carry their stored addresses, so the next
      // save does not upload the same files again.
      await showSaved(presetId, name, images, stored);
      notify("Preset saved");
      return true;
    } catch (error) {
      console.error("Preset save error:", error);
      notify(`Failed to save preset: ${reason(error)}`, 'error');
      return false;
    } finally {
      presetStatus.value = idlePresetStatus();
    }
  };

  /**
   * Delete the loaded Preset and take it off the screen.
   * @returns {Promise<boolean>} true when it is gone
   */
  const deletePreset = async () => {
    if (isBusy() || !activePreset.value?.id) return false;
    presetStatus.value = { ...idlePresetStatus(), isDeleting: true };

    try {
      await http.delete(`${NETLIFY_FUNCTIONS_BASE}/presets`, { params: { presetId: activePreset.value.id } });
      activePreset.value = null;
      activePresetImages.value = [];
      savedSnapshot.value = '[]';
      await loadPresets();
      notify("Preset deleted");
      return true;
    } catch (error) {
      console.error("Preset deletion error:", error);
      notify(`Failed to delete preset: ${reason(error)}`, 'error');
      return false;
    } finally {
      presetStatus.value = idlePresetStatus();
    }
  };

  return {
    presets,
    activePreset,
    activePresetImages,
    presetStatus,
    hasUnsavedChanges,
    loadPresets,
    handleLoadPreset,
    saveAsPreset,
    savePreset,
    deletePreset
  };
};
