<?php
// Read-only aggregation over the processed-image entries on VAMS.
$types = \App\Models\EntryType::whereIn('slug', ['processed-image','preset','parent-colors'])->get()->keyBy('slug');
$counts = [];
foreach ($types as $slug => $t) { $counts[$slug] = \App\Models\Entry::where('entry_type_id', $t->id)->count(); }
echo "ENTRY COUNTS: " . json_encode($counts) . "\n";

$entries = \App\Models\Entry::where('entry_type_id', $types['processed-image']->id)->get(['id','title','content','created_at']);
$perParent = []; $dist = []; $pantoneDist = []; $settings = []; $parentHexByName = []; $nColors = 0; $far = 0; $noParent = 0; $withParentRel = 0;
$percentSum = 0; $imagesWithK = [];
foreach ($entries as $e) {
  $c = is_array($e->content) ? $e->content : json_decode($e->content, true);
  if (!empty($c['parent_colors'])) $withParentRel++;
  $s = $c['analysis_settings'] ?? [];
  $key = json_encode(['k'=>$s['k'] ?? null, 'cs'=>$s['colorSpace'] ?? null, 'dm'=>$s['distanceMethod'] ?? null, 'ss'=>$s['sampleSize'] ?? null]);
  $settings[$key] = ($settings[$key] ?? 0) + 1;
  $colors = $c['colors'] ?? [];
  $imagesWithK[] = count($colors);
  foreach ($colors as $col) {
    $nColors++;
    $p = $col['parent'] ?? null; $pn = $p['name'] ?? null;
    if (!$pn) { $noParent++; continue; }
    $parentHexByName[$pn][$p['hex'] ?? '?'] = true;
    $d = (float)($p['distance'] ?? 0); $pct = (float)($col['percentage'] ?? 0);
    $perParent[$pn] ??= ['n'=>0,'share'=>0,'dsum'=>0,'far'=>0];
    $perParent[$pn]['n']++; $perParent[$pn]['share'] += $pct; $perParent[$pn]['dsum'] += $d; if ($d > 20) { $perParent[$pn]['far']++; $far++; }
    $dist[] = $d; $percentSum += $pct;
    if (isset($col['pantone']['distance'])) $pantoneDist[] = (float)$col['pantone']['distance'];
  }
}
sort($dist); sort($pantoneDist);
$q = fn($arr, $p) => $arr ? $arr[(int)floor(($p/100) * (count($arr)-1))] : null;
echo "IMAGES: " . count($entries) . "  colours: $nColors  (colours/image min " . min($imagesWithK) . " max " . max($imagesWithK) . ")  no-parent: $noParent  parent_colors relation set: $withParentRel\n";
echo "PARENT ΔE quantiles p10/p50/p90/max: " . implode(' / ', array_map(fn($p)=>round($q($dist,$p),1), [10,50,90,100])) . "   share of colours with parent ΔE>20: " . round(100*$far/max(1,count($dist)),1) . "%\n";
echo "PANTONE ΔE quantiles p10/p50/p90/max: " . implode(' / ', array_map(fn($p)=>round($q($pantoneDist,$p),1), [10,50,90,100])) . "\n";
echo "SETTINGS SEEN: " . json_encode($settings) . "\n";
uasort($perParent, fn($a,$b)=>$b['share'] <=> $a['share']);
$totalShare = array_sum(array_column($perParent, 'share'));
echo "PER PARENT (name: colours, share of all paintings' surface, mean ΔE, colours >20):\n";
foreach ($perParent as $name => $s) {
  printf("  %-14s %4d  %5.1f%%  mean ΔE %4.1f  far %d  hexes:%s\n", $name, $s['n'], 100*$s['share']/$totalShare, $s['dsum']/$s['n'], $s['far'], implode(',', array_keys($parentHexByName[$name])));
}
