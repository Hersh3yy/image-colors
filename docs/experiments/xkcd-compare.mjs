import chroma from 'chroma-js';
import { readFileSync } from 'node:fs';
import { parentColors } from '../../data/colors.js';
const file = process.argv[2];
const xkcd = new Map(readFileSync(file, 'utf8').split('\n').filter(l => /^[a-z]/.test(l)).map(l => { const [name, hex] = l.trim().split(/\t+/); return [name, hex]; }));
console.log('xkcd names loaded:', xkcd.size);
console.log('\n== CSS/X11 parent hex vs what ~200k survey participants mean by the same name (xkcd colour survey, CC0) ==');
const alias = { 'Gray': 'grey', 'Dark Gray': 'dark grey' };
let sum = 0, n = 0;
for (const p of parentColors) {
  const key = alias[p.name] || p.name.toLowerCase();
  const human = xkcd.get(key);
  if (!human) { console.log(`  ${p.name.padEnd(13)} ${p.hex}  (no xkcd entry for "${key}")`); continue; }
  const d = chroma.deltaE(p.hex, human);
  sum += d; n++;
  console.log(`  ${p.name.padEnd(13)} css ${p.hex}  human ${human}  ΔE00 ${d.toFixed(1).padStart(5)} ${d > 10 ? ' <-- different colour' : ''}`);
}
console.log(`  mean ΔE00 between the CSS anchor and the human centroid: ${(sum / n).toFixed(1)} over ${n} names`);
