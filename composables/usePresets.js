/**
 * usePresets.js — the saved Presets, the one that is loaded, and saving.
 *
 * One shared state for the whole app (useState): app.vue, the controls panel
 * and the preset view each used to get their own copy from every call, so the
 * progress of a save was counted in a copy nobody showed.
 *
 * A save is all or nothing: every image that is not in storage yet is uploaded
 * first, and the Preset is only written when all of them made it.
 */

import axios from "axios";
import { useState } from '#app';
import { uploadImage } from "@/services/imageService";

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

  const handleLoadPreset = (preset) => {
    if (!preset) return;

    activePreset.value = preset;
    const images = preset.attributes?.processed_images || preset.processed_images || [];
    activePresetImages.value = Array.isArray(images)
      ? images
      : typeof images === "string"
        ? JSON.parse(images)
        : [];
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

  const handleSaveAsPreset = async (presetData, onSuccess, onError) => {
    presetStatus.value = { ...idlePresetStatus(), isCreating: true, total: presetData.images.length };

    try {
      const images = await storeImages(presetData.images, presetData.name);
      await http.post(`${NETLIFY_FUNCTIONS_BASE}/presets`, presetPayload(presetData.name, images), {
        headers: { "Content-Type": "application/json" },
        timeout: 60000,
      });
      onSuccess("Preset created successfully");
      await loadPresets();
    } catch (error) {
      console.error("Failed to create preset:", error);
      onError(`Failed to create preset: ${reason(error)}`);
    } finally {
      presetStatus.value = idlePresetStatus();
    }
  };

  const handleSavePreset = async (images, onSuccess, onError) => {
    presetStatus.value = { ...idlePresetStatus(), isUpdating: true, total: images.length };

    try {
      const presetId = activePreset.value?.id;
      if (!presetId) throw new Error("Missing preset ID");
      const name = activePreset.value.attributes.Name;

      const stored = await storeImages(images, name);
      await http.put(`${NETLIFY_FUNCTIONS_BASE}/presets/${presetId}`, presetPayload(name, stored), {
        headers: { "Content-Type": "application/json" },
        timeout: 30000,
      });
      onSuccess("Preset saved successfully");
      await loadPresets();
    } catch (error) {
      console.error("Preset save error:", error);
      onError(`Failed to save preset: ${reason(error)}`);
    } finally {
      presetStatus.value = idlePresetStatus();
    }
  };

  const handleDeletePreset = async (onSuccess, onError) => {
    try {
      await http.delete(`${NETLIFY_FUNCTIONS_BASE}/presets`, { params: { presetId: activePreset.value.id } });
      activePreset.value = null;
      activePresetImages.value = [];
      await loadPresets();
      onSuccess("Preset deleted successfully");
    } catch (err) {
      onError("Failed to delete preset");
      console.error("Preset deletion error:", err);
    }
  };

  return {
    presets,
    activePreset,
    activePresetImages,
    presetStatus,
    loadPresets,
    handleLoadPreset,
    handleSaveAsPreset,
    handleSavePreset,
    handleDeletePreset
  };
};
