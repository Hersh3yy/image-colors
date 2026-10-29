/**
 * useColorUtils.js — presentation helpers for colours
 *
 * CSS classes for a confidence or a distance, human-readable colour
 * descriptions, and a colour-space breakdown for tooltips. Matching itself
 * lives in color/ (Comparers, Assignment); nothing here ranks or matches.
 */

import chroma from 'chroma-js';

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
   * Get user-friendly color description based on HSL values
   * @param {string} hexColor - Hex color code
   * @returns {string} Human-readable color description
   */
  const getColorDescription = (hexColor) => {
    if (!hexColor) return 'color';

    try {
      const color = chroma(hexColor);
      const [h, s, l] = color.hsl();

      const hue = isNaN(h) ? 0 : h;
      const saturation = isNaN(s) ? 0 : s;
      const lightness = isNaN(l) ? 0 : l;

      let lightnessDesc = '';
      if (lightness < 0.15) lightnessDesc = 'very dark';
      else if (lightness < 0.35) lightnessDesc = 'dark';
      else if (lightness > 0.85) lightnessDesc = 'very light';
      else if (lightness > 0.65) lightnessDesc = 'light';
      else lightnessDesc = 'medium';

      let saturationDesc = '';
      if (saturation < 0.1) saturationDesc = 'neutral';
      else if (saturation < 0.3) saturationDesc = 'muted';
      else if (saturation > 0.8) saturationDesc = 'vibrant';
      else if (saturation > 0.5) saturationDesc = 'rich';
      else saturationDesc = '';

      let hueDesc = '';
      if (saturation < 0.1) {
        if (lightness < 0.15) hueDesc = 'black';
        else if (lightness > 0.85) hueDesc = 'white';
        else hueDesc = 'gray';
      } else if (hue >= 350 || hue < 10) hueDesc = 'red';
      else if (hue >= 10 && hue < 45) {
        if (lightness < 0.4 && saturation < 0.6) hueDesc = 'brown';
        else hueDesc = 'orange';
      }
      else if (hue >= 45 && hue < 70) hueDesc = 'yellow';
      else if (hue >= 70 && hue < 160) hueDesc = 'green';
      else if (hue >= 160 && hue < 190) hueDesc = 'teal';
      else if (hue >= 190 && hue < 250) hueDesc = 'blue';
      else if (hue >= 250 && hue < 290) hueDesc = 'purple';
      else if (hue >= 290 && hue < 320) hueDesc = 'violet';
      else if (hue >= 320 && hue < 350) hueDesc = 'pink';

      const parts = [lightnessDesc, saturationDesc, hueDesc].filter(part => part);
      return parts.join(' ');
    } catch (error) {
      console.error('Error generating color description:', error);
      return 'color';
    }
  };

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
