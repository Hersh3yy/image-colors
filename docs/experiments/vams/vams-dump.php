<?php
// Read-only: dump every processed image's palette (hex, share, stored parent match) to a local JSON file.
$t = \App\Models\EntryType::where('slug','processed-image')->first();
$out = [];
foreach (\App\Models\Entry::where('entry_type_id', $t->id)->get(['id','title','content','created_at']) as $e) {
  $c = is_array($e->content) ? $e->content : json_decode($e->content, true);
  $out[] = ['title' => $e->title, 'preset' => ($c['preset'] ?? [null])[0], 'created' => (string)$e->created_at,
    'k' => $c['analysis_settings']['k'] ?? null,
    'colors' => array_map(fn($x) => ['hex' => $x['color'] ?? null, 'pct' => $x['percentage'] ?? null,
      'parent' => $x['parent']['name'] ?? null, 'parentHex' => $x['parent']['hex'] ?? null, 'de' => $x['parent']['distance'] ?? null,
      'pantone' => $x['pantone']['name'] ?? null, 'pantoneDe' => $x['pantone']['distance'] ?? null], $c['colors'] ?? [])];
}
file_put_contents('./corpus.json', json_encode($out));
echo "dumped " . count($out) . " images\n";
