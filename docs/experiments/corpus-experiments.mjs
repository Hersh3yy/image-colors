import chroma from 'chroma-js';
import { kmeans } from 'ml-kmeans';
import { readFileSync } from 'node:fs';
import { parentColors as css32 } from '../../data/colors.js';
const corpus = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const xkcd = new Map(readFileSync(process.argv[3], 'utf8').split('\n').filter(l => /^[a-z]/.test(l)).map(l => { const [n, h] = l.trim().split(/\t+/); return [n, h]; }));
const sw = corpus.flatMap(img => img.colors.filter(c => c.hex).map(c => ({ ...c, img: img.title })));
const totalPct = sw.reduce((s, c) => s + c.pct, 0);
console.log(`corpus: ${corpus.length} paintings, ${sw.length} swatches`);

const alias = { 'Gray': 'grey', 'Dark Gray': 'dark grey' };
const xkcd32 = css32.map(p => ({ name: p.name, hex: xkcd.get(alias[p.name] || p.name.toLowerCase()) }));
const de00 = (a, b) => chroma.deltaE(a, b);
const okl = (a, b) => { const x = chroma(a).oklab(), y = chroma(b).oklab(); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const cie76 = (a, b) => { const x = chroma(a).lab(), y = chroma(b).lab(); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const rank = (hex, anchors, metric) => anchors.map(a => ({ ...a, d: metric(hex, a.hex) })).sort((x, y) => x.d - y.d);
const shareTable = (assign) => { const t = {}; sw.forEach((c, i) => { t[assign[i]] = (t[assign[i]] || 0) + c.pct; }); return Object.entries(t).sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${(100 * v / totalPct).toFixed(1)}%`); };

// A. how much of the stored corpus reproduces with the 32-list + ΔE00 (the rest was analysed with other lists)
const a = sw.map(c => rank(c.hex, css32, de00)[0]);
const agree = sw.filter((c, i) => c.parent === a[i].name).length;
console.log(`\nA. stored parent == css32/ΔE00 nearest for ${agree}/${sw.length} swatches (${(100 * agree / sw.length).toFixed(0)}%); the rest were analysed against other parent lists`);

// B. anchors: css hexes vs human (xkcd) hexes for the SAME 32 names
const b = sw.map(c => rank(c.hex, xkcd32, de00)[0]);
const changed = sw.filter((c, i) => a[i].name !== b[i].name).length;
console.log(`\nB. same 32 names, human centroids instead of CSS hexes: ${changed}/${sw.length} swatches change parent (${(100 * changed / sw.length).toFixed(0)}%)`);
console.log('   css32  top: ' + shareTable(a.map(x => x.name)).slice(0, 10).join(', '));
console.log('   xkcd32 top: ' + shareTable(b.map(x => x.name)).slice(0, 10).join(', '));
const achro = ['Black', 'Dark Gray', 'Gray', 'Silver', 'White'];
const achShare = (as) => 100 * sw.reduce((s, c, i) => s + (achro.includes(as[i].name) ? c.pct : 0), 0) / totalPct;
console.log(`   surface landing in the 5 achromatic parents: css32 ${achShare(a).toFixed(1)}%  vs xkcd32 ${achShare(b).toFixed(1)}%`);
console.log(`   mean ΔE00 to chosen parent: css32 ${(a.reduce((s, x) => s + x.d, 0) / sw.length).toFixed(1)}  xkcd32 ${(b.reduce((s, x) => s + x.d, 0) / sw.length).toFixed(1)}`);

// C. metric swap with the same anchors
const c1 = sw.map(c => rank(c.hex, css32, okl)[0]), c2 = sw.map(c => rank(c.hex, css32, cie76)[0]);
console.log(`\nC. same css32 anchors, different metric → disagreement with ΔE00: OKLab-Euclid ${(100 * sw.filter((c, i) => a[i].name !== c1[i].name).length / sw.length).toFixed(0)}%, CIE76 ${(100 * sw.filter((c, i) => a[i].name !== c2[i].name).length / sw.length).toFixed(0)}%`);

// D. margins: how often is the choice a near-tie
const margins = sw.map(c => { const r = rank(c.hex, css32, de00); return r[1].d - r[0].d; });
const lt = (t) => (100 * margins.filter(m => m < t).length / margins.length).toFixed(0);
console.log(`\nD. margin between best and 2nd-best parent (css32/ΔE00): <1 ΔE ${lt(1)}%, <2 ${lt(2)}%, <3 ${lt(3)}%, <5 ${lt(5)}% of swatches are near-ties`);

// E. what "problematic" catches
const ds = a.map(x => x.d);
const gt = (t) => (100 * ds.filter(d => d > t).length / ds.length).toFixed(0);
console.log(`\nE. swatches with parent ΔE00 > 10: ${gt(10)}%, > 15: ${gt(15)}%, > 20: ${gt(20)}%, > 26.1 (= confidence < 20, today's "problematic" cut): ${gt(26.1)}%`);

// F. data-driven parents: weighted k-means on the swatches themselves, named from the human survey
const rows = [], w = [];
sw.forEach(c => { const n = Math.max(1, Math.round(c.pct)); const lab = chroma(c.hex).lab(); for (let i = 0; i < n; i++) rows.push(lab); });
for (const k of [16, 24]) {
  const km = kmeans(rows, k, { initialization: 'kmeans++', maxIterations: 60, seed: 42 });
  const share = new Array(k).fill(0); km.clusters.forEach(ci => share[ci]++);
  const cents = km.centroids.map((lab, i) => { const hex = chroma.lab(...lab).hex(); const nm = [...xkcd.entries()].map(([n, h]) => ({ n, d: de00(hex, h) })).sort((x, y) => x.d - y.d)[0]; const css = rank(hex, css32, de00)[0]; return { hex, share: 100 * share[i] / rows.length, nm, css }; }).sort((x, y) => y.share - x.share);
  console.log(`\nF. ${k} parents derived from the corpus itself (weighted k-means in Lab), auto-named from the survey:`);
  cents.forEach(c => console.log(`   ${c.hex}  ${c.share.toFixed(1).padStart(4)}%  "${c.nm.n}" (ΔE ${c.nm.d.toFixed(1)})   nearest css32: ${c.css.name} (ΔE ${c.css.d.toFixed(1)})`));
  const nn = cents.map(c => Math.min(...cents.filter(o => o !== c).map(o => de00(c.hex, o.hex))));
  console.log(`   nearest-neighbour ΔE between derived parents: min ${Math.min(...nn).toFixed(1)}, median ${nn.sort((x, y) => x - y)[Math.floor(nn.length / 2)].toFixed(1)}`);
}
