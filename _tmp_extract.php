<?php
/* Temporary: pull the inline <script> bodies out of a PHP page so Node can
   parse-check them. */
$file = $argv[1] ?? 'index.php';
$src = file_get_contents($file);
preg_match_all('/<script(?![^>]*\bsrc=)[^>]*>(.*?)<\/script>/s', $src, $m);
foreach ($m[1] as $i => $js) {
    file_put_contents('_tmp_extract_' . $i . '.js', $js);
    echo "block $i : " . strlen($js) . " bytes\n";
}
