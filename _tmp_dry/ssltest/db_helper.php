<?php
// Read-only helper for the end-to-end slideshow save test.
// Prints a member login and two of their image posts (URLs) as JSON.
header('Content-Type: application/json');
require_once __DIR__ . '/../../config.php';
require_once __DIR__ . '/../../db.php';

$pdo = DB::getConnection();
$u = $pdo->query("SELECT id, username, name, role FROM users WHERE role='member' ORDER BY id LIMIT 1")->fetch();
if (!$u) { echo json_encode(['error' => 'no member user found']); exit; }

$photos = $pdo->prepare("SELECT id, title, media_url FROM posts WHERE user_id=? AND media_type='image' ORDER BY id LIMIT 2");
$photos->execute([(int)$u['id']]);
$anyPhotos = $pdo->query("SELECT id, title, media_url FROM posts WHERE media_type='image' ORDER BY id LIMIT 2")->fetchAll();

echo json_encode([
    'user' => $u,
    'own_photos' => $photos->fetchAll(),
    'any_photos' => $anyPhotos,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
