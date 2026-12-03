/**
 * useColorUtils.js — presentation helpers for colours
 *
 * CSS classes for a confidence or a distance, colour names (from the
 * colour survey), and a colour-space breakdown for tooltips. Matching itself
 * lives in color/ (Comparers, Assignment); nothing here ranks or matches.
 */

import chroma from 'chroma-js';
import { colorName } from 'image-colors-core';

export function useColorUtils() {
  /**
   * Get a confidence class based on a distance or confidence value
   * @param {number} value - The distance or confidence value
   * @param {boolean} isConfidence - Whether the value is a confidence (true) or distance (false)
   * @returns {string} CSS class
   */
  const getConfidenceClass = (value, isConfidence = false) => {
    if (value === undefined || value === null) return 'text-gray-400';

    // If value is a confidence percentage
    if (isConfidence) {
      if (value >= 95) return 'text-green-600 font-medium';
      if (value >= 85) return 'text-green-500';
      if (value >= 70) return 'text-yellow-600';
      if (value >= 50) return 'text-orange-500';
      return 'text-red-500';
    }

    // If value is a distance (lower is better)
    if (value < 2) return 'text-green-600 font-medium';
    if (value < 5) return 'text-green-500';
    if (value < 10) return 'text-yellow-600';
    if (value < 20) return 'text-orange-500';
    return 'text-red-500';
  };

  /**
   * Calculate normalized color information in different color spaces
   * @param {string} hexColor - Hex color code
   * @returns {Object} Normalized color information
   */
  const calculateColorInfo = (hexColor) => {
    try {
      const color = chroma(hexColor);
      const rgb = color.rgb();
      const lab = color.lab();
      const hsl = color.hsl();

      return {
        hex: hexColor,
        rgb: { r: rgb[0], g: rgb[1], b: rgb[2] },
        lab: { l: lab[0], a: lab[1], b: lab[2] },
        hsl: {
          h: isNaN(hsl[0]) ? 0 : hsl[0],
          s: isNaN(hsl[1]) ? 0 : hsl[1],
          l: isNaN(hsl[2]) ? 0 : hsl[2]
        }
      };
    } catch (e) {
      console.error('Error calculating color info:', e);
      return {
        hex: hexColor,
        rgb: { r: 0, g: 0, b: 0 },
        lab: { l: 0, a: 0, b: 0 },
        hsl: { h: 0, s: 0, l: 0 }
      };
    }
  };

  /**
   * What people call a colour ("dusty blue", "dark taupe"), from the xkcd
   * colour survey. One naming source for the whole app (color/names.js).
   * @param {string} hexColor - Hex color code
   * @returns {string} Human-readable colour name
   */
  const getColorDescription = (hexColor) => colorName(hexColor);

  /**
   * Get human-readable description of a distance (lower is better)
   * @param {number} score - Distance
   * @returns {string} Human-readable match description
   */
  const getConfidenceDescription = (score) => {
    if (score === undefined || score === null) return 'Unknown';
    if (score < 2) return 'Excellent match';
    if (score < 5) return 'Good match';
    if (score < 10) return 'Acceptable match';
    if (score < 20) return 'Fair match';
    return 'Poor match';
  };

  return {
    getConfidenceClass,
    calculateColorInfo,
    getColorDescription,
    getConfidenceDescription
  };
}
