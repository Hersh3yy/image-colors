import { ref } from 'vue';
import { analyzeBlob } from 'image-colors-core/browser';
// The reference (Pantone-like) list colours are named from. The core takes it
// as a parameter, so another list in the same format can take its place.
import { REFERENCE_COLORS } from '@/services/referenceList';

/**
 * Extract and match one image file with the core: every list it matches
 * against (parent colours, reference colours, corrections) is handed in here.
 * Exported so scripts/reanalyse-v1 runs the very same call in a browser.
 */
export const analyzeImage = (file, parentColors, analysisSettings, judgements) =>
  analyzeBlob(file, { parentSet: parentColors, referenceColors: REFERENCE_COLORS, judgements }, analysisSettings);

/**
 * Composable for handling image analysis operations
 * @returns {Object} - Image analysis state and functions
 */
export function useImageAnalysis() {
  // State
  const isProcessing = ref(false);
  const error = ref(null);
  const processedImages = ref([]);
  const analysisStatus = ref({
    total: 0,
    current: 0,
    failed: []
  });

  /**
   * Analyze new images with the given settings
   * @param {Object} params - Analysis parameters
   * @param {Array} params.files - Image files to analyze
   * @param {Array} params.parentColors - Parent colors to match against
   * @param {Object} params.analysisSettings - Analysis settings
   * @param {Object} params.activePreset - Active preset if any
   * @param {Array} params.activePresetImages - Images in active preset
   */
  const handleAnalysis = async ({ files, parentColors, analysisSettings, activePreset, activePresetImages, judgements = [] }) => {
    if (!files?.length) return;
    
    isProcessing.value = true;
    error.value = null;

    // Setup analysis status tracking
    analysisStatus.value = {
      total: files.length,
      current: 0,
      failed: []
    };

    try {
      // Process each file
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const sourceImage = URL.createObjectURL(file);

        try {
          console.log(`Analyzing image ${i+1}/${files.length}: ${file.name}`);
          
          // Pass the whole settings object: the core maps every setting
          // (incl. maxImageSize, maxIterations, reproducibleRuns) to options.
          const result = await analyzeImage(file, parentColors, analysisSettings, judgements);

          // Create a new image object with analysis results
          const newImage = {
            name: file.name,
            sourceImage,
            colors: result.colors,
            analysisSettings: result.analysisSettings,
            metadata: result.metadata,
            timestamp: Date.now(),
            index: processedImages.value.length + i + 1
          };

          // Add to appropriate collection
          if (activePreset) {
            activePresetImages.push(newImage);
            activePresetImages.sort((a, b) => b.timestamp - a.timestamp);
          } else {
            processedImages.value.push(newImage);
            processedImages.value.sort((a, b) => b.timestamp - a.timestamp);
          }

          analysisStatus.value.current++;
        } catch (err) {
          analysisStatus.value.failed.push(file.name);
          console.error(`Failed to analyze ${file.name}:`, err);
        }
      }
    } finally {
      isProcessing.value = false;
      
      // Reset status after a delay
      setTimeout(() => {
        analysisStatus.value = {
          total: 0,
          current: 0,
          failed: []
        };
      }, 3000);
    }
  };

  /**
   * Reanalyze an existing image with new settings
   * @param {Object} image - Image to reanalyze
   * @param {Array} parentColors - Parent colors to match against
   * @param {Object} analysisSettings - Analysis settings
   * @param {Object} activePreset - Active preset if any
   * @param {Array} activePresetImages - Images in active preset
   */
  const handleReanalysis = async (image, parentColors, analysisSettings, activePreset, activePresetImages, judgements = []) => {
    isProcessing.value = true;
    error.value = null;

    try {
      console.log(`Reanalyzing image: ${image.name}`);
      
      // Fetch the image blob from the source URL
      const response = await fetch(image.sourceImage);
      const blob = await response.blob();
      const file = new File([blob], image.name, { type: blob.type });

      // Reanalyze with current settings
      const result = await analyzeImage(file, parentColors, analysisSettings, judgements);

      // Create updated image object, preserving the original timestamp to maintain position
      const updatedImage = {
        ...image,
        colors: result.colors,
        analysisSettings: result.analysisSettings,
        metadata: result.metadata,
        // Keep the original timestamp to preserve position in the list
        timestamp: image.timestamp,
        // Add a reanalysis timestamp for tracking purposes
        lastReanalyzed: Date.now()
      };

      // Replace in appropriate collection without sorting
      const targetArray = activePreset ? activePresetImages : processedImages.value;
      const index = targetArray.findIndex((img) => img.name === image.name);
      
      if (index !== -1) {
        // Replace the image at the same index to preserve position
        targetArray[index] = updatedImage;
        console.log(`Updated image at index ${index}, position preserved`);
      }
      
      // Don't sort after reanalysis to preserve the original position
      // The image will stay in its current position in the list
    } catch (err) {
      error.value = err.message || "Failed to reanalyze image";
      console.error("Reanalysis error:", err);
    } finally {
      isProcessing.value = false;
    }
  };

  return {
    isProcessing,
    error,
    processedImages,
    analysisStatus,
    handleAnalysis,
    handleReanalysis
  };
} 