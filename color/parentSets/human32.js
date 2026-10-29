// The same 32 names with the colour people actually mean by them: the centroid of
// each name in the xkcd colour survey (https://xkcd.com/color/rgb.txt, CC0,
// ~200 000 participants). 13 of the 32 sit more than 10 ΔE₀₀ from the CSS hex
// of the same name (docs/v2-core-audit-and-plan.md §3.1).
import { createParentSet } from '../parentSet.js';

export const HUMAN32_PARENTS = [
  { id: 'red', name: 'Red', hex: '#E50000' }, { id: 'dark-red', name: 'Dark Red', hex: '#840000' },
  { id: 'salmon', name: 'Salmon', hex: '#FF796C' }, { id: 'pink', name: 'Pink', hex: '#FF81C0' },
  { id: 'hot-pink', name: 'Hot Pink', hex: '#FF028D' }, { id: 'orange', name: 'Orange', hex: '#F97306' },
  { id: 'dark-orange', name: 'Dark Orange', hex: '#C65102' }, { id: 'coral', name: 'Coral', hex: '#FC5A50' },
  { id: 'gold', name: 'Gold', hex: '#DBB40C' }, { id: 'yellow', name: 'Yellow', hex: '#FFFF14' },
  { id: 'lime', name: 'Lime', hex: '#AAFF32' }, { id: 'green', name: 'Green', hex: '#15B01A' },
  { id: 'forest-green', name: 'Forest Green', hex: '#06470C' }, { id: 'olive', name: 'Olive', hex: '#6E750E' },
  { id: 'mint', name: 'Mint', hex: '#9FFEB0' }, { id: 'teal', name: 'Teal', hex: '#029386' },
  { id: 'cyan', name: 'Cyan', hex: '#00FFFF' }, { id: 'sky-blue', name: 'Sky Blue', hex: '#75BBFD' },
  { id: 'light-blue', name: 'Light Blue', hex: '#95D0FC' }, { id: 'blue', name: 'Blue', hex: '#0343DF' },
  { id: 'navy', name: 'Navy', hex: '#01153E' }, { id: 'purple', name: 'Purple', hex: '#7E1E9C' },
  { id: 'violet', name: 'Violet', hex: '#9A0EEA' }, { id: 'magenta', name: 'Magenta', hex: '#C20078' },
  { id: 'brown', name: 'Brown', hex: '#653700' }, { id: 'chocolate', name: 'Chocolate', hex: '#3D1C02' },
  { id: 'tan', name: 'Tan', hex: '#D1B26F' }, { id: 'white', name: 'White', hex: '#FFFFFF' },
  { id: 'silver', name: 'Silver', hex: '#C5C9C7' }, { id: 'gray', name: 'Gray', hex: '#929591' },
  { id: 'dark-gray', name: 'Dark Gray', hex: '#363737' }, { id: 'black', name: 'Black', hex: '#000000' },
];

export const human32 = createParentSet({
  id: 'human-32',
  version: 1,
  name: 'Human colour names (xkcd survey)',
  parents: HUMAN32_PARENTS,
  derivedFrom: 'xkcd colour survey centroids (CC0)',
  notes: 'Same names as css-32, hexes replaced by what survey participants mean by each name. Source: https://xkcd.com/color/rgb.txt',
  createdAt: '2026-10-30T00:00:00.000Z',
});
