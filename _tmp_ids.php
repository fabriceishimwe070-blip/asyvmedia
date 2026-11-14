<?php
$js = file_get_contents("asyv_slideshow.js");
$html = file_get_contents("index.php");
preg_match_all("/\\\$\('([A-Za-z0-9_]+)'\)/", $js, $m);
$jsIds = array_values(array_unique($m[1]));
preg_match_all('/id="(asyvssl[A-Za-z0-9_]*)"/', $html, $m2);
$htmlIds = array_values(array_unique($m2[1]));
echo "JS lookups: " . count($jsIds) . " | markup ids: " . count($htmlIds) . PHP_EOL;
$missing = array_diff($jsIds, $htmlIds);
echo "referenced by JS but absent in markup: " . (count($missing) ? implode(", ", $missing) : "none") . PHP_EOL;
$unused = array_diff($htmlIds, $jsIds);
echo "in markup but not looked up: " . (count($unused) ? implode(", ", $unused) : "none") . PHP_EOL;
