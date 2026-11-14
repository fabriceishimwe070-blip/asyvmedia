<?php
// Verify an exported slideshow post the way the library stores it.
$id = isset($_GET['id']) ? (int)$_GET['id'] : (isset($argv[1]) ? (int)$argv[1] : 199);
$pdo = new PDO('mysql:host=localhost;dbname=asyvmedia;charset=utf8mb4', 'root', '');
$p = $pdo->query("SELECT * FROM posts WHERE id = $id")->fetch(PDO::FETCH_ASSOC);
if (!$p) { echo "post $id missing\n"; exit; }
printf("id=%d user=%d type=%s dur=%ss fmt=%s vis=%s cat=%s\n", $p['id'], $p['user_id'], $p['media_type'], $p['duration_seconds'], $p['duration_formatted'], $p['visibility'], $p['category'] ?? '-');
printf("title=%s\nmedia_url=%s\nthumb=%s\n", $p['title'], $p['media_url'], $p['thumbnail_url']);
$f = __DIR__ . '/' . $p['media_url'];
printf("file_exists=%s size=%d mime=%s\n", is_file($f) ? 'yes' : 'NO', is_file($f) ? filesize($f) : 0, is_file($f) ? mime_content_type($f) : '-');
if (is_file($f)) printf("first16=%s | ascii=%s\n", bin2hex(file_get_contents($f, false, null, 0, 16)), preg_replace('/[^\x20-\x7e]/', '.', file_get_contents($f, false, null, 0, 40)));
if (preg_match('/ASYVSSL_SAVE_V1:([A-Za-z0-9+\/_-]+):(\d+)/', $p['description'], $m)) {
    $raw = $m[1]; while (strlen($raw) % 4) $raw .= '=';
    $o = json_decode(base64_decode($raw), true);
    printf("project: v=%s photos=%d interval=%sms anim=%s loop=%s vol=%s audio=%s\n",
        $m[2], count($o['photos']), $o['intervalMs'], $o['animation'],
        var_export($o['loop'], true), $o['volume'], $o['audio']['url'] ?? 'none');
    foreach ($o['photos'] as $i => $ph) printf("   [%d] %s\n", $i, $ph['url']);
} else { echo "NO PROJECT PAYLOAD - the show would not be re-editable\n"; }
