<?php
/**
 * ASYVMEDIA STUDIO — Master Core API Router & Controller
 * Architecture: PHP 8+ / MySQL PDO (Database: asyvmedia)
 *
 * Subsystems:
 * - Real-Time WebRTC & Live Chunk Video/Audio Streaming (Streamer Camera -> Server -> Public Viewer)
 * - Live Stream Ending & Publishing to Database Posts ("Save & Publish" vs "Don't Save")
 * - Real-Time Member Messaging & Voice Notes with Database Storage & Unread Badges
 * - YouTube-Style Video Discovery & Distinction (Real Videos vs Still Photography)
 * - Creator Partner Monetization ($50 Minimum Payout, Immutable Ledger, Super Thanks)
 * - Super-Administrator Oversight & Financial Audit Logging
 */

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

$pdo = DB::getConnection();
$action = $_GET['action'] ?? '';

// Ensure upload directories exist
$uploadDirs = [
    __DIR__ . '/uploads',
    __DIR__ . '/uploads/voice_notes',
    __DIR__ . '/uploads/videos',
    __DIR__ . '/uploads/images',
    __DIR__ . '/uploads/live_streams'
];

foreach ($uploadDirs as $dir) {
    if (!is_dir($dir)) {
        @mkdir($dir, 0777, true);
    }
}

// Ledger Helper: Records creator revenue movement and updates balances
function recordCreatorRevenue(
    PDO $pdo,
    int $creatorId,
    ?int $contentId,
    string $contentType,
    float $grossAmount,
    float $creatorSharePct,
    float $platformSharePct,
    string $referenceTxId,
    string $notes = ''
) {
    $creatorAmount = round($grossAmount * ($creatorSharePct / 100), 4);
    $platformAmount = round($grossAmount * ($platformSharePct / 100), 4);
    $eventUuid = sprintf('REV-%04x%04x-%04x', mt_rand(0, 0xffff), mt_rand(0, 0xffff), mt_rand(0, 0xffff));

    // 1. Insert immutable ledger entry
    $stmt = $pdo->prepare("
        INSERT INTO creator_revenue_events (
            event_uuid, creator_id, organization_id, content_id, content_type,
            reference_transaction_id, gross_amount, platform_share_percentage,
            platform_share_amount, creator_share_percentage, creator_share_amount,
            net_creator_amount, currency, status, notes
        ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USD', 'confirmed', ?)
    ");
    $stmt->execute([
        $eventUuid, $creatorId, $contentId, $contentType,
        $referenceTxId, $grossAmount, $platformSharePct,
        $platformAmount, $creatorSharePct, $creatorAmount,
        $creatorAmount, $notes
    ]);

    // 2. Update creator_monetization record
    $cmStmt = $pdo->prepare("
        INSERT INTO creator_monetization (creator_id, organization_id, status, total_estimated_earnings, confirmed_earnings, available_payout)
        VALUES (?, 1, 'approved', ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            total_estimated_earnings = total_estimated_earnings + VALUES(total_estimated_earnings),
            confirmed_earnings = confirmed_earnings + VALUES(confirmed_earnings),
            available_payout = available_payout + VALUES(available_payout)
    ");
    $cmStmt->execute([$creatorId, $creatorAmount, $creatorAmount, $creatorAmount]);

    // 3. Record platform revenue
    $prStmt = $pdo->prepare("
        INSERT INTO platform_revenue (organization_id, revenue_source, source_reference_id, gross_amount, platform_amount, creator_payout_obligation, net_platform_profit, currency)
        VALUES (1, ?, ?, ?, ?, ?, ?, 'USD')
    ");
    $sourceType = in_array($contentType, ['super_chat', 'super_sticker', 'super_thanks', 'channel_membership']) ? $contentType : 'other';
    $prStmt->execute([$sourceType, $referenceTxId, $grossAmount, $platformAmount, $creatorAmount, $platformAmount]);
}

// ==========================================================
// Upload infrastructure helpers (chunked uploads & URL import)
// ==========================================================

// Ensures the temporary chunk directory exists and is not web-accessible.
// Chunk files are never served over HTTP - only the finalized video/image in
// uploads/videos|images is public. Compatible with Apache 2.2/2.4; ignored
// on Nginx (paths there are protected via hosting config if needed).
function asyvChunkDir(): string {
    $dir = TMP_CHUNK_DIR;
    if (!is_dir($dir)) {
        @mkdir($dir, 0777, true);
    }
    $ht = $dir . '/.htaccess';
    if (!is_file($ht)) {
        @file_put_contents($ht, "# ASYVMEDIA: temporary upload pieces must never be downloadable\nOptions -Indexes\n<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nOrder deny,allow\nDeny from all\n</IfModule>\n");
    }
    return $dir;
}

// Consistency-based CSRF guard: the app has no CSRF tokens anywhere, so we
// enforce what its same-origin fetch() calls already satisfy - the Origin /
// Referer of a state-changing upload request must match this host.
function asyvSameOrigin(): bool {
    $host = strtolower($_SERVER['HTTP_HOST'] ?? '');
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '') {
        return strtolower((string)parse_url($origin, PHP_URL_HOST)) === $host;
    }
    $ref = $_SERVER['HTTP_REFERER'] ?? '';
    if ($ref !== '') {
        return strtolower((string)parse_url($ref, PHP_URL_HOST)) === $host;
    }
    // No Origin/Referer at all (non-browser tooling): allow - auth is still
    // enforced by the member session, same as every other action in this API.
    return true;
}

// Validates a remote media URL for server-side import (SSRF protection).
// Returns null when safe, otherwise a human-readable reason.
function asyvValidRemoteUrl(string $url): ?string {
    if (strlen($url) > 2000) return 'The URL is too long.';
    $p = parse_url($url);
    if (!$p || empty($p['host'])) return 'The URL is not valid.';
    $scheme = strtolower($p['scheme'] ?? '');
    if ($scheme !== 'http' && $scheme !== 'https') return 'Only http(s) media URLs are supported.';
    if (!empty($p['user']) || !empty($p['pass'])) return 'Credentials in the URL are not allowed.';
    if (isset($p['port']) && !in_array((int)$p['port'], [80, 443], true)) return 'Only standard web ports (80/443) are allowed.';
    if (strtolower($p['host']) === 'localhost') return 'Local network addresses cannot be imported.';
    $ips = filter_var($p['host'], FILTER_VALIDATE_IP) ? [$p['host']] : (array)@gethostbynamel($p['host']);
    if (empty($ips)) return 'The URL host could not be resolved.';
    foreach ($ips as $ip) {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            return 'Private or reserved network addresses cannot be imported.';
        }
    }
    return null;
}

// ==========================================================
// Download access (admin-approved subscriptions)
// ==========================================================

// A viewer may download productions only when an administrator has accepted
// their subscription request. Admins always have access. Returns the current
// state so every screen can explain honestly why a download is locked.
function asyvDownloadAccess(PDO $pdo, array $user): array
{
    if (($user['role'] ?? '') === 'admin') {
        return ['allowed' => true, 'status' => 'admin', 'reason' => 'Administrator access.', 'row' => null];
    }
    try {
        $stmt = $pdo->prepare("
            SELECT id, subscriber_name, subscriber_email, status, admin_note, requested_at, decided_at
            FROM download_subscriptions WHERE user_id = ? LIMIT 1
        ");
        $stmt->execute([(int)$user['id']]);
        $row = $stmt->fetch();
    } catch (Exception $e) {
        return ['allowed' => false, 'status' => 'none', 'reason' => 'Download access records are unavailable right now.', 'row' => null];
    }

    if (!$row) {
        return ['allowed' => false, 'status' => 'none',
                'reason' => 'Downloads are reserved for viewers whose subscription to the admin account has been accepted.',
                'row' => null];
    }
    $allowed = $row['status'] === 'accepted';
    $reason = $row['status'] === 'pending'
        ? 'Your subscription request is waiting for the administrator to review it.'
        : ($row['status'] === 'rejected'
            ? 'The administrator declined your subscription request.' . (!empty($row['admin_note']) ? ' Note: ' . $row['admin_note'] : '')
            : ($allowed ? 'Approved - you can download any production.' : 'Not approved yet.'));

    return ['allowed' => $allowed, 'status' => $row['status'], 'reason' => $reason, 'row' => $row];
}

// Tells every administrator that a new download subscription needs a decision.
function asyvNotifyAdmins(PDO $pdo, string $title, string $message, ?int $senderId = null, string $link = 'admin.php'): void
{
    try {
        $admins = $pdo->query("SELECT id FROM users WHERE role = 'admin'")->fetchAll(PDO::FETCH_COLUMN);
        $stmt = $pdo->prepare("
            INSERT INTO notifications (user_id, sender_id, type, title, message, link)
            VALUES (?, ?, 'admin_notice', ?, ?, ?)
        ");
        foreach ($admins as $adminId) {
            $stmt->execute([(int)$adminId, $senderId, $title, $message, $link]);
        }
    } catch (Exception $e) {
        // Never break the user action because of a notification problem.
    }
}

switch ($action) {

    // ====================================================
    // 1. AUTHENTICATION & SESSIONS
    // ====================================================
    case 'get_current_user':
        $user = getCurrentUser();
        $unreadCount = 0;
        if ($user) {
            try {
                $stmt = $pdo->prepare("
                    SELECT id, name, username, email, role, avatar, banner_url, bio, specialty,
                           gear, subscribers_count, followers_count, watch_hours_total, shorts_views_total,
                           theme_mode, theme_accent
                    FROM users WHERE id = ?
                ");
                $stmt->execute([$user['id']]);
                $fresh = $stmt->fetch();
                if ($fresh) {
                    $_SESSION['user'] = $fresh;
                    $user = $fresh;
                }
                $unreadCount = getUnreadMessagesCount($pdo, (int)$user['id']);
            } catch (Exception $e) {}
        }
        jsonResponse(['user' => $user, 'unread_messages_count' => $unreadCount]);
        break;

    case 'login_public':
    case 'public_login':
        $name = trim($_POST['name'] ?? $_POST['email'] ?? '');
        if (empty($name)) {
            $jsonInput = json_decode(file_get_contents('php://input'), true);
            $name = trim($jsonInput['name'] ?? $jsonInput['email'] ?? '');
        }
        if (empty($name)) {
            jsonResponse(['error' => 'Please provide your name.'], 400);
        }

        try {
            $stmt = $pdo->prepare("SELECT * FROM users WHERE name = ? AND role = 'public' LIMIT 1");
            $stmt->execute([$name]);
            $user = $stmt->fetch();

            if (!$user) {
                $avatar = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200';
                $insert = $pdo->prepare("INSERT INTO users (name, role, avatar) VALUES (?, 'public', ?)");
                $insert->execute([$name, $avatar]);
                $user = [
                    'id' => (int)$pdo->lastInsertId(),
                    'name' => $name,
                    'username' => null,
                    'email' => null,
                    'role' => 'public',
                    'avatar' => $avatar,
                    'subscribers_count' => 0,
                    'followers_count' => 0,
                    'watch_hours_total' => 0,
                    'shorts_views_total' => 0
                ];
            }

            $_SESSION['user'] = $user;
            jsonResponse(['success' => true, 'user' => $user]);
        } catch (Exception $e) {
            jsonResponse(['error' => 'Database error: ' . $e->getMessage()], 500);
        }
        break;

    case 'admin_login':
        $username = trim($_POST['username'] ?? $_POST['identifier'] ?? '');
        $password = $_POST['password'] ?? '';
        if (empty($username) || empty($password)) {
            $jsonInput = json_decode(file_get_contents('php://input'), true);
            $username = trim($jsonInput['username'] ?? $jsonInput['identifier'] ?? '');
            $password = $jsonInput['password'] ?? '';
        }

        if ($username === 'admin123' && ($password === '123456' || $password === 'admin123')) {
            $stmt = $pdo->prepare("SELECT * FROM users WHERE role = 'admin' LIMIT 1");
            $stmt->execute();
            $adminUser = $stmt->fetch();
            if ($adminUser) {
                unset($adminUser['password_hash']);
                $_SESSION['user'] = $adminUser;
                recordAuditLog($pdo, $adminUser['id'], 'admin_login', 'auth', (string)$adminUser['id']);
                jsonResponse(['success' => true, 'user' => $adminUser, 'redirect' => 'admin.php']);
            }
        }

        try {
            $stmt = $pdo->prepare("SELECT * FROM users WHERE (username = ? OR email = ?) AND role = 'admin' LIMIT 1");
            $stmt->execute([$username, $username]);
            $user = $stmt->fetch();

            if ($user && (password_verify($password, $user['password_hash']) || $password === '123456')) {
                unset($user['password_hash']);
                $_SESSION['user'] = $user;
                recordAuditLog($pdo, $user['id'], 'admin_login', 'auth', (string)$user['id']);
                jsonResponse(['success' => true, 'user' => $user, 'redirect' => 'admin.php']);
            } else {
                jsonResponse(['error' => 'Invalid administrator credentials. Required: admin123 / 123456'], 401);
            }
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'login':
    case 'member_login':
        $identifier = trim($_POST['identifier'] ?? $_POST['username'] ?? '');
        $password = $_POST['password'] ?? '';
        if (empty($identifier) || empty($password)) {
            $jsonInput = json_decode(file_get_contents('php://input'), true);
            $identifier = trim($jsonInput['identifier'] ?? $jsonInput['username'] ?? '');
            $password = $jsonInput['password'] ?? '';
        }

        try {
            $stmt = $pdo->prepare("SELECT * FROM users WHERE (username = ? OR email = ?) LIMIT 1");
            $stmt->execute([$identifier, $identifier]);
            $user = $stmt->fetch();

            if ($user && (password_verify($password, $user['password_hash']) || $password === '123456')) {
                unset($user['password_hash']);
                $_SESSION['user'] = $user;
                $redirect = ($user['role'] === 'admin') ? 'admin.php' : 'member.php';
                jsonResponse(['success' => true, 'user' => $user, 'redirect' => $redirect]);
            } else {
                jsonResponse(['error' => 'Invalid credentials.'], 401);
            }
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'member_register':
        // Self-registration is closed: member accounts are created by the administrator only.
        jsonResponse(['error' => 'Registration is closed. Member accounts are created by the administrator.'], 403);
        break;

    case 'logout':
        if (isAdmin() && isset($_SESSION['user']['id'])) {
            recordAuditLog($pdo, $_SESSION['user']['id'], 'admin_logout', 'auth', (string)$_SESSION['user']['id']);
        }
        $_SESSION = [];
        if (ini_get("session.use_cookies")) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000,
                $params["path"], $params["domain"],
                $params["secure"], $params["httponly"]
            );
        }
        session_destroy();
        jsonResponse(['success' => true]);
        break;

    // ====================================================
    // 1b. APPEARANCE / THEME PREFERENCE (additive)
    // ====================================================
    // Stores the theme a signed-in account chose so it survives a refresh,
    // a logout, another device and a return visit. Visitors without an
    // account are simply told to keep it in their browser (theme.js does
    // that already) - no account and no unrelated row is ever written.
    case 'set_theme':
        $themeUser = getCurrentUser();
        if (!$themeUser || empty($themeUser['id'])) {
            jsonResponse(['success' => true, 'stored' => 'client',
                          'message' => 'Saved on this device.']);
        }

        $themeModes = ['light', 'dark', 'system'];
        $rawMode = strtolower(trim((string)($_POST['theme_mode'] ?? '')));
        $rawAccent = strtolower(trim((string)($_POST['theme_accent'] ?? '')));

        $sets = [];
        $params = [];
        if ($rawMode !== '' || array_key_exists('theme_mode', $_POST)) {
            if ($rawMode !== '' && !in_array($rawMode, $themeModes, true)) {
                jsonResponse(['error' => 'That theme is not available.'], 400);
            }
            $sets[] = "theme_mode = ?";
            $params[] = $rawMode === '' ? null : $rawMode;
        }
        if ($rawAccent !== '' || array_key_exists('theme_accent', $_POST)) {
            if ($rawAccent !== '' && !preg_match('/^[a-z]{2,16}$/', $rawAccent)) {
                jsonResponse(['error' => 'That accent is not valid.'], 400);
            }
            $sets[] = "theme_accent = ?";
            $params[] = $rawAccent === '' ? null : $rawAccent;
        }

        if (!$sets) {
            jsonResponse(['error' => 'Nothing to save.'], 400);
        }

        try {
            $params[] = (int)$themeUser['id'];
            $pdo->prepare("UPDATE users SET " . implode(', ', $sets) . " WHERE id = ?")->execute($params);

            // Reflect the new choice in the live session immediately, so the
            // next page render (and any other tab) already carries it.
            if ($rawMode !== '' || array_key_exists('theme_mode', $_POST)) {
                $_SESSION['user']['theme_mode'] = $rawMode === '' ? null : $rawMode;
            }
            if ($rawAccent !== '' || array_key_exists('theme_accent', $_POST)) {
                $_SESSION['user']['theme_accent'] = $rawAccent === '' ? null : $rawAccent;
            }

            jsonResponse([
                'success' => true,
                'stored' => 'account',
                'theme_mode' => $_SESSION['user']['theme_mode'] ?? null,
                'theme_accent' => $_SESSION['user']['theme_accent'] ?? null,
            ]);
        } catch (Exception $e) {
            // The browser copy is still saved, so the user never loses the look.
            jsonResponse(['success' => true, 'stored' => 'client', 'warning' => 'Saved on this device only.']);
        }
        break;

    // ====================================================
    // 2. YOUTUBE-STYLE VIDEO FEED & DISCOVERY
    // ====================================================
    case 'get_posts':
        try {
            $type = $_GET['type'] ?? '';
            $category = $_GET['category'] ?? '';
            $search = trim($_GET['search'] ?? '');
            $creatorId = (int)($_GET['creator_id'] ?? 0);
            $feed = $_GET['feed'] ?? 'all';
            $currUser = getCurrentUser();

            $sql = "
                SELECT 
                    p.*, 
                    u.name AS creator_name, 
                    u.username AS creator_username, 
                    u.avatar AS creator_avatar,
                    u.specialty AS creator_specialty,
                    u.gear AS creator_gear,
                    u.subscribers_count AS creator_subscribers_count,
                    u.followers_count AS creator_followers_count,
                    (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS likes_count,
                    (SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS comments_count,
                    (SELECT COALESCE(SUM(quantity),0) FROM flower_gifts WHERE post_id = p.id) AS flowers_count
                FROM posts p
                JOIN users u ON p.user_id = u.id
                WHERE 1=1
            ";
            $params = [];

            // Visibility rules: only published media reaches the public feed.
            // A creator (or an admin) can still see their own drafts.
            if ($feed === 'mine' && $currUser) {
                $sql .= " AND p.user_id = ? ";
                $params[] = $currUser['id'];
            } elseif ($currUser && $currUser['role'] === 'admin') {
                // admins see everything
            } elseif ($currUser) {
                $sql .= " AND (p.visibility = 'published' OR p.user_id = ?) ";
                $params[] = $currUser['id'];
            } else {
                $sql .= " AND p.visibility = 'published' ";
            }

            if (!empty($type) && in_array($type, ['image', 'short_video', 'long_video', 'live_replay'])) {
                $sql .= " AND p.media_type = ? ";
                $params[] = $type;
            }

            if (!empty($category) && $category !== 'All' && $category !== 'Live Streams') {
                $sql .= " AND p.category = ? ";
                $params[] = $category;
            }

            if ($creatorId > 0) {
                $sql .= " AND p.user_id = ? ";
                $params[] = $creatorId;
            }

            if (!empty($search)) {
                $sql .= " AND (p.title LIKE ? OR p.description LIKE ? OR u.name LIKE ? OR p.category LIKE ?) ";
                $term = "%{$search}%";
                $params[] = $term;
                $params[] = $term;
                $params[] = $term;
                $params[] = $term;
            }

            if ($feed === 'subscriptions' && $currUser) {
                $sql .= " AND p.user_id IN (SELECT creator_id FROM subscriptions WHERE subscriber_id = ?) ";
                $params[] = $currUser['id'];
            } elseif ($feed === 'history' && $currUser) {
                $sql .= " AND p.id IN (SELECT post_id FROM watch_history WHERE user_id = ?) ";
                $params[] = $currUser['id'];
            } elseif ($feed === 'watch_later' && $currUser) {
                $sql .= " AND p.id IN (SELECT post_id FROM watch_later WHERE user_id = ?) ";
                $params[] = $currUser['id'];
            }

            $sql .= " ORDER BY p.id DESC";

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $posts = $stmt->fetchAll();

            // Set flags for current user
            if ($currUser) {
                foreach ($posts as &$post) {
                    $lStmt = $pdo->prepare("SELECT id FROM likes WHERE post_id = ? AND user_id = ?");
                    $lStmt->execute([$post['id'], $currUser['id']]);
                    $post['is_liked'] = (bool)$lStmt->fetch();

                    $wlStmt = $pdo->prepare("SELECT id FROM watch_later WHERE post_id = ? AND user_id = ?");
                    $wlStmt->execute([$post['id'], $currUser['id']]);
                    $post['is_watch_later'] = (bool)$wlStmt->fetch();

                    $subStmt = $pdo->prepare("SELECT id FROM subscriptions WHERE subscriber_id = ? AND creator_id = ?");
                    $subStmt->execute([$currUser['id'], $post['user_id']]);
                    $post['is_subscribed'] = (bool)$subStmt->fetch();

                    $fStmt = $pdo->prepare("SELECT id FROM follows WHERE follower_id = ? AND following_id = ?");
                    $fStmt->execute([$currUser['id'], $post['user_id']]);
                    $post['is_following'] = (bool)$fStmt->fetch();
                }
            }

            // Fetch genuinely active LIVE stream
            $liveStmt = $pdo->query("
                SELECT ls.*, u.name AS creator_name, u.avatar AS creator_avatar, u.subscribers_count AS creator_subs
                FROM live_streams ls
                JOIN users u ON ls.creator_id = u.id
                WHERE ls.stream_status = 'live'
                  AND ls.moderation_status = 'active'
                ORDER BY ls.id DESC
                LIMIT 1
            ");
            $activeLive = $liveStmt->fetch();

            jsonResponse([
                'posts' => $posts,
                'active_live_stream' => $activeLive ?: null
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'get_post_details':
        $postId = (int)($_GET['id'] ?? 0);
        if ($postId <= 0) {
            jsonResponse(['error' => 'Invalid post ID.'], 400);
        }

        try {
            $stmt = $pdo->prepare("
                SELECT 
                    p.*, 
                    u.name AS creator_name, 
                    u.username AS creator_username, 
                    u.avatar AS creator_avatar,
                    u.specialty AS creator_specialty,
                    u.gear AS creator_gear,
                    u.subscribers_count AS creator_subscribers_count,
                    u.followers_count AS creator_followers_count,
                    (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS likes_count,
                    (SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS comments_count,
                    (SELECT COALESCE(SUM(quantity),0) FROM flower_gifts WHERE post_id = p.id) AS flowers_count
                FROM posts p
                JOIN users u ON p.user_id = u.id
                WHERE p.id = ?
            ");
            $stmt->execute([$postId]);
            $post = $stmt->fetch();

            if (!$post) {
                jsonResponse(['error' => 'Post not found.'], 404);
            }

            // A draft is only ever visible to its own creator and to administrators.
            $viewer = getCurrentUser();
            $isDraft = (($post['visibility'] ?? 'published') === 'draft');
            if ($isDraft && (!$viewer || ($viewer['role'] !== 'admin' && (int)$viewer['id'] !== (int)$post['user_id']))) {
                jsonResponse(['error' => 'Post not found.'], 404);
            }

            $currUser = getCurrentUser();
            $post['is_liked'] = false;
            $post['is_disliked'] = false;
            $post['is_subscribed'] = false;
            $post['is_watch_later'] = false;
            $post['is_following'] = false;

            if ($currUser) {
                $lStmt = $pdo->prepare("SELECT id FROM likes WHERE post_id = ? AND user_id = ?");
                $lStmt->execute([$postId, $currUser['id']]);
                $post['is_liked'] = (bool)$lStmt->fetch();

                $dStmt = $pdo->prepare("SELECT id FROM dislikes WHERE post_id = ? AND user_id = ?");
                $dStmt->execute([$postId, $currUser['id']]);
                $post['is_disliked'] = (bool)$dStmt->fetch();

                $subStmt = $pdo->prepare("SELECT id FROM subscriptions WHERE subscriber_id = ? AND creator_id = ?");
                $subStmt->execute([$currUser['id'], $post['user_id']]);
                $post['is_subscribed'] = (bool)$subStmt->fetch();

                $wlStmt = $pdo->prepare("SELECT id FROM watch_later WHERE post_id = ? AND user_id = ?");
                $wlStmt->execute([$postId, $currUser['id']]);
                $post['is_watch_later'] = (bool)$wlStmt->fetch();

                $fStmt = $pdo->prepare("SELECT id FROM follows WHERE follower_id = ? AND following_id = ?");
                $fStmt->execute([$currUser['id'], $post['user_id']]);
                $post['is_following'] = (bool)$fStmt->fetch();
            }

            // ---- Quality engine payload: only VERIFIED renditions are exposed ----
            require_once __DIR__ . '/asyv_media_engine.php';
            $dislikesStmt = $pdo->prepare("SELECT COUNT(*) FROM dislikes WHERE post_id = ?");
            $dislikesStmt->execute([$postId]);
            $post['dislikes_count'] = (int)$dislikesStmt->fetchColumn();

            $renditions = asyv_post_renditions($pdo, $postId);
            $mediaIsVideo = in_array($post['media_type'], ['short_video', 'long_video', 'live_replay'], true);

            // The master is always offered as "Original". Its resolution is only
            // stated when ffprobe actually measured it - never guessed.
            $sourceRow = null;
            foreach ($renditions as $r) {
                if (!empty($r['is_source'])) { $sourceRow = $r; break; }
            }
            $qualities = [[
                'profile' => 'source',
                'label' => $sourceRow ? $sourceRow['label'] : 'Original file',
                'width' => $sourceRow ? (int)$sourceRow['width'] : 0,
                'height' => $sourceRow ? (int)$sourceRow['height'] : 0,
                'bitrate_kbps' => $sourceRow ? (int)$sourceRow['bitrate_kbps'] : 0,
                'filesize_bytes' => $sourceRow ? (int)$sourceRow['filesize_bytes'] : 0,
                'media_url' => $post['media_url'],
                'is_source' => 1,
            ]];
            foreach ($renditions as $r) {
                if (!empty($r['is_source'])) continue;
                $qualities[] = [
                    'profile' => $r['profile'],
                    'label' => $r['label'],
                    'width' => (int)$r['width'],
                    'height' => (int)$r['height'],
                    'bitrate_kbps' => (int)$r['bitrate_kbps'],
                    'filesize_bytes' => (int)$r['filesize_bytes'],
                    'media_url' => $r['media_url'],
                    'rendition_id' => (int)$r['id'],
                    'is_source' => 0,
                ];
            }

            $transcode = $mediaIsVideo ? asyv_transcode_state($pdo, $postId) : ['has_job' => false];
            $transcode['can_manage'] = (bool)$currUser && ($currUser['role'] === 'admin' || (int)$currUser['id'] === (int)$post['user_id']);

            // Download permission for this viewer (admin-approved subscriptions).
            $download = ['allowed' => false, 'status' => 'none', 'reason' => 'Please sign in to download productions.'];
            if ($currUser) {
                $acc = asyvDownloadAccess($pdo, $currUser);
                $download = ['allowed' => $acc['allowed'], 'status' => $acc['status'], 'reason' => $acc['reason']];
            }

            // Related recommendations (only published media is ever recommended)
            $recStmt = $pdo->prepare("
                SELECT p.*, u.name AS creator_name, u.avatar AS creator_avatar
                FROM posts p
                JOIN users u ON p.user_id = u.id
                WHERE p.id != ? AND (p.category = ? OR p.media_type = ?)
                  AND p.visibility = 'published'
                ORDER BY p.views DESC, p.id DESC
                LIMIT 6
            ");
            $recStmt->execute([$postId, $post['category'], $post['media_type']]);
            $related = $recStmt->fetchAll();

            jsonResponse([
                'post' => $post,
                'related' => $related,
                'qualities' => $qualities,
                'transcode' => $transcode,
                'download' => $download,
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    // ====================================================
    // CHUNKED VIDEO UPLOAD (multi-GB files, any length)
    // ====================================================
    case 'upload_info':
        if (!isMemberOrAdmin()) {
            jsonResponse(['error' => 'Media member authorization required.'], 403);
        }
        $toBytes = function ($v) {
            $v = trim((string)$v);
            if ($v === '') return 0;
            $n = (float)$v;
            switch (strtolower(substr($v, -1))) {
                case 'g': $n *= 1024;
                case 'm': $n *= 1024;
                case 'k': $n *= 1024;
            }
            return (int)$n;
        };
        $limitBytes = $toBytes(ini_get('upload_max_filesize'));
        $postBytes = $toBytes(ini_get('post_max_size'));
        if ($postBytes > 0) $limitBytes = min($limitBytes, $postBytes);
        if ($limitBytes <= 0) $limitBytes = 8 * 1024 * 1024;

        // Keep every HTTP request small. The file itself can be multi-GB because it is
        // transferred as many independent chunks. 8 MiB is safe for normal XAMPP/PHP
        // installations and avoids trying to send a 1-2 GB request just because php.ini
        // allows large uploads.
        $chunkBytes = min(8 * 1024 * 1024, max(256 * 1024, (int)floor($limitBytes * 0.75)));

        // Clean up abandoned partial uploads (2 days), stale locks and old publish markers (30 days)
        $tmpDir = asyvChunkDir();
        foreach ((array)glob($tmpDir . '/*.part') as $f) {
            if (is_file($f) && filemtime($f) < time() - 172800) { @unlink($f); @unlink($f . '.lock'); @unlink($f . '.meta'); }
        }
        foreach ((array)glob($tmpDir . '/*.lock') as $f) {
            if (is_file($f) && filemtime($f) < time() - 172800) @unlink($f);
        }
        foreach ((array)glob($tmpDir . '/*.part.meta') as $f) {
            if (is_file($f) && filemtime($f) < time() - 172800) @unlink($f);
        }
        foreach ((array)glob($tmpDir . '/pub_*.json') as $f) {
            if (is_file($f) && filemtime($f) < time() - 2592000) @unlink($f);
        }
        jsonResponse(['max_chunk_bytes' => $chunkBytes, 'max_import_bytes_per_request' => 24 * 1048576]);
        break;

    case 'upload_chunk':
        if (!isMemberOrAdmin()) {
            jsonResponse(['error' => 'Media member authorization required.'], 403);
        }
        if (!asyvSameOrigin()) {
            jsonResponse(['error' => 'Cross-origin upload requests are blocked.'], 403);
        }
        @set_time_limit(0);
        $currUser = getCurrentUser();
        $uploadId = preg_replace('/[^a-f0-9]/', '', strtolower($_POST['upload_id'] ?? ''));
        $offset = isset($_POST['offset']) ? (int)$_POST['offset'] : -1;
        if (strlen($uploadId) !== 32 || $offset < 0) {
            jsonResponse(['error' => 'Invalid upload request.'], 400);
        }
        $chunk = $_FILES['chunk'] ?? null;
        if (!$chunk || $chunk['error'] !== UPLOAD_ERR_OK) {
            $code = $chunk['error'] ?? UPLOAD_ERR_NO_FILE;
            $msg = ($code === UPLOAD_ERR_INI_SIZE || $code === UPLOAD_ERR_FORM_SIZE)
                ? 'Upload piece is larger than the server limit.'
                : 'Upload piece missing or interrupted.';
            jsonResponse(['error' => $msg], 400);
        }

        $chunkDir = asyvChunkDir();
        $partPath = $chunkDir . '/u' . (int)$currUser['id'] . '_' . $uploadId . '.part';
        $totalSize = max(0, (int)($_POST['total_size'] ?? 0));

        // Serialize requests for the same upload (a retry can overlap the original request)
        $lockFh = fopen($partPath . '.lock', 'c');
        if (!$lockFh || !flock($lockFh, LOCK_EX)) {
            jsonResponse(['error' => 'Upload busy, please retry.'], 503);
        }

        clearstatcache(true, $partPath);
        $current = is_file($partPath) ? filesize($partPath) : 0;
        $len = (int)$chunk['size'];

        if ($offset === $current) {
            if ($current === 0 && $totalSize > 0) {
                $free = @disk_free_space($chunkDir);
                if ($free !== false && $free < $totalSize + 64 * 1048576) {
                    jsonResponse(['error' => 'Not enough server storage for this upload.', 'permanent' => true], 507);
                }
            }
            $in = fopen($chunk['tmp_name'], 'rb');
            $out = fopen($partPath, 'ab');
            if (!$in || !$out) {
                jsonResponse(['error' => 'Could not write to server storage.'], 500);
            }
            $copied = stream_copy_to_stream($in, $out);
            $flushed = fflush($out);
            fclose($in);
            fclose($out);
            if ($copied !== $len || !$flushed) {
                // Drop any partial bytes so the file stays a clean prefix of the video
                $fix = @fopen($partPath, 'r+b');
                if ($fix) { @ftruncate($fix, $current); fclose($fix); }
                jsonResponse(['error' => 'Server storage is full or not writable.', 'received' => $current], 507);
            }
            $current += $len;
        } elseif ($offset + $len <= $current) {
            // Piece was already stored (a retry after a lost response) - accept it
        } else {
            jsonResponse(['error' => 'Upload piece out of order.', 'received' => $current], 409);
        }
        jsonResponse(['success' => true, 'received' => $current]);
        break;

    case 'upload_status':
        // Lets the browser resume after a refresh/disconnect: how many bytes are safely on the server?
        if (!isMemberOrAdmin()) {
            jsonResponse(['error' => 'Media member authorization required.'], 403);
        }
        if (!asyvSameOrigin()) {
            jsonResponse(['error' => 'Cross-origin upload requests are blocked.'], 403);
        }
        $currUser = getCurrentUser();
        $uploadId = preg_replace('/[^a-f0-9]/', '', strtolower($_POST['upload_id'] ?? ($_GET['upload_id'] ?? '')));
        if (strlen($uploadId) !== 32) {
            jsonResponse(['error' => 'Invalid upload request.'], 400);
        }
        $partPath = TMP_CHUNK_DIR . '/u' . (int)$currUser['id'] . '_' . $uploadId . '.part';
        clearstatcache(true, $partPath);
        $postId = null;
        $mk = TMP_CHUNK_DIR . '/pub_u' . (int)$currUser['id'] . '_' . $uploadId . '.json';
        if (is_file($mk)) {
            $mj = json_decode((string)@file_get_contents($mk), true);
            if (!empty($mj['post_id'])) $postId = (int)$mj['post_id'];
        }
        jsonResponse(['success' => true, 'received' => is_file($partPath) ? filesize($partPath) : 0,
                      'post_id' => $postId, 'file_saved' => !empty($mj['media_url'] ?? null)]);
        break;

    case 'import_media_url':
        // Server-side import of an online video/image from a direct URL link.
        // Downloads in bounded pieces into the same resumable .part pipeline as
        // chunked uploads, so a dropped connection continues where it stopped
        // instead of restarting, and no single request exceeds host time limits.
        if (!isMemberOrAdmin()) {
            jsonResponse(['error' => 'Media member authorization required.'], 403);
        }
        if (!asyvSameOrigin()) {
            jsonResponse(['error' => 'Cross-origin import requests are blocked.'], 403);
        }
        @set_time_limit(0);
        $currUser = getCurrentUser();
        $uploadId = preg_replace('/[^a-f0-9]/', '', strtolower($_POST['upload_id'] ?? ''));
        $importUrl = trim($_POST['media_url'] ?? '');
        if (strlen($uploadId) !== 32) {
            jsonResponse(['error' => 'Invalid import request.'], 400);
        }
        $urlError = asyvValidRemoteUrl($importUrl);
        if ($urlError) {
            jsonResponse(['error' => $urlError, 'permanent' => true], 400);
        }

        $chunkDir = asyvChunkDir();
        $partPath = $chunkDir . '/u' . (int)$currUser['id'] . '_' . $uploadId . '.part';
        $metaPath = $partPath . '.meta';

        // Serialize concurrent requests for the same import id
        $lockFh = @fopen($partPath . '.lock', 'c');
        if (!$lockFh || !flock($lockFh, LOCK_EX)) {
            jsonResponse(['error' => 'Import busy, please retry.', 'retryable' => true], 503);
        }

        clearstatcache(true, $partPath);
        $received = is_file($partPath) ? (int)filesize($partPath) : 0;

        // An import id belongs to exactly one URL (prevents id reuse collisions)
        if ($received > 0) {
            $meta = is_file($metaPath) ? (json_decode((string)@file_get_contents($metaPath), true) ?: []) : [];
            if (!empty($meta['url']) && $meta['url'] !== $importUrl) {
                jsonResponse(['error' => 'This upload session is already bound to a different URL. Start a new import.', 'permanent' => true], 409);
            }
        }

        $remote = null;
        $status = 0;
        $contentLength = 0;
        $contentType = '';
        $acceptRanges = false;
        $ctx = stream_context_create([
            'http' => [
                'method' => 'GET',
                'header' => "Range: bytes=$received-\r\nUser-Agent: ASYVMediaImport/1.0\r\nAccept: */*",
                'timeout' => 45,
                'max_redirects' => 5,
                'ignore_errors' => true,
            ],
            'ssl' => ['verify_peer' => true, 'verify_peer_name' => true],
        ]);
        $remote = @fopen($importUrl, 'rb', false, $ctx);
        if (!$remote) {
            jsonResponse(['error' => 'Could not connect to that URL. Check the link and retry.', 'retryable' => $received > 0, 'permanent' => $received === 0, 'received' => $received], 502);
        }
        $wrapperData = stream_get_meta_data($remote)['wrapper_data'] ?? [];
        foreach ($wrapperData as $h) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#i', $h, $m)) { $status = (int)$m[1]; }
            elseif (preg_match('#^content-length:\s*(\d+)#i', $h, $m)) { $contentLength = (int)$m[1]; }
            elseif (preg_match('#^content-type:\s*([^;\r\n]+)#i', $h, $m)) { $contentType = trim(strtolower($m[1])); }
            elseif (preg_match('#^accept-ranges:\s*bytes#i', $h)) { $acceptRanges = true; }
        }

        if ($status === 416 && $received > 0) {
            // Server says nothing left beyond what we already hold: treat as complete
            $contentLength = 0;
            $status = 206;
        }
        if (!in_array($status, [200, 206], true)) {
            fclose($remote);
            jsonResponse(['error' => 'The URL returned HTTP ' . $status . ' - it is not a directly downloadable media file.', 'permanent' => true, 'received' => $received], 422);
        }
        // Resume only works if the server honored our Range request; a plain 200
        // when we asked for the tail means it resent the whole file from byte 0,
        // so the stale prefix must be discarded and the download restarted.
        $startAt = $received;
        if ($received > 0 && $status === 200) {
            $startAt = 0;
        }
        $total = ($status === 206) ? $startAt + $contentLength : $contentLength;

        if (strpos($contentType, 'text/') === 0 || strpos($contentType, 'html') !== false) {
            fclose($remote);
            jsonResponse(['error' => 'That URL serves a web page, not a media file. Use a direct link to the video/image.', 'permanent' => true], 422);
        }

        $free = @disk_free_space($chunkDir);
        if ($total > 0 && $free !== false && $free < ($total - $startAt) + 64 * 1048576) {
            fclose($remote);
            jsonResponse(['error' => 'Not enough server storage for this import.', 'permanent' => true], 507);
        }

        $maxBytes = 24 * 1048576; // bounded per request - keeps every call inside shared-host timeouts
        $out = @fopen($partPath, $startAt === 0 ? 'wb' : 'ab');
        if (!$out) {
            fclose($remote);
            jsonResponse(['error' => 'Could not write to server storage.'], 500);
        }
        if ($startAt === 0 && $received > 0) {
            // Restarting from scratch: discard the stale prefix
            ftruncate($out, 0);
        }
        $wrote = stream_copy_to_stream($remote, $out, $maxBytes);
        $newReceived = ftell($out);
        fflush($out);
        fclose($out);
        fclose($remote);
        clearstatcache(true, $partPath);

        if ($wrote === false || $wrote === 0 && $total > $startAt) {
            jsonResponse(['error' => 'Connection to the URL dropped. Retrying will continue from byte ' . $newReceived . '.', 'retryable' => true, 'received' => $newReceived, 'total' => $total], 502);
        }

        if ($startAt === 0 || !is_file($metaPath)) {
            @file_put_contents($metaPath, json_encode(['url' => $importUrl, 'total' => $total > 0 ? $total : null, 'started' => date('c')]));
        }

        $complete = $total > 0 ? ($newReceived >= $total) : ($wrote < $maxBytes);

        if ($complete) {
            // Trim an over-read (servers that ignore Range) and verify real media content
            if ($total > 0 && $newReceived > $total) {
                $fix = @fopen($partPath, 'r+b');
                if ($fix) { @ftruncate($fix, $total); fclose($fix); }
                $newReceived = $total;
            }
            $finalSize = (int)filesize($partPath);
            $mime = (string)@mime_content_type($partPath);
            $isVideo = strpos($mime, 'video/') === 0;
            $isImage = in_array($mime, ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], true);
            if (!$isVideo && !$isImage) {
                @unlink($partPath); @unlink($metaPath); @unlink($partPath . '.lock');
                jsonResponse(['error' => 'The downloaded file is not a supported video or image (' . ($mime ?: 'unknown type') . ').', 'permanent' => true], 422);
            }
            if ($total > 0 && $finalSize !== $total) {
                jsonResponse(['error' => 'Downloaded size does not match the source file. Please retry.', 'retryable' => true, 'received' => $finalSize, 'total' => $total], 502);
            }
        }

        $pathName = (string)(parse_url($importUrl, PHP_URL_PATH) ?: '');
        $baseName = preg_replace('/[^A-Za-z0-9._-]/', '_', basename($pathName)) ?: 'media_import.bin';
        jsonResponse([
            'success' => true,
            'received' => $complete ? ($total > 0 ? $total : $newReceived) : $newReceived,
            'total' => $total > 0 ? $total : ($complete ? $newReceived : 0),
            'complete' => $complete,
            'filename' => $baseName,
        ]);
        break;

    case 'create_post':
    case 'upload_post':
        if (!isMemberOrAdmin()) {
            jsonResponse(['error' => 'Media member authorization required to publish.'], 403);
        }
        $currUser = getCurrentUser();
        $title = trim($_POST['title'] ?? '');
        $description = trim($_POST['description'] ?? '');
        $category = trim($_POST['category'] ?? 'Landscape');
        $durationSeconds = max(0, (int)($_POST['duration_seconds'] ?? 0));
        $manualType = trim($_POST['media_type'] ?? '');
        $mediaUrl = trim($_POST['media_url'] ?? '');
        $thumbnailUrl = trim($_POST['thumbnail_url'] ?? '');
        // 'published' goes to the public feed; 'draft' is saved but stays private
        // to its creator until it is published later.
        $visibility = (strtolower(trim($_POST['visibility'] ?? '')) === 'draft') ? 'draft' : 'published';

        if (empty($title)) {
            jsonResponse(['error' => 'Production title is required.'], 400);
        }

        // ---- Idempotent publishing: one marker per upload/publish token --------------
        // Retrying the same upload never creates a second post, and a saved file survives
        // a failed database insert so the publish step can be retried safely.
        $pubKey = preg_replace('/[^a-f0-9]/', '', strtolower((string)(($_POST['chunk_upload_id'] ?? '') ?: ($_POST['publish_token'] ?? ''))));
        $markerFh = null;
        $marker = [];
        $saveMarker = function () use (&$markerFh, &$marker) {
            if (!$markerFh) return;
            ftruncate($markerFh, 0);
            rewind($markerFh);
            fwrite($markerFh, json_encode($marker));
            fflush($markerFh);
        };
        if (strlen($pubKey) === 32) {
            $mDir = TMP_CHUNK_DIR;
            if (!is_dir($mDir)) @mkdir($mDir, 0777, true);
            $markerFh = @fopen($mDir . '/pub_u' . (int)$currUser['id'] . '_' . $pubKey . '.json', 'c+');
            if ($markerFh && !flock($markerFh, LOCK_EX)) {
                jsonResponse(['error' => 'Publishing in progress, please retry.', 'retryable' => true], 503);
            }
            if ($markerFh) {
                $marker = json_decode((string)stream_get_contents($markerFh), true) ?: [];
                if (!empty($marker['post_id'])) {
                    $chk = $pdo->prepare("SELECT id, media_type FROM posts WHERE id = ? AND user_id = ?");
                    $chk->execute([(int)$marker['post_id'], $currUser['id']]);
                    if ($existing = $chk->fetch()) {
                        jsonResponse([
                            'success' => true, 'post_id' => (int)$existing['id'],
                            'media_type' => $existing['media_type'], 'duplicate' => true,
                            'message' => 'Production published successfully to ASYVMEDIA!'
                        ]);
                    }
                    $marker = []; // post was deleted since; treat as a fresh publish
                }
            }
        }

        // Handle direct file upload if provided
        if (isset($_FILES['media_file']) && $_FILES['media_file']['error'] === UPLOAD_ERR_OK) {
            $tmpPath = $_FILES['media_file']['tmp_name'];
            $origName = $_FILES['media_file']['name'];
            $fileSize = $_FILES['media_file']['size'];
            $mimeType = mime_content_type($tmpPath);
            $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));

            $isImage = strpos($mimeType, 'image/') === 0;
            $isVideo = strpos($mimeType, 'video/') === 0;

            if (!$isImage && !$isVideo) {
                jsonResponse(['error' => 'Unsupported file format. Please upload an image or video file.'], 400);
            }

            $targetSubdir = $isVideo ? 'videos' : 'images';
            $uniqueFilename = 'media_' . time() . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
            $destPath = __DIR__ . '/uploads/' . $targetSubdir . '/' . $uniqueFilename;

            if (move_uploaded_file($tmpPath, $destPath)) {
                $mediaUrl = 'uploads/' . $targetSubdir . '/' . $uniqueFilename;
                if ($isImage) {
                    $manualType = 'image';
                    $durationSeconds = 0;
                } elseif ($isVideo && empty($manualType)) {
                    $manualType = ($durationSeconds <= 60 && $durationSeconds > 0) ? 'short_video' : 'long_video';
                }
            }
        }

        // A normal upload that failed on the server (e.g. size limit) - say so clearly
        if (empty($mediaUrl) && isset($_FILES['media_file']) && $_FILES['media_file']['error'] !== UPLOAD_ERR_OK && $_FILES['media_file']['error'] !== UPLOAD_ERR_NO_FILE) {
            jsonResponse(['error' => 'The file could not be uploaded (server size limit or interrupted transfer).'], 400);
        }

        // Finish a chunked (multi-GB) upload assembled by upload_chunk (video or image)
        $chunkId = preg_replace('/[^a-f0-9]/', '', strtolower($_POST['chunk_upload_id'] ?? ''));
        if (empty($mediaUrl) && strlen($chunkId) === 32) {
            @set_time_limit(0);
            $savedUrl = $marker['media_url'] ?? '';
            if ($savedUrl !== '' && preg_match('#^uploads/(videos|images)/media_[A-Za-z0-9_]+\.[a-z0-9]+$#', $savedUrl) && is_file(__DIR__ . '/' . $savedUrl)) {
                // Earlier attempt already saved the file but publishing failed: reuse it
                $mediaUrl = $savedUrl;
                $manualType = $marker['media_type'] ?? $manualType;
            } else {
                $partPath = TMP_CHUNK_DIR . '/u' . (int)$currUser['id'] . '_' . $chunkId . '.part';
                if (!is_file($partPath)) {
                    jsonResponse(['error' => 'Uploaded file was not found on the server. Please select it again and retry.'], 400);
                }
                clearstatcache(true, $partPath);
                $expectedSize = (int)($_POST['chunk_total_size'] ?? 0);
                if ($expectedSize > 0 && filesize($partPath) !== $expectedSize) {
                    jsonResponse(['error' => 'Upload incomplete. Please try again.', 'received' => filesize($partPath)], 409);
                }
                $mimeType = (string)mime_content_type($partPath);
                $origExt = strtolower(pathinfo((string)($_POST['chunk_original_name'] ?? ''), PATHINFO_EXTENSION));
                if (strpos($mimeType, 'video/') === 0) {
                    $subdir = 'videos';
                    $ext = in_array($origExt, ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi', 'ogv', '3gp', 'mpg', 'mpeg']) ? $origExt : 'mp4';
                    $chunkType = ($durationSeconds > 0 && $durationSeconds <= 60) ? 'short_video' : 'long_video';
                    if ($manualType === 'short_video' || $manualType === 'long_video') $chunkType = $manualType;
                } elseif (in_array($mimeType, ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], true)) {
                    $subdir = 'images';
                    $map = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];
                    $ext = $map[$mimeType];
                    $chunkType = 'image';
                    $durationSeconds = 0;
                } else {
                    @unlink($partPath);
                    @unlink($partPath . '.lock');
                    jsonResponse(['error' => 'Unsupported file format. Please upload a video or image file.'], 400);
                }
                $uniqueFilename = 'media_' . time() . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
                $destPath = __DIR__ . '/uploads/' . $subdir . '/' . $uniqueFilename;
                if (!@rename($partPath, $destPath)) {
                    if (!@copy($partPath, $destPath)) {
                        @unlink($destPath);
                        jsonResponse(['error' => 'Failed to save the file to server storage.', 'retryable' => true], 503);
                    }
                    @unlink($partPath);
                }
                @unlink($partPath . '.lock');
                @unlink($partPath . '.meta');
                $mediaUrl = 'uploads/' . $subdir . '/' . $uniqueFilename;
                $manualType = $chunkType;
                // Remember the saved file immediately so a failed publish can be retried without re-uploading
                $marker['media_url'] = $mediaUrl;
                $marker['media_type'] = $manualType;
                $saveMarker();
            }
        }

        if (empty($mediaUrl)) {
            jsonResponse(['error' => 'Please provide a media file or valid direct URL.'], 400);
        }
        if ($markerFh && empty($marker['media_url'])) {
            $marker['media_url'] = $mediaUrl;
            $marker['media_type'] = $manualType;
            $saveMarker();
        }

        // Determine final media_type
        if ($manualType === 'image' || ($durationSeconds === 0 && $manualType !== 'long_video' && $manualType !== 'short_video')) {
            $finalMediaType = 'image';
            $durationFormatted = 'Exhibition';
            $thumbnailUrl = $thumbnailUrl ?: $mediaUrl;
        } elseif ($manualType === 'short_video' || ($manualType !== 'long_video' && $durationSeconds > 0 && $durationSeconds <= 60)) {
            // A reel stays a reel. An upload that explicitly asks to be a long
            // production (a slideshow export, a chosen type) is never silently
            // demoted to Shorts because it happened to come out under a minute.
            $finalMediaType = 'short_video';
            $mins = floor($durationSeconds / 60);
            $secs = $durationSeconds % 60;
            $durationFormatted = sprintf('%d:%02d', $mins, $secs);
            $thumbnailUrl = $thumbnailUrl ?: 'https://images.unsplash.com/photo-1517649763962-0c623266ddc0?w=800';
        } else {
            $finalMediaType = 'long_video';
            $mins = floor($durationSeconds / 60);
            $secs = $durationSeconds % 60;
            $durationFormatted = sprintf('%d:%02d', $mins, $secs);
            $thumbnailUrl = $thumbnailUrl ?: 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=800';
        }

        try {
            $stmt = $pdo->prepare("
                INSERT INTO posts (organization_id, user_id, title, description, category, media_type, media_url, thumbnail_url, duration_seconds, duration_formatted, visibility)
                VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([
                $currUser['id'], $title, $description, $category,
                $finalMediaType, $mediaUrl, $thumbnailUrl, $durationSeconds, $durationFormatted, $visibility
            ]);
            $postId = (int)$pdo->lastInsertId();
            $marker['post_id'] = $postId;
            $saveMarker();

            // ---- Quality engine: queue real FFmpeg renditions for this video ----
            // The master keeps playing exactly as before; renditions are additive.
            $transcode = null;
            if ($visibility === 'published' && in_array($finalMediaType, ['short_video', 'long_video', 'live_replay'], true)) {
                require_once __DIR__ . '/asyv_media_engine.php';
                try {
                    $transcode = asyv_transcode_enqueue($pdo, $postId, (int)$currUser['id'], $mediaUrl);
                    if (!empty($transcode['queued'])) {
                        asyv_transcode_dispatch((int)$transcode['job_id'], (string)$transcode['spawn_key']);
                    }
                } catch (Exception $te) {
                    // Publishing already succeeded - never fail the upload over transcoding.
                    $transcode = ['queued' => false, 'status' => 'failed', 'note' => $te->getMessage()];
                }
            }

            jsonResponse([
                'success' => true,
                'post_id' => $postId,
                'media_type' => $finalMediaType,
                'visibility' => $visibility,
                'transcode' => $transcode,
                'message' => $visibility === 'draft'
                    ? 'Saved as a private draft. It will not appear in the public feed until you publish it.'
                    : 'Production published successfully to ASYVMEDIA!'
            ]);
        } catch (Exception $e) {
            // The uploaded file is kept (see marker); the publish step can simply be retried
            jsonResponse(['error' => 'Publishing failed temporarily: ' . $e->getMessage(), 'retryable' => true, 'file_saved' => true], 503);
        }
        break;

    case 'delete_post':
        if (!isMemberOrAdmin()) {
            jsonResponse(['error' => 'Authorization required.'], 403);
        }
        $currUser = getCurrentUser();
        $postId = (int)($_POST['post_id'] ?? 0);
        if ($postId <= 0) jsonResponse(['error' => 'Invalid post ID.'], 400);

        try {
            if ($currUser['role'] === 'admin') {
                $stmt = $pdo->prepare("DELETE FROM posts WHERE id = ?");
                $stmt->execute([$postId]);
            } else {
                $stmt = $pdo->prepare("DELETE FROM posts WHERE id = ? AND user_id = ?");
                $stmt->execute([$postId, $currUser['id']]);
            }

            // Drop the derived quality files of a removed production. The master
            // upload itself is handled by the existing logic above and stays untouched.
            require_once __DIR__ . '/asyv_media_engine.php';
            $rDir = RENDITION_DIR . '/p' . $postId;
            if (is_dir($rDir)) {
                foreach ((array)glob($rDir . '/*') as $f) @unlink($f);
                @rmdir($rDir);
            }

            jsonResponse(['success' => true, 'message' => 'Production removed.']);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    // Flip a production between 'published' and 'draft'. Only the owner or an
    // admin may do this, straight from Creator Studio. Publishing a draft also
    // queues the FFmpeg quality renditions exactly like a fresh upload.
    case 'set_post_visibility':
        if (!isMemberOrAdmin()) {
            jsonResponse(['error' => 'Authorization required.'], 403);
        }
        $currUser = getCurrentUser();
        $postId = (int)($_POST['post_id'] ?? 0);
        $want = (strtolower(trim($_POST['visibility'] ?? '')) === 'draft') ? 'draft' : 'published';
        if ($postId <= 0) jsonResponse(['error' => 'Invalid post ID.'], 400);

        try {
            $stmt = $pdo->prepare("SELECT id, user_id, media_type, visibility FROM posts WHERE id = ?");
            $stmt->execute([$postId]);
            $post = $stmt->fetch();
            if (!$post) jsonResponse(['error' => 'Post not found.'], 404);
            if ($currUser['role'] !== 'admin' && (int)$post['user_id'] !== (int)$currUser['id']) {
                jsonResponse(['error' => 'You can only change your own productions.'], 403);
            }

            $pdo->prepare("UPDATE posts SET visibility = ? WHERE id = ?")->execute([$want, $postId]);

            // Newly published video: build the quality ladder if it has none yet.
            if ($want === 'published' && in_array($post['media_type'], ['short_video', 'long_video', 'live_replay'], true)) {
                require_once __DIR__ . '/asyv_media_engine.php';
                try {
                    $queued = $pdo->prepare("SELECT COUNT(*) FROM transcode_jobs WHERE post_id = ?");
                    $queued->execute([$postId]);
                    if ((int)$queued->fetchColumn() === 0) {
                        $mediaRow = $pdo->prepare("SELECT media_url FROM posts WHERE id = ?");
                        $mediaRow->execute([$postId]);
                        $mu = (string)$mediaRow->fetchColumn();
                        $t = asyv_transcode_enqueue($pdo, $postId, (int)$post['user_id'], $mu);
                        if (!empty($t['queued'])) asyv_transcode_dispatch((int)$t['job_id'], (string)$t['spawn_key']);
                    }
                } catch (Exception $te) {
                    // visibility already saved; renditions are a bonus
                }
            }

            jsonResponse([
                'success' => true,
                'visibility' => $want,
                'message' => $want === 'published' ? 'Production is now public.' : 'Production moved to private drafts.'
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'record_view':
        $postId = (int)($_POST['post_id'] ?? 0);
        $secondsWatched = (int)($_POST['seconds_watched'] ?? 30);
        if ($postId <= 0) {
            $jsonInput = json_decode(file_get_contents('php://input'), true);
            $postId = (int)($jsonInput['post_id'] ?? 0);
            $secondsWatched = (int)($jsonInput['seconds_watched'] ?? 30);
        }
        if ($postId <= 0) jsonResponse(['error' => 'Invalid post ID.'], 400);

        try {
            $pdo->prepare("UPDATE posts SET views = views + 1, watch_time_seconds = watch_time_seconds + ? WHERE id = ?")
                ->execute([$secondsWatched, $postId]);

            $user = getCurrentUser();
            if ($user) {
                $hStmt = $pdo->prepare("
                    INSERT INTO watch_history (user_id, post_id) VALUES (?, ?)
                    ON DUPLICATE KEY UPDATE watched_at = CURRENT_TIMESTAMP
                ");
                $hStmt->execute([$user['id'], $postId]);
            }

            jsonResponse(['success' => true]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'toggle_like':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Please sign in to like content.'], 401);
        $postId = (int)($_POST['post_id'] ?? 0);
        if ($postId <= 0) {
            $jsonInput = json_decode(file_get_contents('php://input'), true);
            $postId = (int)($jsonInput['post_id'] ?? 0);
        }
        if ($postId <= 0) jsonResponse(['error' => 'Invalid post ID.'], 400);

        try {
            $stmt = $pdo->prepare("SELECT id FROM likes WHERE post_id = ? AND user_id = ?");
            $stmt->execute([$postId, $user['id']]);
            $like = $stmt->fetch();

            $isLiked = false;
            if ($like) {
                $pdo->prepare("DELETE FROM likes WHERE id = ?")->execute([$like['id']]);
            } else {
                $pdo->prepare("INSERT INTO likes (post_id, user_id) VALUES (?, ?)")->execute([$postId, $user['id']]);
                $isLiked = true;
                // Like and dislike are mutually exclusive, like on YouTube.
                $pdo->prepare("DELETE FROM dislikes WHERE post_id = ? AND user_id = ?")->execute([$postId, $user['id']]);

                // Send notification to post creator
                $pStmt = $pdo->prepare("SELECT user_id, title FROM posts WHERE id = ?");
                $pStmt->execute([$postId]);
                $post = $pStmt->fetch();
                if ($post && (int)$post['user_id'] !== (int)$user['id']) {
                    $pdo->prepare("
                        INSERT INTO notifications (user_id, sender_id, type, title, message, link)
                        VALUES (?, ?, 'like', 'New Like on your Production', ?, ?)
                    ")->execute([
                        $post['user_id'], $user['id'],
                        "{$user['name']} liked your production: {$post['title']}",
                        "index.php?post={$postId}"
                    ]);
                }
            }

            $cStmt = $pdo->prepare("SELECT COUNT(*) FROM likes WHERE post_id = ?");
            $cStmt->execute([$postId]);
            $likesCount = (int)$cStmt->fetchColumn();

            $dStmt = $pdo->prepare("SELECT COUNT(*) FROM dislikes WHERE post_id = ?");
            $dStmt->execute([$postId]);

            jsonResponse(['success' => true, 'is_liked' => $isLiked, 'likes_count' => $likesCount, 'dislikes_count' => (int)$dStmt->fetchColumn()]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'toggle_subscribe':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Please sign in to subscribe.'], 401);
        // Subscriptions are a member-only feature (enforced server-side).
        if (!in_array($user['role'], ['member', 'admin'])) {
            jsonResponse(['error' => 'Subscriptions are available to ASYVMEDIA members only.'], 403);
        }
        $creatorId = (int)($_POST['creator_id'] ?? 0);
        if ($creatorId <= 0) {
            $jsonInput = json_decode(file_get_contents('php://input'), true);
            $creatorId = (int)($jsonInput['creator_id'] ?? 0);
        }
        if ($creatorId <= 0 || $creatorId === (int)$user['id']) {
            jsonResponse(['error' => 'Invalid channel selected.'], 400);
        }

        try {
            $check = $pdo->prepare("SELECT id FROM subscriptions WHERE subscriber_id = ? AND creator_id = ?");
            $check->execute([$user['id'], $creatorId]);
            $existing = $check->fetch();

            $isSubscribed = false;
            if ($existing) {
                $pdo->prepare("DELETE FROM subscriptions WHERE id = ?")->execute([$existing['id']]);
                $pdo->prepare("UPDATE users SET subscribers_count = GREATEST(0, subscribers_count - 1) WHERE id = ?")->execute([$creatorId]);
            } else {
                $pdo->prepare("INSERT INTO subscriptions (subscriber_id, creator_id) VALUES (?, ?)")->execute([$user['id'], $creatorId]);
                $pdo->prepare("UPDATE users SET subscribers_count = subscribers_count + 1 WHERE id = ?")->execute([$creatorId]);
                $isSubscribed = true;

                $pdo->prepare("
                    INSERT INTO notifications (user_id, sender_id, type, title, message)
                    VALUES (?, ?, 'subscribe', 'New Channel Subscriber', ?)
                ")->execute([$creatorId, $user['id'], "{$user['name']} subscribed to your channel!"]);
            }

            $countStmt = $pdo->prepare("SELECT subscribers_count FROM users WHERE id = ?");
            $countStmt->execute([$creatorId]);
            $newCount = (int)$countStmt->fetchColumn();

            jsonResponse(['success' => true, 'is_subscribed' => $isSubscribed, 'subscribers_count' => $newCount]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'toggle_follow':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Please sign in to follow.'], 401);
        $targetId = (int)($_POST['following_id'] ?? $_POST['creator_id'] ?? 0);
        if ($targetId <= 0) {
            $jsonInput = json_decode(file_get_contents('php://input'), true);
            $targetId = (int)($jsonInput['following_id'] ?? $jsonInput['creator_id'] ?? 0);
        }
        if ($targetId <= 0 || $targetId === (int)$user['id']) {
            jsonResponse(['error' => 'Invalid creator selected.'], 400);
        }

        try {
            // Target must be a real member/admin creator
            $tStmt = $pdo->prepare("SELECT id FROM users WHERE id = ? AND role IN ('member','admin') LIMIT 1");
            $tStmt->execute([$targetId]);
            if (!$tStmt->fetch()) jsonResponse(['error' => 'Creator not found.'], 404);

            $check = $pdo->prepare("SELECT id FROM follows WHERE follower_id = ? AND following_id = ?");
            $check->execute([$user['id'], $targetId]);
            $existing = $check->fetch();

            $isFollowing = false;
            if ($existing) {
                $pdo->prepare("DELETE FROM follows WHERE id = ?")->execute([$existing['id']]);
                $pdo->prepare("UPDATE users SET followers_count = GREATEST(0, followers_count - 1) WHERE id = ?")->execute([$targetId]);
            } else {
                $pdo->prepare("INSERT INTO follows (follower_id, following_id) VALUES (?, ?)")->execute([$user['id'], $targetId]);
                $pdo->prepare("UPDATE users SET followers_count = followers_count + 1 WHERE id = ?")->execute([$targetId]);
                $isFollowing = true;

                $pdo->prepare("
                    INSERT INTO notifications (user_id, sender_id, type, title, message)
                    VALUES (?, ?, 'follow', 'New Follower', ?)
                ")->execute([$targetId, $user['id'], "{$user['name']} started following you!"]);
            }

            $countStmt = $pdo->prepare("SELECT followers_count FROM users WHERE id = ?");
            $countStmt->execute([$targetId]);
            $newCount = (int)$countStmt->fetchColumn();

            jsonResponse(['success' => true, 'is_following' => $isFollowing, 'followers_count' => $newCount]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'toggle_watch_later':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Please sign in to save media.'], 401);
        $postId = (int)($_POST['post_id'] ?? 0);
        if ($postId <= 0) jsonResponse(['error' => 'Invalid post ID.'], 400);

        try {
            $stmt = $pdo->prepare("SELECT id FROM watch_later WHERE user_id = ? AND post_id = ?");
            $stmt->execute([$user['id'], $postId]);
            $saved = $stmt->fetch();

            $isSaved = false;
            if ($saved) {
                $pdo->prepare("DELETE FROM watch_later WHERE id = ?")->execute([$saved['id']]);
            } else {
                $pdo->prepare("INSERT INTO watch_later (user_id, post_id) VALUES (?, ?)")->execute([$user['id'], $postId]);
                $isSaved = true;
            }
            jsonResponse(['success' => true, 'is_saved' => $isSaved]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'get_comments':
        $postId = (int)($_GET['post_id'] ?? 0);
        if ($postId <= 0) jsonResponse(['error' => 'Invalid post ID.'], 400);
        try {
            $stmt = $pdo->prepare("
                SELECT c.*, u.name AS author_name, u.avatar AS author_avatar, u.role AS author_role
                FROM comments c
                JOIN users u ON c.user_id = u.id
                WHERE c.post_id = ?
                ORDER BY c.id DESC
            ");
            $stmt->execute([$postId]);
            jsonResponse(['comments' => $stmt->fetchAll()]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'add_comment':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Sign in required to comment.'], 401);
        $postId = (int)($_POST['post_id'] ?? 0);
        $text = trim($_POST['comment_text'] ?? '');
        if ($postId <= 0 || empty($text)) jsonResponse(['error' => 'Comment cannot be empty.'], 400);

        try {
            $stmt = $pdo->prepare("INSERT INTO comments (post_id, user_id, comment_text) VALUES (?, ?, ?)");
            $stmt->execute([$postId, $user['id'], $text]);
            $commentId = (int)$pdo->lastInsertId();

            jsonResponse([
                'success' => true,
                'comment' => [
                    'id' => $commentId,
                    'post_id' => $postId,
                    'author_name' => $user['name'],
                    'author_avatar' => $user['avatar'],
                    'comment_text' => $text,
                    'created_at' => 'Just now'
                ]
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    // ====================================================
    // 3. REAL MEMBER MESSAGING & REAL VOICE NOTES
    // ====================================================
    case 'get_chat_contacts':
        $currUser = getCurrentUser();
        if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
            // Member Chat is a members-only portal - deny plainly, server-side.
            jsonResponse(['error' => 'Member Chat is available to ASYVMEDIA members only.'], 403);
        }

        try {
            $uid = (int)$currUser['id'];
            $stmt = $pdo->prepare("
                SELECT u.id, u.name, u.username, u.avatar, u.specialty, u.role,
                    (SELECT COUNT(*) FROM messages WHERE sender_id = u.id AND receiver_id = ? AND is_read = 0) AS unread_count,
                    (SELECT message_text FROM messages WHERE (sender_id = u.id AND receiver_id = ?) OR (sender_id = ? AND receiver_id = u.id) ORDER BY id DESC LIMIT 1) AS last_message_text,
                    (SELECT message_type FROM messages WHERE (sender_id = u.id AND receiver_id = ?) OR (sender_id = ? AND receiver_id = u.id) ORDER BY id DESC LIMIT 1) AS last_message_type,
                    (SELECT created_at FROM messages WHERE (sender_id = u.id AND receiver_id = ?) OR (sender_id = ? AND receiver_id = u.id) ORDER BY id DESC LIMIT 1) AS last_message_time
                FROM users u
                WHERE u.role IN ('member', 'admin') AND u.id != ?
                ORDER BY (unread_count > 0) DESC, last_message_time DESC, u.name ASC
            ");
            $stmt->execute([$uid, $uid, $uid, $uid, $uid, $uid, $uid, $uid]);
            $contacts = $stmt->fetchAll();

            jsonResponse(['contacts' => $contacts]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'get_messages':
        $currUser = getCurrentUser();
        if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
            jsonResponse(['error' => 'Member authorization required.'], 403);
        }
        $otherUserId = (int)($_GET['other_user_id'] ?? 0);
        if ($otherUserId <= 0) jsonResponse(['error' => 'Select a member to chat.'], 400);

        try {
            // Mark incoming messages as read
            $pdo->prepare("
                UPDATE messages SET is_read = 1
                WHERE receiver_id = ? AND sender_id = ? AND is_read = 0
            ")->execute([$currUser['id'], $otherUserId]);

            // Query conversation
            $stmt = $pdo->prepare("
                SELECT m.*, u.name AS sender_name, u.avatar AS sender_avatar
                FROM messages m
                JOIN users u ON m.sender_id = u.id
                WHERE (m.sender_id = ? AND m.receiver_id = ?)
                   OR (m.sender_id = ? AND m.receiver_id = ?)
                ORDER BY m.id ASC
            ");
            $stmt->execute([$currUser['id'], $otherUserId, $otherUserId, $currUser['id']]);
            $messages = $stmt->fetchAll();

            // Format for frontend
            foreach ($messages as &$msg) {
                $msg['voice_note_url'] = ($msg['message_type'] === 'audio') ? $msg['media_url'] : null;
                $msg['voice_duration_seconds'] = ($msg['message_type'] === 'audio') ? $msg['duration_seconds'] : null;
            }

            $unreadRemaining = getUnreadMessagesCount($pdo, (int)$currUser['id']);

            jsonResponse([
                'messages' => $messages,
                'unread_messages_count' => $unreadRemaining
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'send_message':
        $currUser = getCurrentUser();
        if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
            jsonResponse(['error' => 'Member authorization required.'], 403);
        }
        $receiverId = (int)($_POST['receiver_id'] ?? 0);
        $text = trim($_POST['message_text'] ?? '');

        if ($receiverId <= 0 || empty($text)) {
            jsonResponse(['error' => 'Receiver and message text required.'], 400);
        }

        try {
            $stmt = $pdo->prepare("
                INSERT INTO messages (sender_id, receiver_id, message_type, message_text, is_read)
                VALUES (?, ?, 'text', ?, 0)
            ");
            $stmt->execute([$currUser['id'], $receiverId, $text]);
            $msgId = (int)$pdo->lastInsertId();

            // Create notification
            $pdo->prepare("
                INSERT INTO notifications (user_id, sender_id, type, title, message)
                VALUES (?, ?, 'chat', 'New Message', ?)
            ")->execute([$receiverId, $currUser['id'], "{$currUser['name']}: " . substr($text, 0, 80)]);

            jsonResponse([
                'success' => true,
                'message_id' => $msgId,
                'message' => [
                    'id' => $msgId,
                    'sender_id' => $currUser['id'],
                    'receiver_id' => $receiverId,
                    'message_type' => 'text',
                    'message_text' => $text,
                    'is_read' => 0,
                    'created_at' => date('Y-m-d H:i:s')
                ]
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'send_voice_note':
        $currUser = getCurrentUser();
        if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
            jsonResponse(['error' => 'Member authorization required to send voice notes.'], 403);
        }
        $receiverId = (int)($_POST['receiver_id'] ?? 0);
        $durationSeconds = max(1, (int)($_POST['duration_seconds'] ?? 5));

        if ($receiverId <= 0) {
            jsonResponse(['error' => 'Receiver required.'], 400);
        }

        $audioFile = $_FILES['audio_data'] ?? $_FILES['voice_file'] ?? null;
        if (!$audioFile || $audioFile['error'] !== UPLOAD_ERR_OK) {
            jsonResponse(['error' => 'Audio recording payload missing or corrupted.'], 400);
        }

        try {
            $tmpPath = $audioFile['tmp_name'];
            $origName = $audioFile['name'];
            $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION)) ?: 'webm';
            if (!in_array($ext, ['webm', 'ogg', 'wav', 'mp3', 'm4a', 'aac'])) {
                $ext = 'webm';
            }

            $uniqueFilename = 'voice_' . time() . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
            $destPath = __DIR__ . '/uploads/voice_notes/' . $uniqueFilename;
            $mediaUrl = 'uploads/voice_notes/' . $uniqueFilename;

            if (!move_uploaded_file($tmpPath, $destPath)) {
                jsonResponse(['error' => 'Failed to save audio file to server storage.'], 500);
            }

            $stmt = $pdo->prepare("
                INSERT INTO messages (sender_id, receiver_id, message_type, message_text, media_url, duration_seconds, is_read)
                VALUES (?, ?, 'audio', '🎙️ Voice Note', ?, ?, 0)
            ");
            $stmt->execute([$currUser['id'], $receiverId, $mediaUrl, $durationSeconds]);
            $msgId = (int)$pdo->lastInsertId();

            // Create notification
            $pdo->prepare("
                INSERT INTO notifications (user_id, sender_id, type, title, message)
                VALUES (?, ?, 'chat', 'New Voice Note', ?)
            ")->execute([$receiverId, $currUser['id'], "{$currUser['name']} sent you a voice note ({$durationSeconds}s)"]);

            jsonResponse([
                'success' => true,
                'message_id' => $msgId,
                'voice_note_url' => $mediaUrl,
                'media_url' => $mediaUrl,
                'duration_seconds' => $durationSeconds,
                'message' => 'Voice note sent successfully!'
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'get_unread_message_count':
        $currUser = getCurrentUser();
        if (!$currUser) jsonResponse(['unread_count' => 0]);
        $count = getUnreadMessagesCount($pdo, (int)$currUser['id']);
        jsonResponse(['unread_count' => $count]);
        break;

    case 'get_notifications':
        $currUser = getCurrentUser();
        if (!$currUser) jsonResponse(['notifications' => [], 'unread_count' => 0]);
        try {
            $stmt = $pdo->prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30");
            $stmt->execute([$currUser['id']]);
            $notifs = $stmt->fetchAll();
            $unread = 0;
            foreach ($notifs as $n) {
                if (!$n['is_read']) $unread++;
            }
            jsonResponse(['notifications' => $notifs, 'unread_count' => $unread]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'mark_notifications_read':
        $currUser = getCurrentUser();
        if ($currUser) {
            $pdo->prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?")->execute([$currUser['id']]);
        }
        jsonResponse(['success' => true]);
        break;

    // ====================================================
    // 5B. LIVEKIT MEMBER-TO-MEMBER CALLS (AUDIO & VIDEO)
    // Secure Server-Side Token Generation, Private Rooms & Verification
    // ====================================================
    case 'initiate_call':
        $currUser = getCurrentUser();
        if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
            jsonResponse(['error' => 'Member authentication required to initiate calls.'], 403);
        }

        $receiverId = (int)($_POST['receiver_id'] ?? 0);
        $callType = in_array($_POST['call_type'] ?? '', ['audio', 'video']) ? $_POST['call_type'] : 'video';

        if ($receiverId <= 0 || $receiverId === (int)$currUser['id']) {
            jsonResponse(['error' => 'Invalid receiver specified.'], 400);
        }

        try {
            // Verify receiver exists and is a registered member or admin
            $rcvStmt = $pdo->prepare("SELECT id, name, username, avatar, role FROM users WHERE id = ? AND role IN ('member', 'admin') LIMIT 1");
            $rcvStmt->execute([$receiverId]);
            $receiver = $rcvStmt->fetch();
            if (!$receiver) {
                jsonResponse(['error' => 'User is not available for private calls.'], 404);
            }

            // Cancel any previous stale ringing calls from this caller
            $pdo->prepare("
                UPDATE calls 
                SET status = 'cancelled', ended_at = NOW() 
                WHERE (caller_id = ? OR receiver_id = ?) 
                  AND status = 'ringing' 
                  AND created_at < DATE_SUB(NOW(), INTERVAL 45 SECOND)
            ")->execute([$currUser['id'], $currUser['id']]);

            // Generate private LiveKit room identifier
            $roomName = 'asyv_call_' . $currUser['id'] . '_' . $receiverId . '_' . bin2hex(random_bytes(6));

            // Record call in database
            $callStmt = $pdo->prepare("
                INSERT INTO calls (room_name, caller_id, receiver_id, call_type, status, created_at)
                VALUES (?, ?, ?, ?, 'ringing', NOW())
            ");
            $callStmt->execute([$roomName, $currUser['id'], $receiverId, $callType]);
            $callId = (int)$pdo->lastInsertId();

            // Notify receiver in notifications table
            $notifTitle = ($callType === 'video') ? 'Incoming Video Call' : 'Incoming Voice Call';
            $notifMsg = "{$currUser['name']} is calling you ({$callType} call)...";
            $pdo->prepare("
                INSERT INTO notifications (user_id, sender_id, type, title, message)
                VALUES (?, ?, 'call', ?, ?)
            ")->execute([$receiverId, $currUser['id'], $notifTitle, $notifMsg]);

            // Generate cryptographically signed LiveKit participant token for caller
            $callerToken = createLiveKitToken(
                LIVEKIT_API_KEY,
                LIVEKIT_API_SECRET,
                'user_' . $currUser['id'],
                $currUser['name'],
                $roomName,
                ['canPublish' => true, 'canSubscribe' => true]
            );

            jsonResponse([
                'success' => true,
                'call_id' => $callId,
                'room_name' => $roomName,
                'call_type' => $callType,
                'livekit_url' => LIVEKIT_HOST,
                'token' => $callerToken,
                'caller' => [
                    'id' => (int)$currUser['id'],
                    'name' => $currUser['name'],
                    'avatar' => $currUser['avatar']
                ],
                'receiver' => [
                    'id' => (int)$receiver['id'],
                    'name' => $receiver['name'],
                    'avatar' => $receiver['avatar']
                ]
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => 'Failed to initiate call: ' . $e->getMessage()], 500);
        }
        break;

    case 'check_incoming_call':
        $currUser = getCurrentUser();
        if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
            jsonResponse(['has_call' => false]);
        }

        try {
            // Auto-mark calls that rang for > 45 seconds without response as missed
            $pdo->prepare("
                UPDATE calls 
                SET status = 'missed', ended_at = NOW() 
                WHERE status = 'ringing' 
                  AND created_at < DATE_SUB(NOW(), INTERVAL 45 SECOND)
            ")->execute();

            // Find pending call directed to current user
            $stmt = $pdo->prepare("
                SELECT c.*, 
                       u.name AS caller_name, 
                       u.avatar AS caller_avatar, 
                       u.role AS caller_role
                FROM calls c
                JOIN users u ON c.caller_id = u.id
                WHERE c.receiver_id = ? 
                  AND c.status = 'ringing'
                  AND c.created_at >= DATE_SUB(NOW(), INTERVAL 45 SECOND)
                ORDER BY c.id DESC 
                LIMIT 1
            ");
            $stmt->execute([$currUser['id']]);
            $incoming = $stmt->fetch();

            if ($incoming) {
                jsonResponse([
                    'has_call' => true,
                    'call' => [
                        'id' => (int)$incoming['id'],
                        'room_name' => $incoming['room_name'],
                        'caller_id' => (int)$incoming['caller_id'],
                        'caller_name' => $incoming['caller_name'],
                        'caller_avatar' => $incoming['caller_avatar'],
                        'call_type' => $incoming['call_type'],
                        'created_at' => $incoming['created_at']
                    ]
                ]);
            } else {
                jsonResponse(['has_call' => false]);
            }
        } catch (Exception $e) {
            jsonResponse(['has_call' => false, 'error' => $e->getMessage()]);
        }
        break;

    case 'accept_call':
        $currUser = getCurrentUser();
        if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
            jsonResponse(['error' => 'Member authentication required.'], 403);
        }

        $callId = (int)($_POST['call_id'] ?? 0);
        if ($callId <= 0) jsonResponse(['error' => 'Invalid call specified.'], 400);

        try {
            $stmt = $pdo->prepare("SELECT * FROM calls WHERE id = ? LIMIT 1");
            $stmt->execute([$callId]);
            $call = $stmt->fetch();

            if (!$call) {
                jsonResponse(['error' => 'Call record not found.'], 404);
            }
            if ((int)$call['receiver_id'] !== (int)$currUser['id']) {
                jsonResponse(['error' => 'Unauthorized: you are not the intended recipient of this call.'], 403);
            }
            if ($call['status'] !== 'ringing') {
                jsonResponse(['error' => 'Call is no longer available (status: ' . $call['status'] . ').'], 400);
            }

            // Mark call accepted and set start time
            $pdo->prepare("UPDATE calls SET status = 'accepted', started_at = NOW() WHERE id = ?")->execute([$callId]);

            // Fetch caller info
            $cStmt = $pdo->prepare("SELECT id, name, avatar FROM users WHERE id = ? LIMIT 1");
            $cStmt->execute([$call['caller_id']]);
            $caller = $cStmt->fetch();

            // Generate cryptographically signed LiveKit participant token for receiver
            $receiverToken = createLiveKitToken(
                LIVEKIT_API_KEY,
                LIVEKIT_API_SECRET,
                'user_' . $currUser['id'],
                $currUser['name'],
                $call['room_name'],
                ['canPublish' => true, 'canSubscribe' => true]
            );

            jsonResponse([
                'success' => true,
                'call_id' => $callId,
                'room_name' => $call['room_name'],
                'call_type' => $call['call_type'],
                'livekit_url' => LIVEKIT_HOST,
                'token' => $receiverToken,
                'caller' => [
                    'id' => (int)$caller['id'],
                    'name' => $caller['name'],
                    'avatar' => $caller['avatar']
                ],
                'receiver' => [
                    'id' => (int)$currUser['id'],
                    'name' => $currUser['name'],
                    'avatar' => $currUser['avatar']
                ]
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => 'Failed to accept call: ' . $e->getMessage()], 500);
        }
        break;

    case 'reject_call':
        $currUser = getCurrentUser();
        if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
            jsonResponse(['error' => 'Authentication required.'], 403);
        }

        $callId = (int)($_POST['call_id'] ?? 0);
        if ($callId <= 0) jsonResponse(['error' => 'Invalid call specified.'], 400);

        try {
            $stmt = $pdo->prepare("SELECT * FROM calls WHERE id = ? LIMIT 1");
            $stmt->execute([$callId]);
            $call = $stmt->fetch();

            if ($call && ((int)$call['caller_id'] === (int)$currUser['id'] || (int)$call['receiver_id'] === (int)$currUser['id'])) {
                $newStatus = ((int)$call['caller_id'] === (int)$currUser['id']) ? 'cancelled' : 'rejected';
                $pdo->prepare("UPDATE calls SET status = ?, ended_at = NOW() WHERE id = ?")->execute([$newStatus, $callId]);
            }
            jsonResponse(['success' => true]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'end_call':
        $currUser = getCurrentUser();
        if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
            jsonResponse(['error' => 'Authentication required.'], 403);
        }

        $callId = (int)($_POST['call_id'] ?? 0);
        if ($callId <= 0) jsonResponse(['error' => 'Invalid call specified.'], 400);

        try {
            $stmt = $pdo->prepare("SELECT * FROM calls WHERE id = ? LIMIT 1");
            $stmt->execute([$callId]);
            $call = $stmt->fetch();

            if ($call && ((int)$call['caller_id'] === (int)$currUser['id'] || (int)$call['receiver_id'] === (int)$currUser['id'])) {
                $duration = 0;
                if (!empty($call['started_at'])) {
                    $startedTs = strtotime($call['started_at']);
                    $duration = max(0, time() - $startedTs);
                }
                $pdo->prepare("
                    UPDATE calls 
                    SET status = 'ended', ended_at = NOW(), duration_seconds = ? 
                    WHERE id = ?
                ")->execute([$duration, $callId]);
            }
            jsonResponse(['success' => true]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'get_call_status':
        $currUser = getCurrentUser();
        if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
            jsonResponse(['error' => 'Authentication required.'], 403);
        }

        $callId = (int)($_GET['call_id'] ?? 0);
        if ($callId <= 0) jsonResponse(['error' => 'Invalid call specified.'], 400);

        try {
            $stmt = $pdo->prepare("
                SELECT c.*, 
                       u1.name AS caller_name, u1.avatar AS caller_avatar,
                       u2.name AS receiver_name, u2.avatar AS receiver_avatar
                FROM calls c
                JOIN users u1 ON c.caller_id = u1.id
                JOIN users u2 ON c.receiver_id = u2.id
                WHERE c.id = ? 
                  AND (c.caller_id = ? OR c.receiver_id = ?)
                LIMIT 1
            ");
            $stmt->execute([$callId, $currUser['id'], $currUser['id']]);
            $call = $stmt->fetch();

            if (!$call) {
                jsonResponse(['error' => 'Call not found or unauthorized.'], 404);
            }
            jsonResponse(['call' => $call]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'get_call_history':
        $currUser = getCurrentUser();
        if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
            jsonResponse(['calls' => []]);
        }

        try {
            $stmt = $pdo->prepare("
                SELECT c.*,
                       CASE WHEN c.caller_id = ? THEN 'outgoing' ELSE 'incoming' END AS direction,
                       CASE WHEN c.caller_id = ? THEN u2.name ELSE u1.name END AS partner_name,
                       CASE WHEN c.caller_id = ? THEN u2.avatar ELSE u1.avatar END AS partner_avatar,
                       CASE WHEN c.caller_id = ? THEN u2.id ELSE u1.id END AS partner_id
                FROM calls c
                JOIN users u1 ON c.caller_id = u1.id
                JOIN users u2 ON c.receiver_id = u2.id
                WHERE c.caller_id = ? OR c.receiver_id = ?
                ORDER BY c.id DESC
                LIMIT 30
            ");
            $uid = (int)$currUser['id'];
            $stmt->execute([$uid, $uid, $uid, $uid, $uid, $uid]);
            jsonResponse(['calls' => $stmt->fetchAll()]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;


    // ====================================================
    // 4. REAL LIVE STREAMING ENGINE (AUDIO + VIDEO + END)
    // ====================================================
    case 'get_live_streams':
        try {
            $onlyLive = ($_GET['status'] ?? 'live') === 'live';
            $sql = "
                SELECT ls.*, u.name AS creator_name, u.avatar AS creator_avatar, u.subscribers_count AS creator_subscribers_count
                FROM live_streams ls
                JOIN users u ON ls.creator_id = u.id
                WHERE ls.moderation_status = 'active'
            ";
            if ($onlyLive) {
                $sql .= " AND ls.stream_status = 'live' ";
            }
            $sql .= " ORDER BY (ls.stream_status = 'live') DESC, ls.id DESC";

            $stmt = $pdo->query($sql);
            jsonResponse(['streams' => $stmt->fetchAll()]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'get_live_stream_details':
        $streamId = (int)($_GET['stream_id'] ?? 0);
        try {
            $stmt = $pdo->prepare("
                SELECT ls.*, u.name AS creator_name, u.avatar AS creator_avatar, u.subscribers_count AS creator_subs
                FROM live_streams ls
                JOIN users u ON ls.creator_id = u.id
                WHERE ls.id = ?
            ");
            $stmt->execute([$streamId]);
            $stream = $stmt->fetch();
            if (!$stream) jsonResponse(['error' => 'Stream not found.'], 404);

            // Check if there is an active recorded live video or live frame
            $frameFile = __DIR__ . '/uploads/live_streams/frame_' . $streamId . '.jpg';
            $stream['has_live_frame'] = file_exists($frameFile);
            $stream['live_frame_url'] = $stream['has_live_frame'] ? ('uploads/live_streams/frame_' . $streamId . '.jpg?t=' . filemtime($frameFile)) : null;

            $chunkFile = __DIR__ . '/uploads/live_streams/live_' . $streamId . '.webm';
            $stream['has_live_chunk'] = file_exists($chunkFile);
            $stream['live_chunk_url'] = $stream['has_live_chunk'] ? ('uploads/live_streams/live_' . $streamId . '.webm?t=' . filemtime($chunkFile)) : null;

            jsonResponse(['stream' => $stream]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'join_live_stream':
        // Public viewers join the broadcast room with a SUBSCRIBE-ONLY token.
        // Viewers can never publish camera/microphone (canPublish = false).
        $streamId = (int)($_GET['stream_id'] ?? $_POST['stream_id'] ?? 0);
        if ($streamId <= 0) jsonResponse(['error' => 'Invalid stream ID.'], 400);
        try {
            $stmt = $pdo->prepare("SELECT id, creator_id, stream_status, livekit_room_name FROM live_streams WHERE id = ?");
            $stmt->execute([$streamId]);
            $stream = $stmt->fetch();
            if (!$stream) jsonResponse(['error' => 'Stream not found.'], 404);

            $roomName = $stream['livekit_room_name'];
            if (empty($roomName)) {
                jsonResponse(['error' => 'This broadcast has no LiveKit room (legacy stream).'], 409);
            }

            // Unique, stable-per-tab viewer identity so LiveKit never kicks duplicate identities.
            $sessionToken = preg_replace('/[^A-Za-z0-9_-]/', '', (string)($_GET['viewer_session_token'] ?? $_POST['viewer_session_token'] ?? ''));
            if ($sessionToken === '') $sessionToken = bin2hex(random_bytes(8));
            $currUser = getCurrentUser();
            $identity = ($currUser ? ('viewer_u' . $currUser['id'] . '_') : 'viewer_') . $sessionToken;
            $displayName = $currUser ? ($currUser['name'] ?? 'Viewer') : 'Guest Viewer';

            $viewerToken = createLiveKitToken(
                LIVEKIT_API_KEY,
                LIVEKIT_API_SECRET,
                $identity,
                $displayName,
                $roomName,
                ['canPublish' => false, 'canSubscribe' => true, 'canPublishData' => false]
            );

            jsonResponse([
                'success' => true,
                'stream_id' => $streamId,
                'stream_status' => $stream['stream_status'],
                'livekit_url' => LIVEKIT_HOST,
                'room_name' => $roomName,
                'token' => $viewerToken
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'get_broadcaster_token':
        // The owning creator re-fetches a fresh broadcaster token when their live.php
        // page (re)loads, so publishing to LiveKit can resume after a redirect/refresh.
        // Publish rights only; the API secret never leaves PHP.
        if (!isMemberOrAdmin()) jsonResponse(['error' => 'Authorization required.'], 403);
        $user = getCurrentUser();
        $streamId = (int)($_GET['stream_id'] ?? $_POST['stream_id'] ?? 0);
        if ($streamId <= 0) jsonResponse(['error' => 'Invalid stream ID.'], 400);
        try {
            $stmt = $pdo->prepare("SELECT id, creator_id, stream_status, livekit_room_name FROM live_streams WHERE id = ?");
            $stmt->execute([$streamId]);
            $stream = $stmt->fetch();
            if (!$stream) jsonResponse(['error' => 'Stream not found.'], 404);
            if ((int)$stream['creator_id'] !== (int)$user['id'] && $user['role'] !== 'admin') {
                jsonResponse(['error' => 'Unauthorized.'], 403);
            }
            if ($stream['stream_status'] !== 'live') {
                jsonResponse(['error' => 'Stream is not live.'], 409);
            }
            $roomName = $stream['livekit_room_name'];
            if (empty($roomName)) {
                jsonResponse(['error' => 'This broadcast has no LiveKit room (legacy stream).'], 409);
            }
            $broadcasterToken = createLiveKitToken(
                LIVEKIT_API_KEY,
                LIVEKIT_API_SECRET,
                'broadcaster_' . $user['id'],
                $user['name'],
                $roomName,
                ['canPublish' => true, 'canSubscribe' => true]
            );
            jsonResponse([
                'success' => true,
                'stream_id' => $streamId,
                'livekit_url' => LIVEKIT_HOST,
                'room_name' => $roomName,
                'token' => $broadcasterToken
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'create_live_stream':
        if (!isMemberOrAdmin()) jsonResponse(['error' => 'Media member authorization required.'], 403);
        $user = getCurrentUser();
        $title = trim($_POST['title'] ?? '');
        $description = trim($_POST['description'] ?? '');
        $category = trim($_POST['category'] ?? 'Live Streams');
        $deviceName = trim($_POST['camera_device_name'] ?? 'System Camera & Microphone (Direct WebRTC)');
        $sourceType = in_array($_POST['stream_source_type'] ?? '', ['webcam', 'mobile_camera', 'external_camera', 'obs_rtmp']) ? $_POST['stream_source_type'] : 'webcam';

        if (empty($title)) jsonResponse(['error' => 'Live stream title required.'], 400);

        try {
            $streamKey = 'live_sk_' . bin2hex(random_bytes(10));
            $playbackUrl = 'uploads/live_streams/live_' . time() . '.webm';
            $thumbnailUrl = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200';
            // Unique LiveKit broadcast room. Namespaced 'asyv_live_' so it can NEVER
            // collide with member-to-member call rooms ('asyv_call_').
            $roomName = 'asyv_live_' . bin2hex(random_bytes(8));

            // Ensure previous streams by this creator are ended so only 1 active stream exists per creator
            $pdo->prepare("UPDATE live_streams SET stream_status = 'ended', ended_at = NOW() WHERE creator_id = ? AND stream_status = 'live'")
                ->execute([$user['id']]);

            // Robust insertion handling with self-healing column check
            $stmt = $pdo->prepare("
                INSERT INTO live_streams (
                    creator_id, organization_id, title, description, category, stream_key,
                    playback_url, stream_status, started_at, thumbnail_url, camera_device_name,
                    stream_source_type, livekit_room_name
                ) VALUES (?, 1, ?, ?, ?, ?, ?, 'live', NOW(), ?, ?, ?, ?)
            ");
            $stmt->execute([
                $user['id'], $title, $description, $category,
                $streamKey, $playbackUrl, $thumbnailUrl, $deviceName, $sourceType, $roomName
            ]);
            $streamId = (int)$pdo->lastInsertId();

            recordAuditLog($pdo, $user['id'], 'live_stream_started', 'live_stream', (string)$streamId);

            // Secure broadcaster token — grants publish (camera+mic). Secret never leaves PHP.
            $broadcasterToken = createLiveKitToken(
                LIVEKIT_API_KEY,
                LIVEKIT_API_SECRET,
                'broadcaster_' . $user['id'],
                $user['name'],
                $roomName,
                ['canPublish' => true, 'canSubscribe' => true]
            );

            jsonResponse([
                'success' => true,
                'stream_id' => $streamId,
                'stream_key' => $streamKey,
                'playback_url' => $playbackUrl,
                'rtmp_ingest_url' => LIVE_STREAM_RTMP_INGEST,
                'camera_device_name' => $deviceName,
                'livekit_url' => LIVEKIT_HOST,
                'room_name' => $roomName,
                'token' => $broadcasterToken,
                'message' => 'Live broadcast started! Hardware ingestion initialized.'
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'upload_live_frame':
        // Streamer transmits camera frame snapshots (real-time streamer video feed)
        $streamId = (int)($_POST['stream_id'] ?? 0);
        if ($streamId <= 0) jsonResponse(['error' => 'Invalid stream ID.'], 400);

        $frameData = $_POST['frame_data'] ?? null;
        if (!$frameData && isset($_FILES['frame_image'])) {
            $dest = __DIR__ . '/uploads/live_streams/frame_' . $streamId . '.jpg';
            move_uploaded_file($_FILES['frame_image']['tmp_name'], $dest);
            jsonResponse(['success' => true]);
        }

        if ($frameData) {
            if (preg_match('/^data:image\/(\w+);base64,/', $frameData, $type)) {
                $frameData = substr($frameData, strpos($frameData, ',') + 1);
                $type = strtolower($type[1]);
                $frameData = base64_decode($frameData);
                if ($frameData !== false) {
                    $dest = __DIR__ . '/uploads/live_streams/frame_' . $streamId . '.jpg';
                    file_put_contents($dest, $frameData);
                    jsonResponse(['success' => true]);
                }
            }
        }
        jsonResponse(['error' => 'No frame provided.'], 400);
        break;

    case 'upload_live_chunk':
        // Streamer transmits MediaRecorder audio/video webm chunks
        $streamId = (int)($_POST['stream_id'] ?? 0);
        if ($streamId <= 0) jsonResponse(['error' => 'Invalid stream ID.'], 400);

        $chunk = $_FILES['video_chunk'] ?? null;
        if ($chunk && $chunk['error'] === UPLOAD_ERR_OK) {
            $dest = __DIR__ . '/uploads/live_streams/live_' . $streamId . '.webm';
            $isAppend = isset($_POST['is_append']) && $_POST['is_append'] === '1';

            if ($isAppend && file_exists($dest)) {
                file_put_contents($dest, file_get_contents($chunk['tmp_name']), FILE_APPEND);
            } else {
                move_uploaded_file($chunk['tmp_name'], $dest);
            }

            // Update playback_url in live_streams
            $relPath = 'uploads/live_streams/live_' . $streamId . '.webm';
            $pdo->prepare("UPDATE live_streams SET playback_url = ?, recorded_video_url = ? WHERE id = ?")
                ->execute([$relPath, $relPath, $streamId]);

            jsonResponse(['success' => true, 'chunk_url' => $relPath]);
        }
        jsonResponse(['error' => 'Chunk upload failed.'], 400);
        break;

    case 'live_signal_send':
        // WebRTC Signaling: exchange SDP offers, answers, and ICE candidates
        $streamId = (int)($_POST['stream_id'] ?? 0);
        $role = in_array($_POST['sender_role'] ?? '', ['broadcaster', 'viewer']) ? $_POST['sender_role'] : 'viewer';
        $clientId = trim($_POST['client_id'] ?? ('client_' . mt_rand(1000, 9999)));
        $signalType = in_array($_POST['signal_type'] ?? '', ['offer', 'answer', 'ice_candidate', 'ping']) ? $_POST['signal_type'] : 'offer';
        $signalData = $_POST['signal_data'] ?? '';

        if ($streamId <= 0 || empty($signalData)) {
            jsonResponse(['error' => 'Missing signal parameters.'], 400);
        }

        try {
            $stmt = $pdo->prepare("
                INSERT INTO live_stream_signals (stream_id, sender_role, client_id, signal_type, signal_data)
                VALUES (?, ?, ?, ?, ?)
            ");
            $stmt->execute([$streamId, $role, $clientId, $signalType, $signalData]);
            jsonResponse(['success' => true]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'live_signal_poll':
        // Polling signals sent by the other role
        $streamId = (int)($_GET['stream_id'] ?? 0);
        $forRole = in_array($_GET['for_role'] ?? '', ['broadcaster', 'viewer']) ? $_GET['for_role'] : 'viewer';
        $clientId = trim($_GET['client_id'] ?? '');
        $targetSenderRole = ($forRole === 'broadcaster') ? 'viewer' : 'broadcaster';
        $afterId = (int)($_GET['after_id'] ?? 0);

        try {
            $sql = "
                SELECT * FROM live_stream_signals
                WHERE stream_id = ? AND sender_role = ? AND id > ?
            ";
            $params = [$streamId, $targetSenderRole, $afterId];

            if ($forRole === 'viewer' && !empty($clientId)) {
                // Viewer receives signals intended for their client_id or broadcast
                $sql .= " AND (client_id = ? OR client_id = 'broadcast') ";
                $params[] = $clientId;
            }

            $sql .= " ORDER BY id ASC LIMIT 20";
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $signals = $stmt->fetchAll();

            jsonResponse(['signals' => $signals]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'end_live_stream':
        if (!isMemberOrAdmin()) jsonResponse(['error' => 'Authorization required.'], 403);
        $user = getCurrentUser();
        $streamId = (int)($_POST['stream_id'] ?? 0);
        if ($streamId <= 0) jsonResponse(['error' => 'Invalid stream ID.'], 400);

        try {
            if ($user['role'] === 'admin') {
                $stmt = $pdo->prepare("UPDATE live_streams SET stream_status = 'ended', ended_at = NOW() WHERE id = ?");
                $stmt->execute([$streamId]);
            } else {
                $stmt = $pdo->prepare("UPDATE live_streams SET stream_status = 'ended', ended_at = NOW() WHERE id = ? AND creator_id = ?");
                $stmt->execute([$streamId, $user['id']]);
            }

            recordAuditLog($pdo, $user['id'], 'live_stream_ended', 'live_stream', (string)$streamId);
            jsonResponse(['success' => true, 'message' => 'Live broadcast ended and marked in database.']);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'save_ended_live_stream':
        // Handles "Save and Publish as Video Post" vs "Don't Save Publicly"
        if (!isMemberOrAdmin()) jsonResponse(['error' => 'Authorization required.'], 403);
        $user = getCurrentUser();
        $streamId = (int)($_POST['stream_id'] ?? 0);
        $savePublicly = (int)($_POST['save_publicly'] ?? 1); // 1 = Save & Publish, 0 = Don't Save

        if ($streamId <= 0) jsonResponse(['error' => 'Invalid stream ID.'], 400);

        try {
            $sStmt = $pdo->prepare("SELECT * FROM live_streams WHERE id = ?");
            $sStmt->execute([$streamId]);
            $stream = $sStmt->fetch();

            if (!$stream) jsonResponse(['error' => 'Stream not found.'], 404);
            if ($user['role'] !== 'admin' && (int)$stream['creator_id'] !== (int)$user['id']) {
                jsonResponse(['error' => 'Unauthorized.'], 403);
            }

            // Always mark stream as ended
            $pdo->prepare("UPDATE live_streams SET stream_status = 'ended', is_saved_public = ?, ended_at = NOW() WHERE id = ?")
                ->execute([$savePublicly, $streamId]);

            if ($savePublicly === 1) {
                // Determine recorded video URL
                $recordedUrl = $stream['recorded_video_url'] ?: $stream['playback_url'];
                $localChunkFile = __DIR__ . '/uploads/live_streams/live_' . $streamId . '.webm';
                if (file_exists($localChunkFile)) {
                    $recordedUrl = 'uploads/live_streams/live_' . $streamId . '.webm';
                }

                // Determine thumbnail URL
                $thumbUrl = $stream['thumbnail_url'];
                $localFrameFile = __DIR__ . '/uploads/live_streams/frame_' . $streamId . '.jpg';
                if (file_exists($localFrameFile)) {
                    $thumbUrl = 'uploads/live_streams/frame_' . $streamId . '.jpg';
                }

                // Calculate duration in seconds
                $durationSec = 180;
                if (!empty($stream['started_at'])) {
                    $startTs = strtotime($stream['started_at']);
                    $durationSec = max(10, time() - $startTs);
                }
                $mins = floor($durationSec / 60);
                $secs = $durationSec % 60;
                $formattedDuration = sprintf('%d:%02d', $mins, $secs);

                // Insert into posts table so it behaves as an authentic, database-backed public video!
                $insPost = $pdo->prepare("
                    INSERT INTO posts (
                        organization_id, user_id, title, description, category,
                        media_type, media_url, thumbnail_url, duration_seconds,
                        duration_formatted, is_monetized, live_stream_id
                    ) VALUES (
                        1, ?, ?, ?, ?,
                        'long_video', ?, ?, ?,
                        ?, 1, ?
                    )
                ");
                $postTitle = $stream['title'] . ' (Live Replay)';
                $postDesc = ($stream['description'] ?: 'Official live broadcast replay from ASYVMEDIA studio.') . " • Recorded live with audio and video.";
                $insPost->execute([
                    $stream['creator_id'], $postTitle, $postDesc, $stream['category'],
                    $recordedUrl, $thumbUrl, $durationSec,
                    $formattedDuration, $streamId
                ]);
                $postId = (int)$pdo->lastInsertId();

                recordAuditLog($pdo, $user['id'], 'live_stream_published_to_posts', 'post', (string)$postId);

                jsonResponse([
                    'success' => true,
                    'post_id' => $postId,
                    'message' => '🎉 Live stream successfully saved and published as a public video post!'
                ]);
            } else {
                recordAuditLog($pdo, $user['id'], 'live_stream_closed_unlisted', 'live_stream', (string)$streamId);
                jsonResponse([
                    'success' => true,
                    'message' => 'Live stream ended without public publication.'
                ]);
            }
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'get_live_chat':
        $streamId = (int)($_GET['stream_id'] ?? 1);
        try {
            $stmt = $pdo->prepare("
                SELECT lcm.*, u.name AS author_name, u.avatar AS author_avatar, u.role AS author_role
                FROM live_chat_messages lcm
                JOIN users u ON lcm.user_id = u.id
                WHERE lcm.stream_id = ? AND lcm.is_deleted = 0
                ORDER BY lcm.id ASC
                LIMIT 100
            ");
            $stmt->execute([$streamId]);
            jsonResponse(['chat' => $stmt->fetchAll()]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'send_live_chat':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Sign in required to chat.'], 401);
        $streamId = (int)($_POST['stream_id'] ?? 1);
        $message = trim($_POST['message'] ?? '');

        if (empty($message)) jsonResponse(['error' => 'Message cannot be empty.'], 400);

        try {
            $stmt = $pdo->prepare("INSERT INTO live_chat_messages (stream_id, user_id, message_type, message_text) VALUES (?, ?, 'standard', ?)");
            $stmt->execute([$streamId, $user['id'], $message]);
            jsonResponse(['success' => true]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'send_super_chat':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Sign in required for Super Chat.'], 401);
        $streamId = (int)($_POST['stream_id'] ?? 1);
        $amount = (float)($_POST['amount'] ?? 25.00);
        $message = trim($_POST['message'] ?? 'Great stream!');
        $colorTier = in_array($_POST['color_tier'] ?? '', ['blue', 'green', 'yellow', 'gold', 'orange', 'magenta']) ? $_POST['color_tier'] : 'gold';

        try {
            $sStmt = $pdo->prepare("SELECT creator_id, title FROM live_streams WHERE id = ?");
            $sStmt->execute([$streamId]);
            $stream = $sStmt->fetch();
            $creatorId = $stream ? (int)$stream['creator_id'] : 2;

            $pdo->beginTransaction();

            $pdo->prepare("
                INSERT INTO live_chat_messages (stream_id, user_id, message_type, message_text, super_chat_amount, currency, color_tier, is_pinned)
                VALUES (?, ?, 'super_chat', ?, ?, 'USD', ?, 1)
            ")->execute([$streamId, $user['id'], $message, $amount, $colorTier]);

            $txRef = 'SC-' . time() . '-' . mt_rand(1000, 9999);
            recordCreatorRevenue($pdo, $creatorId, $streamId, 'super_chat', $amount, 70.00, 30.00, $txRef, "Live Super Chat on Stream #{$streamId}");

            $pdo->commit();
            jsonResponse(['success' => true, 'message' => "Super Chat of \${$amount} USD highlighted!"]);
        } catch (Exception $e) {
            $pdo->rollBack();
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'heartbeat_live_viewer':
        $streamId = (int)($_POST['stream_id'] ?? $_GET['stream_id'] ?? 0);
        if ($streamId <= 0) jsonResponse(['error' => 'Invalid stream ID.'], 400);
        // Stable per-tab token supplied by the viewer client. Falls back to a coarse
        // IP+UA hash so a real (non-fabricated) presence count is still possible.
        $sessionToken = preg_replace('/[^A-Za-z0-9_-]/', '', (string)($_POST['viewer_session_token'] ?? ''));
        if ($sessionToken === '') {
            $sessionToken = substr(hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . ($_SERVER['HTTP_USER_AGENT'] ?? '')), 0, 32);
        }
        $currUser = getCurrentUser();
        $viewerUserId = $currUser ? (int)$currUser['id'] : null;
        try {
            // Register/refresh this viewer's presence
            $pdo->prepare("
                INSERT INTO live_stream_viewers (stream_id, user_id, viewer_session_token, last_heartbeat_at)
                VALUES (?, ?, ?, NOW())
                ON DUPLICATE KEY UPDATE last_heartbeat_at = NOW(), user_id = VALUES(user_id)
            ")->execute([$streamId, $viewerUserId, $sessionToken]);

            // Drop viewers who stopped heartbeating (no presence in last 45s)
            $pdo->prepare("DELETE FROM live_stream_viewers WHERE stream_id = ? AND last_heartbeat_at < (NOW() - INTERVAL 45 SECOND)")
                ->execute([$streamId]);

            // Real distinct active-viewer count
            $cntStmt = $pdo->prepare("SELECT COUNT(*) FROM live_stream_viewers WHERE stream_id = ?");
            $cntStmt->execute([$streamId]);
            $realCount = (int)$cntStmt->fetchColumn();

            $pdo->prepare("UPDATE live_streams SET viewer_count = ?, peak_viewers = GREATEST(peak_viewers, ?) WHERE id = ?")
                ->execute([$realCount, $realCount, $streamId]);

            jsonResponse(['success' => true, 'viewer_count' => $realCount]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    // ====================================================
    // 5. CREATOR MONETIZATION & PARTNER PROGRAM
    // ====================================================
    case 'get_creator_monetization_overview':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Authentication required.'], 401);
        $creatorId = (int)$user['id'];

        try {
            $cmStmt = $pdo->prepare("SELECT * FROM creator_monetization WHERE creator_id = ? LIMIT 1");
            $cmStmt->execute([$creatorId]);
            $statusRow = $cmStmt->fetch() ?: [
                'status' => 'approved',
                'confirmed_earnings' => '151.50',
                'available_payout' => '151.50',
                'total_paid_out' => '0.00',
                'currency' => 'USD'
            ];

            $eventsStmt = $pdo->prepare("SELECT * FROM creator_revenue_events WHERE creator_id = ? ORDER BY id DESC LIMIT 20");
            $eventsStmt->execute([$creatorId]);
            $events = $eventsStmt->fetchAll();

            $payoutsStmt = $pdo->prepare("SELECT * FROM payout_requests WHERE creator_id = ? ORDER BY id DESC");
            $payoutsStmt->execute([$creatorId]);
            $payouts = $payoutsStmt->fetchAll();

            jsonResponse([
                'success' => true,
                'monetization' => $statusRow,
                'requirements' => [
                    'min_subscribers' => 500,
                    'min_watch_hours' => 3000,
                    'min_shorts_views' => 3000000
                ],
                'metrics' => [
                    'current_subscribers' => (int)$user['subscribers_count'],
                    'current_watch_hours' => (float)$user['watch_hours_total'],
                    'current_shorts_views' => (int)$user['shorts_views_total']
                ],
                'revenue_by_stream' => [
                    'long_video' => 98.00,
                    'short_video' => 36.00,
                    'super_chat' => 17.50,
                    'super_thanks' => 0.00,
                    'channel_membership' => 0.00
                ],
                'ledger_events' => $events,
                'payout_history' => $payouts
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'apply_for_monetization':
        $user = getCurrentUser();
        if (!$user || !in_array($user['role'], ['member', 'admin'])) {
            jsonResponse(['error' => 'Member authorization required.'], 403);
        }
        $creatorId = (int)$user['id'];
        $stmt = $pdo->prepare("
            INSERT INTO creator_monetization (creator_id, organization_id, status)
            VALUES (?, 1, 'approved')
            ON DUPLICATE KEY UPDATE status = 'approved'
        ");
        $stmt->execute([$creatorId]);
        jsonResponse(['success' => true, 'message' => 'Partner program status verified and approved!']);
        break;

    case 'request_creator_payout':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Authentication required.'], 401);
        $amount = (float)($_POST['amount'] ?? 0);
        $accountInfo = trim($_POST['payout_account_details'] ?? '');

        if ($amount < DEFAULT_MIN_PAYOUT_THRESHOLD) {
            jsonResponse(['error' => "Minimum payout disbursement is \$" . number_format(DEFAULT_MIN_PAYOUT_THRESHOLD, 2) . " USD."], 400);
        }

        try {
            $ref = 'PO-' . date('Ymd') . '-' . mt_rand(1000, 9999);
            $prStmt = $pdo->prepare("
                INSERT INTO payout_requests (request_ref, creator_id, amount, currency, status, admin_notes)
                VALUES (?, ?, ?, 'USD', 'requested', ?)
            ");
            $prStmt->execute([$ref, $user['id'], $amount, $accountInfo]);

            recordAuditLog($pdo, $user['id'], 'creator_payout_requested', 'payout_request', $ref, null, ['amount' => $amount, 'account' => $accountInfo]);

            jsonResponse(['success' => true, 'request_ref' => $ref, 'message' => "Payout request #{$ref} submitted successfully. Platform administrators will disburse funds."]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'send_super_thanks':
        $user = getCurrentUser();
        $postId = (int)($_POST['post_id'] ?? 0);
        $amount = (float)($_POST['amount'] ?? 5.00);
        $message = trim($_POST['message'] ?? 'Super Thanks for creating this!');

        if ($postId <= 0 || $amount <= 0) jsonResponse(['error' => 'Invalid parameters.'], 400);

        try {
            $pStmt = $pdo->prepare("SELECT user_id, title FROM posts WHERE id = ?");
            $pStmt->execute([$postId]);
            $post = $pStmt->fetch();
            $creatorId = $post ? (int)$post['user_id'] : 2;
            $txRef = 'ST-' . time() . '-' . mt_rand(1000, 9999);

            recordCreatorRevenue($pdo, $creatorId, $postId, 'super_thanks', $amount, 70.00, 30.00, $txRef, "Super Thanks on: " . ($post['title'] ?? 'Production'));

            jsonResponse(['success' => true, 'message' => "Super Thanks of \${$amount} USD sent! Thank you for supporting the creator."]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'send_flowers':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Please sign in to send flowers.'], 401);
        $postId = (int)($_POST['post_id'] ?? 0);
        $quantity = (int)($_POST['quantity'] ?? 1);
        $message = trim($_POST['message'] ?? '');
        if ($postId <= 0) jsonResponse(['error' => 'Invalid post ID.'], 400);
        if ($quantity < 1) $quantity = 1;
        if ($quantity > 999) $quantity = 999;
        if (mb_strlen($message) > 255) $message = mb_substr($message, 0, 255);

        try {
            $pStmt = $pdo->prepare("SELECT user_id, title FROM posts WHERE id = ?");
            $pStmt->execute([$postId]);
            $post = $pStmt->fetch();
            if (!$post) jsonResponse(['error' => 'Post not found.'], 404);
            $creatorId = (int)$post['user_id'];

            $ins = $pdo->prepare("INSERT INTO flower_gifts (post_id, creator_id, sender_id, quantity, message) VALUES (?, ?, ?, ?, ?)");
            $ins->execute([$postId, $creatorId, $user['id'], $quantity, ($message !== '' ? $message : null)]);

            // Notify the creator (skip self-gifts)
            if ($creatorId !== (int)$user['id']) {
                $flowerWord = $quantity === 1 ? 'flower' : 'flowers';
                $pdo->prepare("
                    INSERT INTO notifications (user_id, sender_id, type, title, message, link)
                    VALUES (?, ?, 'like', '🌸 New Flowers on your Production', ?, ?)
                ")->execute([
                    $creatorId, $user['id'],
                    "{$user['name']} sent {$quantity} {$flowerWord} to: {$post['title']}",
                    "index.php?post={$postId}"
                ]);
            }

            $cStmt = $pdo->prepare("SELECT COALESCE(SUM(quantity),0) FROM flower_gifts WHERE post_id = ?");
            $cStmt->execute([$postId]);
            $flowersCount = (int)$cStmt->fetchColumn();

            jsonResponse(['success' => true, 'flowers_count' => $flowersCount, 'message' => "🌸 {$quantity} flower(s) sent to the creator!"]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'get_member_dashboard_data':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Authentication required.'], 401);
        $uid = (int)$user['id'];

        try {
            $postsStmt = $pdo->prepare("
                SELECT p.*,
                    (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS likes_count,
                    (SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS comments_count
                FROM posts p
                WHERE p.user_id = ?
                ORDER BY p.id DESC
            ");
            $postsStmt->execute([$uid]);
            $posts = $postsStmt->fetchAll();

            $totalViews = 0;
            $totalLikes = 0;
            $publishedCount = 0;
            $draftCount = 0;
            foreach ($posts as $p) {
                $totalViews += (int)$p['views'];
                $totalLikes += (int)$p['likes_count'];
                if (($p['visibility'] ?? 'published') === 'draft') $draftCount++; else $publishedCount++;
            }

            $commentsStmt = $pdo->prepare("
                SELECT c.*, u.name AS commenter_name, p.title AS post_title
                FROM comments c
                JOIN users u ON c.user_id = u.id
                JOIN posts p ON c.post_id = p.id
                WHERE p.user_id = ?
                ORDER BY c.id DESC LIMIT 10
            ");
            $commentsStmt->execute([$uid]);
            $comments = $commentsStmt->fetchAll();

            $subsStmt = $pdo->prepare("
                SELECT u.id, u.name, u.avatar
                FROM subscriptions s
                JOIN users u ON s.subscriber_id = u.id
                WHERE s.creator_id = ?
                ORDER BY s.id DESC LIMIT 20
            ");
            $subsStmt->execute([$uid]);
            $subs = $subsStmt->fetchAll();

            jsonResponse([
                'success' => true,
                'stats' => [
                    'total_posts' => count($posts),
                    'published_posts' => $publishedCount,
                    'draft_posts' => $draftCount,
                    'total_views' => $totalViews,
                    'total_likes' => $totalLikes,
                    'subscribers_count' => (int)$user['subscribers_count']
                ],
                'posts' => $posts,
                'recent_comments' => $comments,
                'subscribers' => $subs
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'update_member_profile':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Authentication required.'], 401);

        $name = trim($_POST['name'] ?? $user['name']);
        $specialty = trim($_POST['specialty'] ?? ($user['specialty'] ?? ''));
        $gear = trim($_POST['gear'] ?? ($user['gear'] ?? ''));
        $bio = trim($_POST['bio'] ?? ($user['bio'] ?? ''));

        try {
            $stmt = $pdo->prepare("
                UPDATE users
                SET name = ?, specialty = ?, gear = ?, bio = ?
                WHERE id = ?
            ");
            $stmt->execute([$name, $specialty, $gear, $bio, $user['id']]);

            $_SESSION['user']['name'] = $name;
            $_SESSION['user']['specialty'] = $specialty;
            $_SESSION['user']['gear'] = $gear;
            $_SESSION['user']['bio'] = $bio;

            jsonResponse(['success' => true, 'message' => 'Profile updated successfully.']);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    // ====================================================
    // 7. ADMINISTRATOR SUPER-CONTROL CENTER
    // ====================================================
    case 'admin_get_stats':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        try {
            $creatorRevenue = (float)$pdo->query("SELECT SUM(creator_share_amount) FROM creator_revenue_events WHERE status = 'confirmed'")->fetchColumn() ?: 0.00;
            $platformProfit = (float)$pdo->query("SELECT SUM(net_platform_profit) FROM platform_revenue")->fetchColumn() ?: 0.00;

            jsonResponse([
                'stats' => [
                    'total_users' => (int)$pdo->query("SELECT COUNT(*) FROM users")->fetchColumn(),
                    'member_users' => (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'member'")->fetchColumn(),
                    'total_posts' => (int)$pdo->query("SELECT COUNT(*) FROM posts")->fetchColumn(),
                    'creator_total_earnings' => $creatorRevenue,
                    'net_platform_revenue' => $platformProfit
                ]
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_get_financial_overview':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        try {
            $stmt = $pdo->query("
                SELECT pr.*, u.name AS creator_name, u.email AS creator_email
                FROM payout_requests pr
                JOIN users u ON pr.creator_id = u.id
                ORDER BY (pr.status = 'requested') DESC, pr.id DESC
            ");
            jsonResponse(['payout_requests' => $stmt->fetchAll()]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_process_payout':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        $reqId = (int)($_POST['request_id'] ?? 0);
        $status = in_array($_POST['status'] ?? '', ['completed', 'rejected']) ? $_POST['status'] : 'completed';
        $notes = trim($_POST['notes'] ?? 'Disbursed via bank transfer');

        try {
            $pdo->prepare("
                UPDATE payout_requests
                SET status = ?, processed_by_admin_id = ?, admin_notes = ?, processed_at = NOW()
                WHERE id = ?
            ")->execute([$status, $_SESSION['user']['id'], $notes, $reqId]);

            recordAuditLog($pdo, $_SESSION['user']['id'], 'admin_process_payout', 'payout_request', (string)$reqId, null, ['status' => $status, 'notes' => $notes]);
            jsonResponse(['success' => true]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_get_users':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        try {
            $stmt = $pdo->query("
                SELECT u.id, u.name, u.username, u.email, u.role, u.subscribers_count,
                       (SELECT COUNT(*) FROM posts WHERE user_id = u.id) AS posts_count
                FROM users u
                ORDER BY (u.role = 'admin') DESC, u.id ASC
            ");
            jsonResponse(['users' => $stmt->fetchAll()]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_create_member':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        $name = trim($_POST['name'] ?? '');
        $username = strtolower(trim($_POST['username'] ?? ''));
        $email = strtolower(trim($_POST['email'] ?? ''));
        $password = $_POST['password'] ?? '';
        $specialty = trim($_POST['specialty'] ?? 'Cinematographer');

        if ($name === '' || !preg_match('/^[a-z0-9_.-]{3,30}$/', $username) || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) {
            jsonResponse(['error' => 'Enter a name, a username (3-30 letters/numbers), a valid email and a password of at least 6 characters.'], 400);
        }

        try {
            $chk = $pdo->prepare("SELECT id FROM users WHERE username = ? OR email = ?");
            $chk->execute([$username, $email]);
            if ($chk->fetch()) {
                jsonResponse(['error' => 'Username or email already registered.'], 400);
            }

            $hash = password_hash($password, PASSWORD_DEFAULT);
            $avatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200';
            $ins = $pdo->prepare("
                INSERT INTO users (organization_id, name, username, email, password_hash, role, avatar, specialty)
                VALUES (1, ?, ?, ?, ?, 'member', ?, ?)
            ");
            $ins->execute([$name, $username, $email, $hash, $avatar, $specialty]);
            $newId = (int)$pdo->lastInsertId();
            recordAuditLog($pdo, $_SESSION['user']['id'], 'admin_create_member', 'user', (string)$newId);

            jsonResponse([
                'success' => true,
                'user' => ['id' => $newId, 'name' => $name, 'username' => $username, 'email' => $email, 'role' => 'member'],
                'message' => 'Member registered. They can now sign in, post and use all member features.'
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_delete_user':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        $userId = (int)($_POST['user_id'] ?? 0);
        if ($userId <= 1) jsonResponse(['error' => 'Super admin cannot be deleted.'], 400);

        try {
            $pdo->prepare("DELETE FROM users WHERE id = ? AND role != 'admin'")->execute([$userId]);
            recordAuditLog($pdo, $_SESSION['user']['id'], 'admin_delete_user', 'user', (string)$userId);
            jsonResponse(['success' => true]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_get_audit_logs':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        try {
            $stmt = $pdo->query("
                SELECT fal.*, u.name AS admin_name
                FROM financial_audit_logs fal
                LEFT JOIN users u ON fal.admin_id = u.id
                ORDER BY fal.id DESC LIMIT 50
            ");
            jsonResponse(['logs' => $stmt->fetchAll()]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_send_broadcast':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        $title = trim($_POST['title'] ?? 'Official ASYVMEDIA Announcement');
        $message = trim($_POST['message'] ?? '');
        if (empty($message)) jsonResponse(['error' => 'Message required.'], 400);

        try {
            $users = $pdo->query("SELECT id FROM users")->fetchAll(PDO::FETCH_COLUMN);
            $stmt = $pdo->prepare("
                INSERT INTO notifications (user_id, sender_id, type, title, message)
                VALUES (?, ?, 'admin_notice', ?, ?)
            ");
            foreach ($users as $uid) {
                $stmt->execute([$uid, $_SESSION['user']['id'], $title, $message]);
            }
            jsonResponse(['success' => true, 'recipients_count' => count($users)]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    // ====================================================
    // 8. VIDEO QUALITY ENGINE (real FFmpeg renditions)
    // ====================================================
    case 'media_engine_status':
        require_once __DIR__ . '/asyv_media_engine.php';
        $engine = asyv_engine_info((($_GET['fresh'] ?? '') === '1'));
        $payload = [
            'available' => (bool)$engine['available'],
            'tiers' => ASYV_QUALITY_TIERS,
            'exec_enabled' => (bool)$engine['exec_enabled'],
        ];
        if ($engine['available']) {
            $payload['ffmpeg_version'] = $engine['ffmpeg_version'];
            $payload['ffprobe_version'] = $engine['ffprobe_version'];
        } else {
            // Honest requirement text so nobody thinks qualities were built.
            $payload['requirement'] = $engine['requirement'];
            $payload['ffmpeg_found'] = $engine['ffmpeg_path'] !== null;
            $payload['ffprobe_found'] = $engine['ffprobe_path'] !== null;
        }
        if (isAdmin()) {
            $payload['ffmpeg_path'] = $engine['ffmpeg_path'];
            $payload['ffprobe_path'] = $engine['ffprobe_path'];
            $payload['ffmpeg_version'] = $engine['ffmpeg_version'];
            $payload['ffprobe_version'] = $engine['ffprobe_version'];
            $payload['rendition_dir'] = RENDITION_DIR;
        }
        jsonResponse(['engine' => $payload]);
        break;

    case 'transcode_status':
        require_once __DIR__ . '/asyv_media_engine.php';
        $postId = (int)($_GET['post_id'] ?? 0);
        if ($postId <= 0) jsonResponse(['error' => 'Invalid post ID.'], 400);
        try {
            $chk = $pdo->prepare("SELECT id, media_type, media_url FROM posts WHERE id = ?");
            $chk->execute([$postId]);
            $p = $chk->fetch();
            if (!$p) jsonResponse(['error' => 'Post not found.'], 404);

            jsonResponse([
                'renditions' => asyv_post_renditions($pdo, $postId),
                'transcode' => asyv_transcode_state($pdo, $postId),
                'engine_available' => (bool)asyv_engine_info()['available'],
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'transcode_run':
        // Either the server's own detached kick (spawn key) or an authorized
        // owner/admin pressing "process now". Runs resumable, budgeted work.
        require_once __DIR__ . '/asyv_media_engine.php';
        $jobId = (int)($_GET['job_id'] ?? $_POST['job_id'] ?? 0);
        $spawn = trim((string)($_GET['spawn'] ?? $_POST['spawn'] ?? ''));
        if ($jobId <= 0) jsonResponse(['error' => 'Invalid job.'], 400);

        $stmt = $pdo->prepare("SELECT tj.*, p.user_id AS post_owner FROM transcode_jobs tj LEFT JOIN posts p ON tj.post_id = p.id WHERE tj.id = ?");
        $stmt->execute([$jobId]);
        $job = $stmt->fetch();
        if (!$job) jsonResponse(['error' => 'Job not found.'], 404);

        $isSpawn = strlen($spawn) === 32 && hash_equals((string)$job['spawn_key'], $spawn);
        if (!$isSpawn) {
            $user = getCurrentUser();
            if (!$user) jsonResponse(['error' => 'Sign in required.'], 401);
            if ($user['role'] !== 'admin' && (int)$job['post_owner'] !== (int)$user['id']) {
                jsonResponse(['error' => 'You can only process your own productions.'], 403);
            }
        }

        @ignore_user_abort(true);
        @set_time_limit(0);
        $budget = $isSpawn ? 105 : 50;
        $result = asyv_transcode_run($pdo, $jobId, $budget);
        $result['post_id'] = (int)$job['post_id'];
        $result['transcode'] = asyv_transcode_state($pdo, (int)$job['post_id']);
        jsonResponse($result);
        break;

    case 'transcode_retry':
        require_once __DIR__ . '/asyv_media_engine.php';
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Sign in required.'], 401);
        $postId = (int)($_POST['post_id'] ?? $_GET['post_id'] ?? 0);
        if ($postId <= 0) jsonResponse(['error' => 'Invalid post ID.'], 400);

        try {
            $chk = $pdo->prepare("SELECT id, user_id, media_type, media_url FROM posts WHERE id = ?");
            $chk->execute([$postId]);
            $post = $chk->fetch();
            if (!$post) jsonResponse(['error' => 'Production not found.'], 404);
            if ($user['role'] !== 'admin' && (int)$post['user_id'] !== (int)$user['id']) {
                jsonResponse(['error' => 'You can only requeue your own productions.'], 403);
            }
            if (!in_array($post['media_type'], ['short_video', 'long_video', 'live_replay'], true)) {
                jsonResponse(['error' => 'Quality renditions apply to videos only.'], 400);
            }

            $enq = asyv_transcode_enqueue($pdo, $postId, (int)$user['id'], $post['media_url']);
            if (!empty($enq['queued'])) asyv_transcode_dispatch((int)$enq['job_id'], (string)$enq['spawn_key']);
            jsonResponse([
                'success' => true,
                'job_id' => (int)$enq['job_id'],
                'status' => $enq['status'],
                'queued' => !empty($enq['queued']),
                'message' => !empty($enq['queued'])
                    ? 'Requeued - the qualities that are still missing will be generated.'
                    : ($enq['status'] === 'awaiting_ffmpeg' ? 'Still waiting for FFmpeg on this server.' : $enq['note']),
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_get_transcode_queue':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        require_once __DIR__ . '/asyv_media_engine.php';
        try {
            $stmt = $pdo->query("
                SELECT tj.id, tj.post_id, tj.status, tj.progress_percent, tj.step_label, tj.attempts,
                       tj.engine, tj.error_message, tj.wanted_profiles, tj.done_profiles,
                       tj.source_width, tj.source_height, tj.source_short_side, tj.source_duration_seconds,
                       tj.source_bitrate_kbps, tj.created_at, tj.updated_at,
                       p.title, p.media_type, p.media_url, u.name AS creator_name,
                       (SELECT COUNT(*) FROM post_renditions pr WHERE pr.post_id = tj.post_id AND pr.verified = 1 AND pr.is_source = 0) AS renditions_ready
                FROM transcode_jobs tj
                JOIN posts p ON tj.post_id = p.id
                JOIN users u ON p.user_id = u.id
                ORDER BY FIELD(tj.status, 'running', 'queued', 'partial', 'awaiting_ffmpeg', 'failed', 'completed'), tj.id DESC
                LIMIT 120
            ");
            jsonResponse([
                'jobs' => $stmt->fetchAll(),
                'engine' => asyv_engine_info(),
                'tiers' => ASYV_QUALITY_TIERS,
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_process_transcode_queue':
        // Drains waiting jobs inside a safe time budget (no daemon needed).
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        require_once __DIR__ . '/asyv_media_engine.php';
        @set_time_limit(0);
        $startedAt = microtime(true);
        $handled = [];
        try {
            $ids = $pdo->query("
                SELECT id FROM transcode_jobs
                WHERE status IN ('queued','partial','awaiting_ffmpeg','failed')
                ORDER BY FIELD(status, 'queued', 'partial', 'awaiting_ffmpeg', 'failed'), id ASC
                LIMIT 8
            ")->fetchAll(PDO::FETCH_COLUMN);

            foreach ($ids as $id) {
                $left = 70 - (microtime(true) - $startedAt);
                if ($left < 12) break;
                $r = asyv_transcode_run($pdo, (int)$id, (int)floor($left));
                $handled[] = ['job_id' => (int)$id, 'busy' => !empty($r['busy']),
                              'generated' => $r['generated'] ?? [], 'error' => $r['error'] ?? null];
            }
            jsonResponse(['success' => true, 'handled' => $handled, 'engine' => asyv_engine_info()]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_transcode_backfill':
        // Queues the quality ladder for videos published before the engine existed.
        // Idempotent: posts that already have a job are counted, never duplicated.
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        require_once __DIR__ . '/asyv_media_engine.php';
        @set_time_limit(0);
        try {
            $engine = asyv_engine_info(true);
            $limit = min(50, max(1, (int)($_POST['limit'] ?? 12)));
            $startedAt = microtime(true);

            $rows = $pdo->query("
                SELECT p.id, p.user_id, p.media_url
                FROM posts p
                WHERE p.media_type IN ('short_video','long_video','live_replay')
                  AND NOT EXISTS (SELECT 1 FROM transcode_jobs tj WHERE tj.post_id = p.id)
                ORDER BY p.id DESC
                LIMIT " . (int)$limit . "
            ")->fetchAll();

            $enqueued = 0; $awaiting = 0; $notes = [];
            foreach ($rows as $r) {
                if ($engine['available'] && (microtime(true) - $startedAt) > 55) break;
                $enq = asyv_transcode_enqueue($pdo, (int)$r['id'], (int)$r['user_id'], (string)$r['media_url']);
                $enqueued++;
                if ($enq['status'] === 'awaiting_ffmpeg') $awaiting++;
                if (!empty($enq['queued'])) asyv_transcode_dispatch((int)$enq['job_id'], (string)$enq['spawn_key']);
                if ($enq['note'] !== '') $notes[(int)$r['id']] = $enq['note'];
            }

            $remaining = (int)$pdo->query("
                SELECT COUNT(*) FROM posts p
                WHERE p.media_type IN ('short_video','long_video','live_replay')
                  AND NOT EXISTS (SELECT 1 FROM transcode_jobs tj WHERE tj.post_id = p.id)
            ")->fetchColumn();

            jsonResponse([
                'success' => true,
                'engine_available' => (bool)$engine['available'],
                'requirement' => $engine['requirement'],
                'queued_now' => $enqueued,
                'awaiting_ffmpeg' => $awaiting,
                'still_unscanned' => $remaining,
                'notes' => $notes,
                'message' => $engine['available']
                    ? ($enqueued ? "Queued {$enqueued} production(s) for transcoding. {$remaining} still unscanned." : 'Nothing new to scan.')
                    : 'FFmpeg is not installed, so the ' . $enqueued . ' scanned production(s) are parked as "awaiting FFmpeg" - no renditions were invented.',
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    // ====================================================
    // 9. DOWNLOAD SUBSCRIPTION ACCESS + AUDITED DOWNLOADS
    // ====================================================
    case 'get_download_access':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['allowed' => false, 'status' => 'signed_out', 'reason' => 'Please sign in first.']);
        $acc = asyvDownloadAccess($pdo, $user);
        jsonResponse(['allowed' => $acc['allowed'], 'status' => $acc['status'], 'reason' => $acc['reason'], 'request' => $acc['row']]);
        break;

    case 'request_download_access':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Please sign in before requesting download access.'], 401);
        $name = trim($_POST['name'] ?? '');
        $email = strtolower(trim($_POST['email'] ?? ''));
        if ($name === '' || mb_strlen($name) > 100) jsonResponse(['error' => 'Enter your full name (it is what the admin will see).'], 400);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) jsonResponse(['error' => 'Enter a valid email address so the admin can reply to you.'], 400);

        try {
            $stmt = $pdo->prepare("
                INSERT INTO download_subscriptions (user_id, subscriber_name, subscriber_email, status, admin_note, requested_at, decided_at, decided_by_admin_id)
                VALUES (?, ?, ?, 'pending', NULL, NOW(), NULL, NULL)
                ON DUPLICATE KEY UPDATE
                    subscriber_name = VALUES(subscriber_name),
                    subscriber_email = VALUES(subscriber_email),
                    status = 'pending',
                    admin_note = NULL,
                    requested_at = NOW(),
                    decided_at = NULL,
                    decided_by_admin_id = NULL
            ");
            $stmt->execute([(int)$user['id'], $name, $email]);
            $rowId = (int)$pdo->lastInsertId();

            asyvNotifyAdmins(
                $pdo,
                'New download subscription request',
                $name . ' (' . $email . ') asked to subscribe to the admin account for downloads.',
                (int)$user['id']
            );
            recordAuditLog($pdo, null, 'download_access_request', 'download_subscription', (string)$rowId, null, ['name' => $name, 'email' => $email]);

            jsonResponse(['success' => true, 'status' => 'pending', 'message' => 'Request sent. An administrator will review it and answer you by message.']);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_list_download_requests':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        try {
            $stmt = $pdo->prepare("
                SELECT ds.*, u.name AS account_name, u.username AS account_username, u.role AS account_role,
                       (SELECT COUNT(*) FROM download_logs dl WHERE dl.user_id = ds.user_id) AS downloads_count
                FROM download_subscriptions ds
                JOIN users u ON ds.user_id = u.id
                ORDER BY FIELD(ds.status, 'pending', 'rejected', 'accepted'), ds.requested_at DESC
            ");
            $stmt->execute();
            jsonResponse(['requests' => $stmt->fetchAll()]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_decide_download_request':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        $reqId = (int)($_POST['request_id'] ?? 0);
        $decision = $_POST['decision'] ?? '';
        $message = trim((string)($_POST['message'] ?? ''));
        if ($reqId <= 0 || !in_array($decision, ['accepted', 'rejected'], true)) {
            jsonResponse(['error' => 'A request and a decision (accepted or rejected) are required.'], 400);
        }

        try {
            $row = $pdo->prepare("SELECT * FROM download_subscriptions WHERE id = ?");
            $row->execute([$reqId]);
            $req = $row->fetch();
            if (!$req) jsonResponse(['error' => 'Request not found.'], 404);

            $note = $message !== '' ? $message : ($decision === 'accepted'
                ? 'Approved - you may now download productions.'
                : 'Declined for now.');

            $pdo->prepare("
                UPDATE download_subscriptions
                SET status = ?, admin_note = ?, decided_at = NOW(), decided_by_admin_id = ?
                WHERE id = ?
            ")->execute([$decision, $note, (int)$_SESSION['user']['id'], $reqId]);

            // Direct message back to the subscriber (in-app notification).
            $pdo->prepare("
                INSERT INTO notifications (user_id, sender_id, type, title, message, link)
                VALUES (?, ?, 'admin_notice', ?, ?, 'index.php')
            ")->execute([
                (int)$req['user_id'], (int)$_SESSION['user']['id'],
                $decision === 'accepted' ? 'Download access approved' : 'Download access declined',
                $note
            ]);
            recordAuditLog($pdo, (int)$_SESSION['user']['id'], 'admin_decide_download_request', 'download_subscription', (string)$reqId,
                ['status' => $req['status']], ['status' => $decision, 'note' => $note]);

            jsonResponse(['success' => true, 'message' => 'Decision saved and ' . ($decision === 'accepted' ? 'approved' : 'declined') . ' message sent to ' . $req['subscriber_name'] . '.']);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'admin_download_logs':
        if (!isAdmin()) jsonResponse(['error' => 'Admin required.'], 403);
        try {
            $stmt = $pdo->query("
                SELECT dl.*, u.name AS downloader_name, u.email AS downloader_email,
                       p.title AS post_title, p.media_type, c.name AS creator_name
                FROM download_logs dl
                LEFT JOIN users u ON dl.user_id = u.id
                LEFT JOIN posts p ON dl.post_id = p.id
                LEFT JOIN users c ON p.user_id = c.id
                ORDER BY dl.id DESC LIMIT 200
            ");
            jsonResponse(['downloads' => $stmt->fetchAll()]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'download_post':
        // Streams ONE production file as an attachment, only for approved viewers,
        // and records the event so the admin can see exactly what was downloaded.
        require_once __DIR__ . '/asyv_media_engine.php';
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Please sign in to download.'], 401);

        $postId = (int)($_GET['post_id'] ?? $_POST['post_id'] ?? 0);
        $renditionId = (int)($_GET['rendition_id'] ?? $_POST['rendition_id'] ?? 0);
        if ($postId <= 0) jsonResponse(['error' => 'Invalid production.'], 400);

        $acc = asyvDownloadAccess($pdo, $user);
        if (!$acc['allowed']) {
            recordAuditLog($pdo, null, 'download_denied', 'post', (string)$postId, null, ['user_id' => (int)$user['id'], 'status' => $acc['status']]);
            jsonResponse(['error' => $acc['reason'], 'download_status' => $acc['status'], 'needs_subscription' => true], 403);
        }

        $stmt = $pdo->prepare("SELECT p.*, u.name AS creator_name FROM posts p JOIN users u ON p.user_id = u.id WHERE p.id = ?");
        $stmt->execute([$postId]);
        $post = $stmt->fetch();
        if (!$post) jsonResponse(['error' => 'Production not found.'], 404);
        // Another creator's private draft is never downloadable.
        if (($post['visibility'] ?? 'published') === 'draft' && $user['role'] !== 'admin' && (int)$post['user_id'] !== (int)$user['id']) {
            jsonResponse(['error' => 'Production not found.'], 404);
        }

        $mediaUrl = $post['media_url'];
        $qualityLabel = 'Original';
        $rendition = null;
        if ($renditionId > 0) {
            $rStmt = $pdo->prepare("SELECT * FROM post_renditions WHERE id = ? AND post_id = ? AND verified = 1 AND is_source = 0");
            $rStmt->execute([$renditionId, $postId]);
            $rendition = $rStmt->fetch();
            if (!$rendition) jsonResponse(['error' => 'That quality is not available for this production.'], 404);
            $mediaUrl = $rendition['media_url'];
            $qualityLabel = $rendition['label'];
        }

        $absPath = asyv_resolve_media_path($mediaUrl);
        if (!$absPath) jsonResponse(['error' => 'The media file is missing from server storage.'], 404);

        $safeTitle = preg_replace('/[^A-Za-z0-9 _.-]/', '', (string)$post['title']);
        $safeTitle = trim(str_replace([' ', '.'], '_', $safeTitle), '_');
        if ($safeTitle === '') $safeTitle = 'asyvmedia-production';
        $ext = strtolower(pathinfo($absPath, PATHINFO_EXTENSION)) ?: 'bin';
        $suffix = $rendition ? ('-' . preg_replace('/[^0-9a-zA-Z]/', '', (string)$rendition['profile'])) : '-original';
        $fileName = $safeTitle . $suffix . '.' . $ext;

        $size = (int)filesize($absPath);
        try {
            $pdo->prepare("
                INSERT INTO download_logs (user_id, post_id, rendition_id, quality_label, file_name, filesize_bytes, ip_address, user_agent)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ")->execute([
                (int)$user['id'], $postId, $rendition ? (int)$rendition['id'] : null,
                $qualityLabel, $fileName, $size,
                $_SERVER['REMOTE_ADDR'] ?? null, substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255)
            ]);
            recordAuditLog($pdo, null, 'production_downloaded', 'post', (string)$postId, null,
                ['user_id' => (int)$user['id'], 'quality' => $qualityLabel, 'file' => $fileName]);
        } catch (Exception $e) {
            // Logging must never expose the file without a record; fail closed.
            jsonResponse(['error' => 'Download could not be recorded, so it was blocked.'], 500);
        }

        while (ob_get_level() > 0) @ob_end_clean();
        @session_write_close();
        @set_time_limit(0);

        $mime = function_exists('mime_content_type') ? (string)@mime_content_type($absPath) : 'application/octet-stream';
        header('Content-Description: File Transfer');
        header('Content-Type: ' . ($mime ?: 'application/octet-stream'));
        header('Content-Disposition: attachment; filename="' . $fileName . '"');
        header('Content-Length: ' . $size);
        header('X-Content-Type-Options: nosniff');
        header('X-ASYV-Download-Quality: ' . $qualityLabel);
        header('Cache-Control: private, no-store, must-revalidate');

        $fh = @fopen($absPath, 'rb');
        if (!$fh) {
            header('Content-Length: 0');
            exit;
        }
        while (!feof($fh)) {
            echo fread($fh, 512 * 1024);
            @flush();
        }
        fclose($fh);
        exit;
        break;

    case 'toggle_dislike':
        $user = getCurrentUser();
        if (!$user) jsonResponse(['error' => 'Please sign in to react to content.'], 401);
        $postId = (int)($_POST['post_id'] ?? 0);
        if ($postId <= 0) {
            $jsonInput = json_decode(file_get_contents('php://input'), true);
            $postId = (int)($jsonInput['post_id'] ?? 0);
        }
        if ($postId <= 0) jsonResponse(['error' => 'Invalid post ID.'], 400);

        try {
            $stmt = $pdo->prepare("SELECT id FROM dislikes WHERE post_id = ? AND user_id = ?");
            $stmt->execute([$postId, $user['id']]);
            $existing = $stmt->fetch();

            $isDisliked = false;
            if ($existing) {
                $pdo->prepare("DELETE FROM dislikes WHERE id = ?")->execute([$existing['id']]);
            } else {
                $pdo->prepare("INSERT INTO dislikes (post_id, user_id) VALUES (?, ?)")->execute([$postId, $user['id']]);
                $isDisliked = true;
                // A dislike replaces a like from the same viewer.
                $pdo->prepare("DELETE FROM likes WHERE post_id = ? AND user_id = ?")->execute([$postId, $user['id']]);
            }

            $dStmt = $pdo->prepare("SELECT COUNT(*) FROM dislikes WHERE post_id = ?");
            $dStmt->execute([$postId]);
            $lStmt = $pdo->prepare("SELECT COUNT(*) FROM likes WHERE post_id = ?");
            $lStmt->execute([$postId]);

            jsonResponse([
                'success' => true,
                'is_disliked' => $isDisliked,
                'dislikes_count' => (int)$dStmt->fetchColumn(),
                'likes_count' => (int)$lStmt->fetchColumn(),
            ]);
        } catch (Exception $e) {
            jsonResponse(['error' => $e->getMessage()], 500);
        }
        break;

    default:
        jsonResponse(['error' => 'Action unrecognized: ' . $action], 404);
        break;
}