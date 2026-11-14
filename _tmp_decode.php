<?php
// Decode the saved slideshow payloads straight from the database, the way the
// add-on's own codec does, so the browser test starts from a known show.
$pdo = new PDO('mysql:host=localhost;dbname=asyvmedia;charset=utf8mb4', 'root', '');
$rows = $pdo->query("SELECT id, user_id, media_type, duration_seconds, media_url, description FROM posts WHERE description LIKE '%ASYVSSL\\_SAVE\\_V1%' ORDER BY id DESC LIMIT 6")->fetchAll(PDO::FETCH_ASSOC);
foreach ($rows as $r) {
    if (!preg_match('/ASYVSSL_SAVE_V1:([A-Za-z0-9+\/_-]+):(\d+)/', $r['description'], $m)) { echo "#{$r['id']} no payload\n"; continue; }
    $raw = $m[1]; while (strlen($raw) % 4) $raw .= '=';
    $obj = json_decode(base64_decode($raw), true);
    $ph = isset($obj['photos']) ? $obj['photos'] : [];
    echo "#{$r['id']} user={$r['user_id']} type={$r['media_type']} v={$m[2]} n=" . count($ph)
        . " interval=" . ($obj['intervalMs'] ?? '?') . " anim=" . ($obj['animation'] ?? '?')
        . " loop=" . var_export($obj['loop'] ?? null, true) . " vol=" . ($obj['volume'] ?? '?')
        . " audio=" . ($obj['audio']['url'] ?? 'none') . "\n";
    foreach ($ph as $i => $p) echo "    [$i] " . ($p['url'] ?? '') . "\n";
}
