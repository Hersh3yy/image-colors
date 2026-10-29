import chroma from 'chroma-js';
import { parentColors } from '../../data/colors.js';
import { readFileSync } from 'node:fs';
const pantone = JSON.parse(readFileSync(new URL('../../assets/processed_colors.json', import.meta.url), 'utf8'));
const dE = (a, b) => chroma.deltaE(a, b);

// 1. neighbour distances among the 32 parents
console.log('== 1. Parent pairs closer than ΔE00 10 (should not exist in a good anchor set) ==');
const pairs = [];
for (let i = 0; i < parentColors.length; i++) for (let j = i + 1; j < parentColors.length; j++) {
  const d = dE(parentColors[i].hex, parentColors[j].hex);
  pairs.push({ a: parentColors[i].name, b: parentColors[j].name, d });
}
pairs.sort((x, y) => x.d - y.d);
pairs.filter(p => p.d < 10).forEach(p => console.log(`  ${p.a} ~ ${p.b}: ${p.d.toFixed(1)}`));
console.log('  median nearest-neighbour distance:', (() => {
  const nn = parentColors.map(p => Math.min(...parentColors.filter(q => q !== p).map(q => dE(p.hex, q.hex))));
  nn.sort((a, b) => a - b); return nn[Math.floor(nn.length / 2)].toFixed(1);
})());

// 2. catchment over the 2310 reference (TCX) colours = proxy for real-world material colours
console.log('\n== 2. Nearest parent for each of the 2310 reference colours (how the 32 anchors carve real-world colour) ==');
const count = Object.fromEntries(parentColors.map(p => [p.name, { n: 0, sum: 0, max: 0 }]));
let far = 0;
for (const c of pantone) {
  let best = null, bd = Infinity;
  for (const p of parentColors) { const d = dE('#' + c.hex, p.hex); if (d < bd) { bd = d; best = p; } }
  count[best.name].n++; count[best.name].sum += bd; count[best.name].max = Math.max(count[best.name].max, bd);
  if (bd > 20) far++;
}
Object.entries(count).sort((a, b) => b[1].n - a[1].n).forEach(([name, s]) =>
  console.log(`  ${name.padEnd(13)} ${String(s.n).padStart(4)} (${(100 * s.n / pantone.length).toFixed(1).padStart(4)}%)  mean ΔE ${s.n ? (s.sum / s.n).toFixed(1) : '-'}  max ${s.max.toFixed(1)}`));
console.log(`  reference colours whose nearest parent is > ΔE 20 away: ${far} (${(100 * far / pantone.length).toFixed(1)}%)`);

// 3. colours a person names one way, the matcher another
console.log('\n== 3. Everyday colours → top-3 parents by ΔE00 ==');
const cases = {
  'beige #F5F5DC': '#F5F5DC', 'cream #FFFDD0': '#FFFDD0', 'ochre #CC7722': '#CC7722', 'raw umber #826644': '#826644',
  'burnt sienna #E97451': '#E97451', 'coffee brown #6F4E37': '#6F4E37', 'maroon #800000': '#800000', 'burgundy #800020': '#800020',
  'lavender #E6E6FA': '#E6E6FA', 'peach #FFDAB9': '#FFDAB9', 'khaki #C3B091': '#C3B091', 'mustard #E1AD01': '#E1AD01',
  'skin tone #C68642': '#C68642', 'pale skin #F1C27D': '#F1C27D', 'olive drab #6B8E23': '#6B8E23', 'sage #9CAF88': '#9CAF88',
  'prussian blue #003153': '#003153', 'ultramarine #120A8F': '#120A8F', 'dark navy #1B1F3B': '#1B1F3B', 'charcoal #36454F': '#36454F',
  'bone white #E3DAC9': '#E3DAC9', 'ivory black #231F20': '#231F20', 'vermilion #E34234': '#E34234', 'terracotta #E2725B': '#E2725B',
  'lead-tin yellow #F4E04D': '#F4E04D', 'viridian #40826D': '#40826D', 'dusty rose #DCAE96': '#DCAE96', 'mauve #E0B0FF': '#E0B0FF',
};
for (const [label, hex] of Object.entries(cases)) {
  const ranked = parentColors.map(p => ({ name: p.name, d: dE(hex, p.hex) })).sort((a, b) => a.d - b.d).slice(0, 3);
  console.log(`  ${label.padEnd(24)} → ${ranked.map(r => `${r.name} ${r.d.toFixed(1)}`).join(' | ')}`);
}

// 4. the same for a near-uniform sample of the sRGB cube (Voronoi volume per parent)
console.log('\n== 4. Share of the sRGB cube (4096 samples) nearest to each parent ==');
const vol = Object.fromEntries(parentColors.map(p => [p.name, 0]));
let total = 0;
for (let r = 8; r < 256; r += 16) for (let g = 8; g < 256; g += 16) for (let b = 8; b < 256; b += 16) {
  const hex = chroma(r, g, b).hex(); let best = null, bd = Infinity;
  for (const p of parentColors) { const d = dE(hex, p.hex); if (d < bd) { bd = d; best = p; } }
  vol[best.name]++; total++;
}
console.log('  ' + Object.entries(vol).sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${(100 * v / total).toFixed(1)}%`).join(', '));
