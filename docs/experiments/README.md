# Experiments behind `docs/v2-core-audit-and-plan.md`

Measured 2026-10-30. All Node scripts run from the repo root (they import `data/colors.js` and the reference list from `image-colors-core/reference-list` and need `node_modules`).

```bash
node docs/experiments/parent-analysis.mjs                      # §3.2: how the 32 anchors carve colour
curl -sSL -o /tmp/xkcd-rgb.txt https://xkcd.com/color/rgb.txt    # CC0 survey centroids
node docs/experiments/xkcd-compare.mjs /tmp/xkcd-rgb.txt         # §3.1: CSS hex vs human hex per name
node docs/experiments/corpus-experiments.mjs corpus.json /tmp/xkcd-rgb.txt   # §3.3 + §3.5 on the real paintings
```

`corpus.json` is a dump of every processed image's palette from prod VAMS. It is the client's (Itamar's) data: **do not commit it**. Produce it with `vams/vams-dump.php`, run inside the VAMS repo with the production DB env exported (read-only):

```bash
cd ~/Code/VAMS && php artisan tinker --execute 'include "/absolute/path/to/docs/experiments/vams/vams-dump.php";'
```

`vams/vams-stats.php` prints the per-parent table (count, surface share, mean ΔE, >20) the same way.
