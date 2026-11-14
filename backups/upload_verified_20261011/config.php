<?php
// ==========================================================
// ASYV Media - Global Configuration & Environment
// Full-Featured Monetization, Advertising, Live Streaming,
// Multi-Organization & Security Architecture.
// Compatible with PHP 7.4+ / PHP 8.0+ / VS Code / XAMPP / Apache / Nginx.
// ==========================================================

// Database Credentials (matches all.sql)
define('DB_HOST', getenv('DB_HOST') ?: 'localhost');
define('DB_NAME', getenv('DB_NAME') ?: 'asyvmedia');
define('DB_USER', getenv('DB_USER') ?: 'root');
define('DB_PASS', getenv('DB_PASS') !== false ? getenv('DB_PASS') : '');
define('DB_CHAR', 'utf8mb4');

// Brand & Organization Identity
define('ORGANIZATION_ID', 1);
define('APP_NAME', 'ASYVMEDIA STUDIO');
define('APP_TAGLINE', 'Village Cinema, Vertical Shorts, Live Streaming & Creator Monetization Studio');

// Advertising Pricing Engine Constants
// Standard rate: $300.00 per 7-day week ($300 / week)
define('AD_WEEKLY_RATE_DEFAULT', 300.00);
define('AD_CURRENCY_DEFAULT', 'USD');
define('AD_MIN_WEEKS_DEFAULT', 1);
define('AD_MAX_WEEKS_DEFAULT', 52);

// Creator Monetization Defaults
define('DEFAULT_CREATOR_SHARE_PERCENTAGE', 70.00);
define('DEFAULT_PLATFORM_SHARE_PERCENTAGE', 30.00);
define('DEFAULT_SHORTS_CREATOR_SHARE_PERCENTAGE', 45.00);
define('DEFAULT_SHORTS_PLATFORM_SHARE_PERCENTAGE', 55.00);
define('DEFAULT_FAN_FUNDING_CREATOR_SHARE', 70.00);
define('DEFAULT_MIN_PAYOUT_THRESHOLD', 50.00);

// Payment Gateway Abstraction & Live Streaming Endpoints
define('PAYMENT_MODE_TEST', true);
define('LIVE_STREAM_RTMP_INGEST', 'rtmp://live.asyvmedia.org/live');
define('LIVE_STREAM_HLS_PLAYBACK', 'https://live.asyvmedia.org/hls');

// LiveKit Server & WebRTC Cloud Configuration
define('LIVEKIT_HOST', getenv('LIVEKIT_HOST') ?: 'wss://asyvmedia-8hnfq5s6.livekit.cloud');
define('LIVEKIT_API_KEY', 'API8Jk7XJpd3Lcy');
define('LIVEKIT_API_SECRET', 'bIx2tRYzeLTRIfKeyemCsLeWKv39pvzZHFwUt9C1TlEA');

// Media Upload Storage Directory
define('UPLOAD_DIR', __DIR__ . '/uploads/');
define('UPLOAD_URL', 'uploads/');

// Temporary storage for resumable/chunked uploads and URL imports.
// Defaults to a subfolder of uploads/ whose web access is denied by an
// auto-generated .htaccess. On hosts that allow it, point this to a path
// definitively OUTSIDE the public web root (e.g. '/home/user/private_chunks')
// for extra safety. Existing partial uploads are only migrated if you move it.
if (!defined('TMP_CHUNK_DIR')) {
    define('TMP_CHUNK_DIR', getenv('TMP_CHUNK_DIR') ?: (__DIR__ . '/uploads/tmp_chunks'));
}

// Session Setup
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

date_default_timezone_set('UTC');

// Security: HTML sanitization
function e($str) {
    return htmlspecialchars($str ?? '', ENT_QUOTES, 'UTF-8');
}

// Standardized JSON responses for API
function jsonResponse($data, $statusCode = 200) {
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data);
    exit;
}

// Active user session
function getCurrentUser() {
    return $_SESSION['user'] ?? null;
}

// Role checks
function isMember() {
    return isset($_SESSION['user']) && $_SESSION['user']['role'] === 'member';
}

function isAdmin() {
    return isset($_SESSION['user']) && $_SESSION['user']['role'] === 'admin';
}

function isMemberOrAdmin() {
    return isset($_SESSION['user']) && in_array($_SESSION['user']['role'], ['member', 'admin']);
}

function isPublicViewer() {
    return isset($_SESSION['user']) && $_SESSION['user']['role'] === 'public';
}

function isLoggedIn() {
    return isset($_SESSION['user']) && !empty($_SESSION['user']['id']);
}

// Short human-readable "time ago" label
function timeAgoShort($datetime) {
    if (!$datetime) return '';
    $ts = is_numeric($datetime) ? (int)$datetime : strtotime($datetime);
    if (!$ts) return '';
    $diff = time() - $ts;
    if ($diff < 60) return 'just now';
    if ($diff < 3600) return floor($diff / 60) . 'm ago';
    if ($diff < 86400) return floor($diff / 3600) . 'h ago';
    if ($diff < 604800) return floor($diff / 86400) . 'd ago';
    return date('M j, Y', $ts);
}

// Database helper: get real unread message count for a recipient
function getUnreadMessagesCount(PDO $pdo, int $userId): int {
    try {
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM messages WHERE receiver_id = ? AND is_read = 0");
        $stmt->execute([$userId]);
        return (int)$stmt->fetchColumn();
    } catch (Exception $e) {
        return 0;
    }
}

// Audit Logging Helper: writes to financial_audit_logs table
function recordAuditLog(PDO $pdo, ?int $adminId, string $action, string $targetType, string $targetId, $prevState = null, $newState = null, $metadata = null) {
    try {
        $ip = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
        $prevJson = is_string($prevState) ? $prevState : ($prevState ? json_encode($prevState) : null);
        $newJson = is_string($newState) ? $newState : ($newState ? json_encode($newState) : null);
        $metaJson = is_string($metadata) ? $metadata : ($metadata ? json_encode($metadata) : null);

        $stmt = $pdo->prepare("
            INSERT INTO financial_audit_logs (admin_id, action, target_type, target_id, previous_state, new_state, metadata_json, ip_address)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([$adminId, $action, $targetType, (string)$targetId, $prevJson, $newJson, $metaJson, $ip]);
    } catch (Exception $e) {
    }
}

// Server-side Expiration Engine for Advertisement Campaigns
function processExpiredAdCampaigns(PDO $pdo): int {
    try {
        $stmt = $pdo->prepare("
            SELECT ac.*, a.email AS advertiser_email, a.phone AS advertiser_phone, a.contact_name
            FROM advertisement_campaigns ac
            JOIN advertisers a ON ac.advertiser_id = a.id
            WHERE ac.campaign_status = 'active'
              AND ac.end_date <= NOW()
        ");
        $stmt->execute();
        $expiredList = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if (empty($expiredList)) {
            return 0;
        }

        $updateStmt = $pdo->prepare("
            UPDATE advertisement_campaigns
            SET campaign_status = 'expired'
            WHERE id = ?
        ");

        $expiredCount = 0;
        foreach ($expiredList as $campaign) {
            $updateStmt->execute([$campaign['id']]);

            recordAuditLog(
                $pdo,
                null,
                'campaign_expired',
                'advertisement_campaign',
                (string)$campaign['id'],
                ['status' => 'active'],
                ['status' => 'expired'],
                ['duration_weeks' => $campaign['duration_weeks'], 'total_amount' => $campaign['total_amount']]
            );
            $expiredCount++;
        }

        return $expiredCount;
    } catch (Exception $e) {
        return 0;
    }
}

/**
 * LiveKit Secure Participant Token Generator (Server-Side Only)
 * 
 * Generates an HS256 HMAC-SHA256 JWT adhering to the official LiveKit protocol.
 * The LiveKit API Secret NEVER leaves the PHP server environment and is never
 * exposed in HTML, JavaScript, CSS, or client-facing API responses.
 *
 * @param string $apiKey LiveKit API Key (iss)
 * @param string $apiSecret LiveKit API Secret (used strictly for server HMAC signing)
 * @param string $identity Unique user identity string (sub)
 * @param string $name Display name of participant
 * @param string $roomName Private LiveKit room identifier
 * @param array $videoGrants Capabilities granted to this token
 * @param int $ttl Time-to-live in seconds (default: 6 hours)
 * @return string Cryptographically signed JWT access token
 */
function createLiveKitToken(
    string $apiKey,
    string $apiSecret,
    string $identity,
    string $name,
    string $roomName,
    array $videoGrants = [],
    int $ttl = 21600
): string {
    $header = json_encode(['alg' => 'HS256', 'typ' => 'JWT']);
    $now = time();

    // Default permissions for ASYVMEDIA member calls:
    // Room join, audio/video publishing and subscribing, data messages
    $grants = array_merge([
        'room' => $roomName,
        'roomJoin' => true,
        'canPublish' => true,
        'canSubscribe' => true,
        'canPublishData' => true
    ], $videoGrants);

    $payload = [
        'iss' => $apiKey,
        'sub' => (string)$identity,
        'name' => (string)$name,
        'jti' => bin2hex(random_bytes(16)),
        'nbf' => $now - 5,
        'exp' => $now + $ttl,
        'video' => $grants,
        'metadata' => json_encode([
            'user_id' => $identity,
            'name' => $name,
            'app' => 'ASYVMEDIA'
        ])
    ];

    $b64Header = str_replace(['+', '/', '='], ['-', '_', ''], base64_encode($header));
    $b64Payload = str_replace(['+', '/', '='], ['-', '_', ''], base64_encode(json_encode($payload, JSON_UNESCAPED_SLASHES)));

    $signature = hash_hmac('sha256', $b64Header . '.' . $b64Payload, $apiSecret, true);
    $b64Signature = str_replace(['+', '/', '='], ['-', '_', ''], base64_encode($signature));

    return $b64Header . '.' . $b64Payload . '.' . $b64Signature;
}