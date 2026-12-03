// The 32 CSS/X11 colours the app shipped with (data/colors.js). Version 0:
// kept so every result analysed before versioning can be reproduced exactly.
import { createParentSet } from '../parentSet.js';

export const CSS32_PARENTS = [
  { name: 'Red', hex: '#FF0000' }, { name: 'Dark Red', hex: '#8B0000' }, { name: 'Salmon', hex: '#FA8072' },
  { name: 'Pink', hex: '#FFC0CB' }, { name: 'Hot Pink', hex: '#FF69B4' }, { name: 'Orange', hex: '#FFA500' },
  { name: 'Dark Orange', hex: '#FF8C00' }, { name: 'Coral', hex: '#FF7F50' }, { name: 'Gold', hex: '#FFD700' },
  { name: 'Yellow', hex: '#FFFF00' }, { name: 'Lime', hex: '#00FF00' }, { name: 'Green', hex: '#008000' },
  { name: 'Forest Green', hex: '#228B22' }, { name: 'Olive', hex: '#808000' }, { name: 'Mint', hex: '#98FB98' },
  { name: 'Teal', hex: '#008080' }, { name: 'Cyan', hex: '#00FFFF' }, { name: 'Sky Blue', hex: '#87CEEB' },
  { name: 'Light Blue', hex: '#ADD8E6' }, { name: 'Blue', hex: '#0000FF' }, { name: 'Navy', hex: '#000080' },
  { name: 'Purple', hex: '#800080' }, { name: 'Violet', hex: '#EE82EE' }, { name: 'Magenta', hex: '#FF00FF' },
  { name: 'Brown', hex: '#A52A2A' }, { name: 'Chocolate', hex: '#D2691E' }, { name: 'Tan', hex: '#D2B48C' },
  { name: 'White', hex: '#FFFFFF' }, { name: 'Silver', hex: '#C0C0C0' }, { name: 'Gray', hex: '#808080' },
  { name: 'Dark Gray', hex: '#404040' }, { name: 'Black', hex: '#000000' },
];

export const css32 = createParentSet({
  id: 'css-32',
  version: 0,
  name: 'CSS web colours (legacy)',
  parents: CSS32_PARENTS,
  derivedFrom: 'CSS/X11 named colours',
  notes: 'The original hardcoded list. Six anchors are pure primaries at maximum saturation.',
  createdAt: '2025-03-01T00:00:00.000Z',
});
