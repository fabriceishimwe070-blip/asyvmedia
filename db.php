<?php
// ==========================================================
// ASYV Media - Database Connection (PDO Singleton)
// Connects to database 'asyvmedia'
// Provides robust error handling, auto-schema self-healing,
// and ensures backwards-compatibility for live streams.
// ==========================================================

require_once __DIR__ . '/config.php';

class DB {
    private static ?PDO $instance = null;
    private static bool $schemaMigrated = false;

    public static function getConnection(): PDO {
        if (self::$instance === null) {
            $dsn = "mysql:host=" . DB_HOST . ";dbname=" . DB_NAME . ";charset=" . DB_CHAR;
            $options = [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ];

            try {
                self::$instance = new PDO($dsn, DB_USER, DB_PASS, $options);
            } catch (PDOException $e) {
                // If database does not exist, attempt automatic database creation
                try {
                    $rootDsn = "mysql:host=" . DB_HOST . ";charset=" . DB_CHAR;
                    $tempPdo = new PDO($rootDsn, DB_USER, DB_PASS, $options);
                    $tempPdo->exec("CREATE DATABASE IF NOT EXISTS `" . DB_NAME . "` CHARACTER SET " . DB_CHAR . " COLLATE utf8mb4_unicode_ci");
                    self::$instance = new PDO($dsn, DB_USER, DB_PASS, $options);
                } catch (PDOException $inner) {
                    jsonResponse([
                        'success' => false, 
                        'error' => 'Database connection failed: ' . $e->getMessage()
                    ], 500);
                }
            }

            // Self-healing check for live_streams schema to eliminate SQLSTATE[42S22] errors
            if (!self::$schemaMigrated && self::$instance !== null) {
                self::ensureSchemaCompatibility(self::$instance);
                self::$schemaMigrated = true;
            }
        }
        return self::$instance;
    }

    /**
     * Inspects tables and ensures all required columns exist, preventing
     * "Unknown column 'camera_device_name' in field list" or missing live stream columns.
     */
    private static function ensureSchemaCompatibility(PDO $pdo): void {
        try {
            // Check if live_streams table exists
            $checkTable = $pdo->query("SHOW TABLES LIKE 'live_streams'")->fetch();
            if ($checkTable) {
                $cols = $pdo->query("SHOW COLUMNS FROM `live_streams`")->fetchAll(PDO::FETCH_COLUMN);
                
                if (!in_array('camera_device_name', $cols)) {
                    $pdo->exec("ALTER TABLE `live_streams` ADD COLUMN `camera_device_name` VARCHAR(150) DEFAULT 'Default System Camera'");
                }
                if (!in_array('stream_source_type', $cols)) {
                    $pdo->exec("ALTER TABLE `live_streams` ADD COLUMN `stream_source_type` ENUM('webcam', 'mobile_camera', 'external_camera', 'obs_rtmp') NOT NULL DEFAULT 'webcam'");
                }
                if (!in_array('recorded_video_url', $cols)) {
                    $pdo->exec("ALTER TABLE `live_streams` ADD COLUMN `recorded_video_url` VARCHAR(1000) DEFAULT NULL");
                }
                if (!in_array('is_saved_public', $cols)) {
                    $pdo->exec("ALTER TABLE `live_streams` ADD COLUMN `is_saved_public` TINYINT(1) NOT NULL DEFAULT 0");
                }
            }

            // Additive, self-healing migration for the posts feed: publication
            // visibility + the live_replay media type. Existing rows keep playing
            // exactly as before (every current post becomes 'published'), so a
            // page refresh never makes published media disappear.
            self::ensurePostsFeedSchema($pdo);

            // Additive appearance columns. Both default to NULL, which means
            // "this account has never picked a theme" - so every existing user
            // keeps seeing the current design until they choose otherwise.
            self::ensureThemeSchema($pdo);

            // Check if live_stream_signals table exists
            $checkSignals = $pdo->query("SHOW TABLES LIKE 'live_stream_signals'")->fetch();
            if (!$checkSignals) {
                $pdo->exec("
                    CREATE TABLE IF NOT EXISTS `live_stream_signals` (
                        `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                        `stream_id` INT UNSIGNED NOT NULL,
                        `sender_role` ENUM('broadcaster', 'viewer') NOT NULL,
                        `client_id` VARCHAR(64) NOT NULL,
                        `signal_type` ENUM('offer', 'answer', 'ice_candidate', 'ping') NOT NULL,
                        `signal_data` MEDIUMTEXT NOT NULL,
                        `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        PRIMARY KEY (`id`),
                        KEY `idx_lss_stream` (`stream_id`),
                        KEY `idx_lss_client` (`client_id`)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                ");
            }

            // Check if calls table exists for LiveKit member calls
            $checkCalls = $pdo->query("SHOW TABLES LIKE 'calls'")->fetch();
            if (!$checkCalls) {
                $pdo->exec("
                    CREATE TABLE IF NOT EXISTS `calls` (
                        `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                        `room_name` VARCHAR(100) NOT NULL,
                        `caller_id` INT UNSIGNED NOT NULL,
                        `receiver_id` INT UNSIGNED NOT NULL,
                        `call_type` ENUM('audio', 'video') NOT NULL DEFAULT 'video',
                        `status` ENUM('ringing', 'accepted', 'rejected', 'ended', 'missed', 'cancelled') NOT NULL DEFAULT 'ringing',
                        `started_at` TIMESTAMP NULL DEFAULT NULL,
                        `ended_at` TIMESTAMP NULL DEFAULT NULL,
                        `duration_seconds` INT UNSIGNED NOT NULL DEFAULT 0,
                        `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        PRIMARY KEY (`id`),
                        UNIQUE KEY `unique_room` (`room_name`),
                        KEY `idx_calls_caller` (`caller_id`),
                        KEY `idx_calls_receiver` (`receiver_id`),
                        KEY `idx_calls_status` (`status`),
                        KEY `idx_calls_created` (`created_at`)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                ");
            }

            self::ensureQualityAndAccessSchema($pdo);
        } catch (Exception $e) {
            // Suppress schema inspection errors if user has restricted DB permissions
        }
    }

    /**
     * Safe posts-table migration.
     *  - Adds a `visibility` column ('published' | 'draft') so a saved draft is
     *    never accidentally shown in the public feed, while everything already
     *    on the site stays public (DEFAULT 'published' backfills existing rows).
     *  - Ensures the media_type ENUM supports 'live_replay' (referenced across
     *    the codebase but missing on some installs, which would block replay
     *    inserts and feed filters).
     * Every statement is idempotent and only ever ADDs - it never drops or
     * rewrites data.
     */
    private static function ensurePostsFeedSchema(PDO $pdo): void {
        $checkPosts = $pdo->query("SHOW TABLES LIKE 'posts'")->fetch();
        if (!$checkPosts) {
            return;
        }

        $cols = $pdo->query("SHOW COLUMNS FROM `posts`")->fetchAll(PDO::FETCH_COLUMN);

        if (!in_array('visibility', $cols, true)) {
            $pdo->exec("
                ALTER TABLE `posts`
                ADD COLUMN `visibility` ENUM('published','draft') NOT NULL DEFAULT 'published' AFTER `is_featured`
            ");
            $pdo->exec("ALTER TABLE `posts` ADD INDEX `idx_posts_visibility` (`visibility`)");
        }

        // Expand media_type to include 'live_replay' only when it is genuinely absent.
        $typeDef = $pdo->query("SHOW COLUMNS FROM `posts` LIKE 'media_type'")->fetch();
        if ($typeDef && strpos((string)$typeDef['Type'], 'live_replay') === false) {
            $pdo->exec("
                ALTER TABLE `posts`
                MODIFY COLUMN `media_type` ENUM('image','short_video','long_video','live_replay') NOT NULL
            ");
        }

        // Subscriber/follower/fast counters are stored on users; make sure the
        // helper columns the feed reads actually exist on lean installs.
        $userCols = $pdo->query("SHOW COLUMNS FROM `users`")->fetchAll(PDO::FETCH_COLUMN);
        foreach ([
            'subscribers_count' => "INT UNSIGNED NOT NULL DEFAULT 0",
            'followers_count'   => "INT UNSIGNED NOT NULL DEFAULT 0",
        ] as $col => $def) {
            if (!in_array($col, $userCols, true)) {
                $pdo->exec("ALTER TABLE `users` ADD COLUMN `$col` $def");
            }
        }
    }

    /**
     * Safe users-table migration for the theme switcher.
     *  - `theme_mode`   : 'light' | 'dark' | 'system', NULL when untouched.
     *  - `theme_accent` : short accent key ('sky', 'emerald'...), NULL by default.
     * Nothing is read, rewritten or dropped: the columns are simply ADDed when
     * absent, so the statement is idempotent on every request and on any host.
     */
    private static function ensureThemeSchema(PDO $pdo): void {
        $checkUsers = $pdo->query("SHOW TABLES LIKE 'users'")->fetch();
        if (!$checkUsers) {
            return;
        }

        $cols = $pdo->query("SHOW COLUMNS FROM `users`")->fetchAll(PDO::FETCH_COLUMN);

        if (!in_array('theme_mode', $cols, true)) {
            $pdo->exec("ALTER TABLE `users` ADD COLUMN `theme_mode` ENUM('light','dark','system') DEFAULT NULL");
        }
        if (!in_array('theme_accent', $cols, true)) {
            $pdo->exec("ALTER TABLE `users` ADD COLUMN `theme_accent` VARCHAR(20) DEFAULT NULL");
        }
    }

    /**
     * ADDITIVE schema for the video-quality engine (real FFmpeg renditions) and for
     * admin-approved downloads. Nothing here alters or drops an existing table,
     * column or row - every statement is CREATE TABLE IF NOT EXISTS and can be
     * re-run safely on any host.
     */
    private static function ensureQualityAndAccessSchema(PDO $pdo): void {
        // 1. Transcode queue: one job per uploaded video, resumable and auditable.
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `transcode_jobs` (
                `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                `post_id` INT UNSIGNED NOT NULL,
                `user_id` INT UNSIGNED DEFAULT NULL,
                `source_path` VARCHAR(1000) NOT NULL,
                `source_width` INT UNSIGNED NOT NULL DEFAULT 0,
                `source_height` INT UNSIGNED NOT NULL DEFAULT 0,
                `source_short_side` INT UNSIGNED NOT NULL DEFAULT 0,
                `source_duration_seconds` DECIMAL(10, 3) NOT NULL DEFAULT 0.000,
                `source_bitrate_kbps` INT UNSIGNED NOT NULL DEFAULT 0,
                `wanted_profiles` VARCHAR(200) NOT NULL DEFAULT '',
                `done_profiles` VARCHAR(200) NOT NULL DEFAULT '',
                `status` ENUM('queued', 'running', 'completed', 'partial', 'failed', 'awaiting_ffmpeg', 'cancelled') NOT NULL DEFAULT 'queued',
                `progress_percent` TINYINT UNSIGNED NOT NULL DEFAULT 0,
                `step_label` VARCHAR(160) DEFAULT NULL,
                `attempts` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
                `engine` VARCHAR(120) DEFAULT NULL,
                `error_message` TEXT DEFAULT NULL,
                `spawn_key` CHAR(32) NOT NULL DEFAULT '',
                `started_at` TIMESTAMP NULL DEFAULT NULL,
                `finished_at` TIMESTAMP NULL DEFAULT NULL,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                KEY `idx_tj_post` (`post_id`),
                KEY `idx_tj_status` (`status`),
                KEY `idx_tj_created` (`created_at`),
                CONSTRAINT `fk_tj_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        // 2. Verified renditions. A row only exists once ffprobe has confirmed the
        //    generated file really plays at the width/height recorded here.
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `post_renditions` (
                `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                `post_id` INT UNSIGNED NOT NULL,
                `job_id` BIGINT UNSIGNED DEFAULT NULL,
                `profile` VARCHAR(24) NOT NULL,
                `label` VARCHAR(40) NOT NULL,
                `width` INT UNSIGNED NOT NULL DEFAULT 0,
                `height` INT UNSIGNED NOT NULL DEFAULT 0,
                `short_side` INT UNSIGNED NOT NULL DEFAULT 0,
                `bitrate_kbps` INT UNSIGNED NOT NULL DEFAULT 0,
                `duration_seconds` DECIMAL(10, 3) NOT NULL DEFAULT 0.000,
                `filesize_bytes` BIGINT UNSIGNED NOT NULL DEFAULT 0,
                `media_url` VARCHAR(1000) NOT NULL,
                `codec` VARCHAR(40) DEFAULT NULL,
                `is_source` TINYINT(1) NOT NULL DEFAULT 0,
                `verified` TINYINT(1) NOT NULL DEFAULT 0,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uniq_rendition_profile` (`post_id`, `profile`),
                KEY `idx_renditions_post` (`post_id`),
                CONSTRAINT `fk_rend_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
                CONSTRAINT `fk_rend_job` FOREIGN KEY (`job_id`) REFERENCES `transcode_jobs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        // 3. Downloads are gated on an admin-approved subscription request
        //    (name + email captured so the admin can reply to the requester).
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `download_subscriptions` (
                `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                `user_id` INT UNSIGNED NOT NULL,
                `subscriber_name` VARCHAR(100) NOT NULL,
                `subscriber_email` VARCHAR(150) NOT NULL,
                `status` ENUM('pending', 'accepted', 'rejected') NOT NULL DEFAULT 'pending',
                `admin_note` TEXT DEFAULT NULL,
                `requested_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                `decided_at` TIMESTAMP NULL DEFAULT NULL,
                `decided_by_admin_id` INT UNSIGNED DEFAULT NULL,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uniq_ds_user` (`user_id`),
                KEY `idx_ds_status` (`status`),
                CONSTRAINT `fk_ds_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        // 4. Every approved download is logged so the admin can see exactly which
        //    production was taken, at which quality, by whom and from where.
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `download_logs` (
                `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                `user_id` INT UNSIGNED DEFAULT NULL,
                `post_id` INT UNSIGNED NOT NULL,
                `rendition_id` BIGINT UNSIGNED DEFAULT NULL,
                `quality_label` VARCHAR(40) NOT NULL DEFAULT 'Original',
                `file_name` VARCHAR(255) NOT NULL DEFAULT '',
                `filesize_bytes` BIGINT UNSIGNED NOT NULL DEFAULT 0,
                `ip_address` VARCHAR(45) DEFAULT NULL,
                `user_agent` VARCHAR(255) DEFAULT NULL,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                KEY `idx_dl_post` (`post_id`),
                KEY `idx_dl_user` (`user_id`),
                KEY `idx_dl_created` (`created_at`),
                CONSTRAINT `fk_dl_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
                CONSTRAINT `fk_dl_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        // 5. Dislikes mirror the existing likes table (kept separate so current
        //    like counts and logic are untouched).
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `dislikes` (
                `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                `post_id` INT UNSIGNED NOT NULL,
                `user_id` INT UNSIGNED NOT NULL,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `unique_dislike` (`post_id`, `user_id`),
                KEY `idx_dislikes_user` (`user_id`),
                CONSTRAINT `fk_dislikes_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
                CONSTRAINT `fk_dislikes_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
    }
}
