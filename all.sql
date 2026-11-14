-- ============================================================
-- ASYV MEDIA STUDIO — MASTER RELATIONAL DATABASE SCHEMA
-- File: all.sql
-- Database: asyvmedia
-- Relational MySQL / MariaDB Schema (InnoDB + utf8mb4)
-- Safe, idempotent execution with CREATE TABLE IF NOT EXISTS
-- ============================================================

CREATE DATABASE IF NOT EXISTS `if0_43104248_asyvmedia`
    DEFAULT CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE `if0_43104248_asyvmedia`;

-- 1. ORGANIZATIONS TABLE
CREATE TABLE IF NOT EXISTS `organizations` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(60) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `tagline` VARCHAR(255) DEFAULT NULL,
    `logo_url` VARCHAR(500) DEFAULT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'USD',
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_org_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `organizations` (`id`, `slug`, `name`, `tagline`, `currency`)
VALUES (1, 'asyv', 'Agahozo-Shalom Youth Village Media Platform', 'Village Cinema, Vertical Shorts & Monetization Studio', 'USD')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

-- 2. USERS TABLE
CREATE TABLE IF NOT EXISTS `users` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `organization_id` INT UNSIGNED NOT NULL DEFAULT 1,
    `name` VARCHAR(100) NOT NULL,
    `username` VARCHAR(50) DEFAULT NULL,
    `email` VARCHAR(150) DEFAULT NULL,
    `password_hash` VARCHAR(255) DEFAULT NULL,
    `role` ENUM('admin', 'member', 'public') NOT NULL DEFAULT 'public',
    `avatar` VARCHAR(500) NOT NULL DEFAULT 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200',
    `banner_url` VARCHAR(500) DEFAULT 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1600',
    `bio` TEXT DEFAULT NULL,
    `specialty` VARCHAR(100) DEFAULT NULL,
    `gear` VARCHAR(250) DEFAULT NULL,
    `subscribers_count` INT UNSIGNED NOT NULL DEFAULT 0,
    `followers_count` INT UNSIGNED NOT NULL DEFAULT 0,
    `watch_hours_total` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `shorts_views_total` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_username` (`username`),
    UNIQUE KEY `unique_email` (`email`),
    KEY `idx_users_role` (`role`),
    KEY `idx_users_org` (`organization_id`),
    KEY `idx_users_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. POSTS TABLE (YOUTUBE-STYLE VIDEOS, SHORTS, EXHIBITIONS & SAVED LIVE REPLAYS)
CREATE TABLE IF NOT EXISTS `posts` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `organization_id` INT UNSIGNED NOT NULL DEFAULT 1,
    `user_id` INT UNSIGNED NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT DEFAULT NULL,
    `category` VARCHAR(60) NOT NULL DEFAULT 'General',
    `media_type` ENUM('image', 'short_video', 'long_video', 'live_replay') NOT NULL,
    `media_url` VARCHAR(1000) NOT NULL,
    `thumbnail_url` VARCHAR(1000) DEFAULT NULL,
    `duration_seconds` INT UNSIGNED NOT NULL DEFAULT 0,
    `duration_formatted` VARCHAR(20) DEFAULT '00:00',
    `views` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    `watch_time_seconds` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    `is_monetized` TINYINT(1) NOT NULL DEFAULT 1,
    `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
    `live_stream_id` INT UNSIGNED DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_posts_user_id` (`user_id`),
    KEY `idx_posts_org` (`organization_id`),
    KEY `idx_posts_media_type` (`media_type`),
    KEY `idx_posts_category` (`category`),
    KEY `idx_posts_created_at` (`created_at`),
    KEY `idx_posts_views` (`views`),
    CONSTRAINT `fk_posts_user`
        FOREIGN KEY (`user_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. LIKES TABLE
CREATE TABLE IF NOT EXISTS `likes` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `post_id` INT UNSIGNED NOT NULL,
    `user_id` INT UNSIGNED NOT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_like` (`post_id`, `user_id`),
    KEY `idx_likes_user` (`user_id`),
    CONSTRAINT `fk_likes_post`
        FOREIGN KEY (`post_id`)
        REFERENCES `posts` (`id`)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT `fk_likes_user`
        FOREIGN KEY (`user_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. COMMENTS TABLE
CREATE TABLE IF NOT EXISTS `comments` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `post_id` INT UNSIGNED NOT NULL,
    `user_id` INT UNSIGNED NOT NULL,
    `comment_text` TEXT NOT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_comments_post` (`post_id`),
    KEY `idx_comments_user` (`user_id`),
    KEY `idx_comments_created` (`created_at`),
    CONSTRAINT `fk_comments_post`
        FOREIGN KEY (`post_id`)
        REFERENCES `posts` (`id`)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT `fk_comments_user`
        FOREIGN KEY (`user_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. SUBSCRIPTIONS TABLE
CREATE TABLE IF NOT EXISTS `subscriptions` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `subscriber_id` INT UNSIGNED NOT NULL,
    `creator_id` INT UNSIGNED NOT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_subscription` (`subscriber_id`, `creator_id`),
    KEY `idx_subscriptions_creator` (`creator_id`),
    CONSTRAINT `fk_subscriptions_subscriber`
        FOREIGN KEY (`subscriber_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE RESTRICT,
    CONSTRAINT `fk_subscriptions_creator`
        FOREIGN KEY (`creator_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE RESTRICT,
    CONSTRAINT `chk_subscription_not_self`
        CHECK (`subscriber_id` <> `creator_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6B. FOLLOWS TABLE (lightweight social follow — separate from subscriptions)
CREATE TABLE IF NOT EXISTS `follows` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `follower_id` INT UNSIGNED NOT NULL,
    `following_id` INT UNSIGNED NOT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_follow` (`follower_id`, `following_id`),
    KEY `idx_follows_following` (`following_id`),
    CONSTRAINT `fk_follows_follower`
        FOREIGN KEY (`follower_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE,
    CONSTRAINT `fk_follows_following`
        FOREIGN KEY (`following_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE,
    CONSTRAINT `chk_follow_not_self`
        CHECK (`follower_id` <> `following_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6C. FLOWER GIFTS TABLE (free appreciation gift on a post — no payment/money)
CREATE TABLE IF NOT EXISTS `flower_gifts` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `post_id` INT UNSIGNED NOT NULL,
    `creator_id` INT UNSIGNED NOT NULL,
    `sender_id` INT UNSIGNED NOT NULL,
    `quantity` INT UNSIGNED NOT NULL DEFAULT 1,
    `message` VARCHAR(255) DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_fg_post` (`post_id`),
    KEY `idx_fg_creator` (`creator_id`),
    KEY `idx_fg_sender` (`sender_id`),
    CONSTRAINT `fk_fg_post`
        FOREIGN KEY (`post_id`)
        REFERENCES `posts` (`id`)
        ON DELETE CASCADE,
    CONSTRAINT `fk_fg_creator`
        FOREIGN KEY (`creator_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE,
    CONSTRAINT `fk_fg_sender`
        FOREIGN KEY (`sender_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. WATCH HISTORY TABLE
CREATE TABLE IF NOT EXISTS `watch_history` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INT UNSIGNED NOT NULL,
    `post_id` INT UNSIGNED NOT NULL,
    `watched_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_watch` (`user_id`, `post_id`),
    KEY `idx_history_post` (`post_id`),
    KEY `idx_history_watched` (`watched_at`),
    CONSTRAINT `fk_history_user`
        FOREIGN KEY (`user_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT `fk_history_post`
        FOREIGN KEY (`post_id`)
        REFERENCES `posts` (`id`)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. WATCH LATER TABLE
CREATE TABLE IF NOT EXISTS `watch_later` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INT UNSIGNED NOT NULL,
    `post_id` INT UNSIGNED NOT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_watch_later` (`user_id`, `post_id`),
    KEY `idx_watch_later_post` (`post_id`),
    CONSTRAINT `fk_watch_later_user`
        FOREIGN KEY (`user_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT `fk_watch_later_post`
        FOREIGN KEY (`post_id`)
        REFERENCES `posts` (`id`)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. MESSAGES & VOICE NOTES TABLE
CREATE TABLE IF NOT EXISTS `messages` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `sender_id` INT UNSIGNED NOT NULL,
    `receiver_id` INT UNSIGNED NOT NULL,
    `message_type` ENUM('text', 'audio') NOT NULL DEFAULT 'text',
    `message_text` TEXT DEFAULT NULL,
    `media_url` VARCHAR(1000) DEFAULT NULL,
    `duration_seconds` INT UNSIGNED NOT NULL DEFAULT 0,
    `is_read` TINYINT(1) NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_messages_sender` (`sender_id`),
    KEY `idx_messages_receiver` (`receiver_id`),
    KEY `idx_messages_unread` (`receiver_id`, `is_read`),
    KEY `idx_messages_created` (`created_at`),
    CONSTRAINT `fk_messages_sender`
        FOREIGN KEY (`sender_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE RESTRICT,
    CONSTRAINT `fk_messages_receiver`
        FOREIGN KEY (`receiver_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9B. LIVEKIT MEMBER-TO-MEMBER CALLS TABLE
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
    KEY `idx_calls_created` (`created_at`),
    CONSTRAINT `fk_calls_caller`
        FOREIGN KEY (`caller_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE RESTRICT,
    CONSTRAINT `fk_calls_receiver`
        FOREIGN KEY (`receiver_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS `notifications` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INT UNSIGNED NOT NULL,
    `sender_id` INT UNSIGNED DEFAULT NULL,
    `type` ENUM('like', 'comment', 'subscribe', 'follow', 'chat', 'call', 'admin_notice', 'upload', 'monetization', 'ad_expiration', 'payout', 'super_chat') NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `message` TEXT NOT NULL,
    `link` VARCHAR(500) DEFAULT NULL,
    `is_read` TINYINT(1) NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_notifications_user` (`user_id`),
    KEY `idx_notifications_sender` (`sender_id`),
    KEY `idx_notifications_read` (`is_read`),
    KEY `idx_notifications_created` (`created_at`),
    CONSTRAINT `fk_notifications_user`
        FOREIGN KEY (`user_id`)
        REFERENCES `users` (`id`)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. COUNTRIES TABLE (GLOBAL LOCALIZED ADVERTISING)
CREATE TABLE IF NOT EXISTS `countries` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `country_code` CHAR(2) NOT NULL,
    `iso_alpha2` CHAR(2) NOT NULL,
    `iso_alpha3` CHAR(3) NOT NULL,
    `country_name` VARCHAR(100) NOT NULL,
    `currency_code` CHAR(3) NOT NULL DEFAULT 'USD',
    `currency_name` VARCHAR(50) NOT NULL DEFAULT 'US Dollar',
    `calling_code` VARCHAR(10) NOT NULL DEFAULT '+1',
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_country_code` (`country_code`),
    UNIQUE KEY `unique_country_name` (`country_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `countries` (`id`, `country_code`, `iso_alpha2`, `iso_alpha3`, `country_name`, `currency_code`, `currency_name`, `calling_code`, `is_active`)
VALUES 
(1, 'RW', 'RW', 'RWA', 'Rwanda', 'RWF', 'Rwandan Franc', '+250', 1),
(2, 'US', 'US', 'USA', 'United States', 'USD', 'US Dollar', '+1', 1),
(3, 'KE', 'KE', 'KEN', 'Kenya', 'KES', 'Kenyan Shilling', '+254', 1),
(4, 'UG', 'UG', 'UGA', 'Uganda', 'UGX', 'Ugandan Shilling', '+256', 1),
(5, 'TZ', 'TZ', 'TZA', 'Tanzania', 'TZS', 'Tanzanian Shilling', '+255', 1),
(6, 'GB', 'GB', 'GBR', 'United Kingdom', 'GBP', 'British Pound', '+44', 1),
(7, 'CA', 'CA', 'CAN', 'Canada', 'CAD', 'Canadian Dollar', '+1', 1),
(8, 'FR', 'FR', 'FRA', 'France', 'EUR', 'Euro', '+33', 1),
(9, 'DE', 'DE', 'DEU', 'Germany', 'EUR', 'Euro', '+49', 1),
(10, 'ZA', 'ZA', 'ZAF', 'South Africa', 'ZAR', 'South African Rand', '+27', 1)
ON DUPLICATE KEY UPDATE `country_name` = VALUES(`country_name`);

-- 12. PAYMENT PROVIDERS TABLE
CREATE TABLE IF NOT EXISTS `payment_providers` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `provider_code` VARCHAR(50) NOT NULL,
    `provider_name` VARCHAR(100) NOT NULL,
    `provider_type` VARCHAR(50) NOT NULL DEFAULT 'card',
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_provider_code` (`provider_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `payment_providers` (`id`, `provider_code`, `provider_name`, `provider_type`, `is_active`)
VALUES
    (1, 'card', 'Credit / Debit Card', 'card', 1),
    (2, 'momo_rw', 'MTN Mobile Money Rwanda', 'mobile_money', 1),
    (3, 'airtel_rw', 'Airtel Money Rwanda', 'mobile_money', 1),
    (4, 'bank_wire', 'SWIFT Bank Wire', 'bank_transfer', 1),
    (5, 'mpesa_ke', 'M-PESA Kenya', 'mobile_money', 1)
ON DUPLICATE KEY UPDATE `provider_name` = VALUES(`provider_name`);

-- 13. COUNTRY PAYMENT METHODS TABLE
CREATE TABLE IF NOT EXISTS `country_payment_methods` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `country_id` INT UNSIGNED NOT NULL,
    `provider_id` INT UNSIGNED NOT NULL,
    `method_code` VARCHAR(50) NOT NULL,
    `method_label` VARCHAR(100) NOT NULL,
    `icon_emoji` VARCHAR(10) DEFAULT '💳',
    `instructions` TEXT DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    PRIMARY KEY (`id`),
    KEY `idx_cpm_country` (`country_id`),
    KEY `idx_cpm_provider` (`provider_id`),
    CONSTRAINT `fk_cpm_country` FOREIGN KEY (`country_id`) REFERENCES `countries` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_cpm_provider` FOREIGN KEY (`provider_id`) REFERENCES `payment_providers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `country_payment_methods` (`id`, `country_id`, `provider_id`, `method_code`, `method_label`, `icon_emoji`, `instructions`, `is_active`)
VALUES
(1, 1, 2, 'momo_rw', 'MTN Mobile Money Rwanda', '📱', 'Pay instantly via dial code *182# or push prompt', 1),
(2, 1, 3, 'airtel_rw', 'Airtel Money Rwanda', '📶', 'Direct payment via Airtel Money merchant code', 1),
(3, 1, 1, 'card_rw', 'Credit / Debit Card (Visa/Mastercard)', '💳', 'Instant local & international card processing', 1),
(4, 2, 1, 'card_us', 'Credit / Debit Card (Visa, MC, Amex)', '💳', 'Fast US dollar clearing with instant activation', 1),
(5, 2, 4, 'bank_us', 'ACH / Wire Transfer', '🏦', 'Business invoicing and bank transfer', 1),
(6, 3, 5, 'mpesa_ke', 'M-PESA Kenya', '📲', 'Pay via Lipa na M-PESA Till / Paybill', 1)
ON DUPLICATE KEY UPDATE `method_label` = VALUES(`method_label`);

-- 14. ADVERTISERS TABLE
CREATE TABLE IF NOT EXISTS `advertisers` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INT UNSIGNED DEFAULT NULL,
    `organization_id` INT UNSIGNED NOT NULL DEFAULT 1,
    `advertiser_type` ENUM('personal', 'business') NOT NULL DEFAULT 'business',
    `business_name` VARCHAR(150) DEFAULT NULL,
    `contact_name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(150) NOT NULL,
    `phone` VARCHAR(40) NOT NULL,
    `country_id` INT UNSIGNED NOT NULL DEFAULT 1,
    `tax_or_registration_number` VARCHAR(80) DEFAULT NULL,
    `billing_address` TEXT DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_adv_user` (`user_id`),
    KEY `idx_adv_country` (`country_id`),
    KEY `idx_adv_type` (`advertiser_type`),
    KEY `idx_adv_email` (`email`),
    CONSTRAINT `fk_adv_country` FOREIGN KEY (`country_id`) REFERENCES `countries` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. ADVERTISEMENT CAMPAIGNS TABLE ($300 / 7-DAY WEEK PRICING ENGINE)
CREATE TABLE IF NOT EXISTS `advertisement_campaigns` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `campaign_uuid` CHAR(36) NOT NULL,
    `advertiser_id` INT UNSIGNED NOT NULL,
    `organization_id` INT UNSIGNED NOT NULL DEFAULT 1,
    `product_name` VARCHAR(150) NOT NULL,
    `campaign_title` VARCHAR(200) NOT NULL,
    `campaign_description` TEXT NOT NULL,
    `destination_url` VARCHAR(1000) NOT NULL,
    `creative_type` ENUM('image', 'video') NOT NULL DEFAULT 'image',
    `image_url` VARCHAR(1000) DEFAULT NULL,
    `video_url` VARCHAR(1000) DEFAULT NULL,
    `target_country_id` INT UNSIGNED NOT NULL DEFAULT 1,
    `target_category` VARCHAR(60) NOT NULL DEFAULT 'All',
    `target_audience` VARCHAR(100) DEFAULT 'General Audience',
    `placement` ENUM('feed_banner', 'watch_page', 'shorts_interstitial', 'sidebar') NOT NULL DEFAULT 'feed_banner',
    `duration_weeks` INT UNSIGNED NOT NULL DEFAULT 1,
    `weekly_rate` DECIMAL(10, 2) NOT NULL DEFAULT 300.00,
    `total_amount` DECIMAL(10, 2) NOT NULL DEFAULT 300.00,
    `currency` CHAR(3) NOT NULL DEFAULT 'USD',
    `payment_method_code` VARCHAR(50) DEFAULT NULL,
    `start_date` DATETIME NOT NULL,
    `end_date` DATETIME NOT NULL,
    `payment_status` ENUM('pending', 'paid', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
    `approval_status` ENUM('pending_review', 'approved', 'rejected') NOT NULL DEFAULT 'pending_review',
    `campaign_status` ENUM('draft', 'pending_payment', 'paid', 'pending_review', 'approved', 'active', 'paused', 'rejected', 'expired', 'cancelled', 'refunded') NOT NULL DEFAULT 'pending_payment',
    `admin_notes` TEXT DEFAULT NULL,
    `impressions_count` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    `clicks_count` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    `renewal_count` INT UNSIGNED NOT NULL DEFAULT 0,
    `original_campaign_id` INT UNSIGNED DEFAULT NULL,
    `last_renewal_at` DATETIME DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_campaign_uuid` (`campaign_uuid`),
    KEY `idx_ac_advertiser` (`advertiser_id`),
    KEY `idx_ac_status` (`campaign_status`),
    KEY `idx_ac_approval` (`approval_status`),
    KEY `idx_ac_dates` (`start_date`, `end_date`),
    KEY `idx_ac_target_country` (`target_country_id`),
    CONSTRAINT `fk_ac_advertiser` FOREIGN KEY (`advertiser_id`) REFERENCES `advertisers` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_ac_target_country` FOREIGN KEY (`target_country_id`) REFERENCES `countries` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. LIVE STREAMS TABLE (WITH REAL-TIME CAMERA HARDWARE, SOUND, RTMP, STATUS & SAVED REPLAY SUPPORT)
CREATE TABLE IF NOT EXISTS `live_streams` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `creator_id` INT UNSIGNED NOT NULL,
    `organization_id` INT UNSIGNED NOT NULL DEFAULT 1,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT DEFAULT NULL,
    `category` VARCHAR(60) NOT NULL DEFAULT 'Live',
    `stream_key` VARCHAR(100) NOT NULL,
    `playback_url` VARCHAR(1000) DEFAULT NULL,
    `thumbnail_url` VARCHAR(1000) DEFAULT NULL,
    `camera_device_name` VARCHAR(150) DEFAULT 'Default System Camera',
    `stream_source_type` ENUM('webcam', 'mobile_camera', 'external_camera', 'obs_rtmp') NOT NULL DEFAULT 'webcam',
    `stream_status` ENUM('scheduled', 'live', 'ended') NOT NULL DEFAULT 'live',
    `moderation_status` ENUM('active', 'hidden', 'terminated') NOT NULL DEFAULT 'active',
    `viewer_count` INT UNSIGNED NOT NULL DEFAULT 0,
    `peak_viewers` INT UNSIGNED NOT NULL DEFAULT 0,
    `recorded_video_url` VARCHAR(1000) DEFAULT NULL,
    `is_saved_public` TINYINT(1) NOT NULL DEFAULT 0,
    `started_at` DATETIME DEFAULT NULL,
    `ended_at` DATETIME DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_ls_creator` (`creator_id`),
    KEY `idx_ls_status` (`stream_status`),
    CONSTRAINT `fk_ls_creator` FOREIGN KEY (`creator_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ensure required columns exist even if live_streams was already created previously
ALTER TABLE `live_streams` ADD COLUMN IF NOT EXISTS `camera_device_name` VARCHAR(150) DEFAULT 'Default System Camera';
ALTER TABLE `live_streams` ADD COLUMN IF NOT EXISTS `stream_source_type` ENUM('webcam', 'mobile_camera', 'external_camera', 'obs_rtmp') NOT NULL DEFAULT 'webcam';
ALTER TABLE `live_streams` ADD COLUMN IF NOT EXISTS `recorded_video_url` VARCHAR(1000) DEFAULT NULL;
ALTER TABLE `live_streams` ADD COLUMN IF NOT EXISTS `is_saved_public` TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE `live_streams` ADD COLUMN IF NOT EXISTS `livekit_room_name` VARCHAR(120) DEFAULT NULL;

-- 16B. LIVE STREAM WEBRTC SIGNALING TABLE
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
    KEY `idx_lss_client` (`client_id`),
    KEY `idx_lss_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. LIVE CHAT & SUPER CHATS TABLE
CREATE TABLE IF NOT EXISTS `live_chat_messages` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `stream_id` INT UNSIGNED NOT NULL,
    `user_id` INT UNSIGNED NOT NULL,
    `message_type` ENUM('standard', 'super_chat') NOT NULL DEFAULT 'standard',
    `message_text` TEXT NOT NULL,
    `super_chat_amount` DECIMAL(10, 2) DEFAULT NULL,
    `currency` CHAR(3) DEFAULT 'USD',
    `color_tier` VARCHAR(20) DEFAULT NULL,
    `is_pinned` TINYINT(1) NOT NULL DEFAULT 0,
    `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_lcm_stream` (`stream_id`),
    KEY `idx_lcm_user` (`user_id`),
    CONSTRAINT `fk_lcm_stream` FOREIGN KEY (`stream_id`) REFERENCES `live_streams` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_lcm_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. CREATOR MONETIZATION BALANCES TABLE
CREATE TABLE IF NOT EXISTS `creator_monetization` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `creator_id` INT UNSIGNED NOT NULL,
    `organization_id` INT UNSIGNED NOT NULL DEFAULT 1,
    `status` ENUM('not_applied', 'pending_review', 'approved', 'suspended', 'rejected') NOT NULL DEFAULT 'not_applied',
    `total_estimated_earnings` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `confirmed_earnings` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `pending_earnings` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `available_payout` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `total_paid_out` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `currency` CHAR(3) NOT NULL DEFAULT 'USD',
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_creator_monetization` (`creator_id`),
    CONSTRAINT `fk_cm_creator` FOREIGN KEY (`creator_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 19. CREATOR REVENUE EVENTS (IMMUTABLE LEDGER)
CREATE TABLE IF NOT EXISTS `creator_revenue_events` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `event_uuid` VARCHAR(64) NOT NULL,
    `creator_id` INT UNSIGNED NOT NULL,
    `organization_id` INT UNSIGNED NOT NULL DEFAULT 1,
    `content_id` INT UNSIGNED DEFAULT NULL,
    `content_type` VARCHAR(40) NOT NULL DEFAULT 'long_video',
    `reference_transaction_id` VARCHAR(100) DEFAULT NULL,
    `gross_amount` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `platform_share_percentage` DECIMAL(5, 2) NOT NULL DEFAULT 30.00,
    `platform_share_amount` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `creator_share_percentage` DECIMAL(5, 2) NOT NULL DEFAULT 70.00,
    `creator_share_amount` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `net_creator_amount` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `currency` CHAR(3) NOT NULL DEFAULT 'USD',
    `status` ENUM('pending', 'confirmed', 'disbursed', 'reversed') NOT NULL DEFAULT 'confirmed',
    `notes` TEXT DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_revenue_event_uuid` (`event_uuid`),
    KEY `idx_cre_creator` (`creator_id`),
    KEY `idx_cre_status` (`status`),
    CONSTRAINT `fk_cre_creator` FOREIGN KEY (`creator_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 20. PAYOUT REQUESTS TABLE ($50 MINIMUM THRESHOLD)
CREATE TABLE IF NOT EXISTS `payout_requests` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `request_ref` VARCHAR(50) NOT NULL,
    `creator_id` INT UNSIGNED NOT NULL,
    `payout_account_id` INT UNSIGNED DEFAULT NULL,
    `amount` DECIMAL(10, 2) NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'USD',
    `status` ENUM('requested', 'processing', 'completed', 'rejected') NOT NULL DEFAULT 'requested',
    `processed_by_admin_id` INT UNSIGNED DEFAULT NULL,
    `admin_notes` TEXT DEFAULT NULL,
    `processed_at` DATETIME DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_payout_ref` (`request_ref`),
    KEY `idx_pr_creator` (`creator_id`),
    KEY `idx_pr_status` (`status`),
    CONSTRAINT `fk_pr_creator` FOREIGN KEY (`creator_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 21. PLATFORM REVENUE TABLE (FOR ADMINISTRATIVE ACCOUNTING)
CREATE TABLE IF NOT EXISTS `platform_revenue` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `organization_id` INT UNSIGNED NOT NULL DEFAULT 1,
    `revenue_source` ENUM('advertisement', 'super_chat', 'super_thanks', 'channel_membership') NOT NULL DEFAULT 'advertisement',
    `source_reference_id` VARCHAR(100) NOT NULL,
    `gross_amount` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `platform_amount` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `creator_payout_obligation` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `net_platform_profit` DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    `currency` CHAR(3) NOT NULL DEFAULT 'USD',
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_pr_org` (`organization_id`),
    KEY `idx_pr_source` (`revenue_source`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 22. FINANCIAL AUDIT LOGS TABLE
CREATE TABLE IF NOT EXISTS `financial_audit_logs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `admin_id` INT UNSIGNED DEFAULT NULL,
    `action` VARCHAR(80) NOT NULL,
    `target_type` VARCHAR(60) NOT NULL,
    `target_id` VARCHAR(80) NOT NULL,
    `previous_state` TEXT DEFAULT NULL,
    `new_state` TEXT DEFAULT NULL,
    `metadata_json` TEXT DEFAULT NULL,
    `ip_address` VARCHAR(45) NOT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_fal_admin` (`admin_id`),
    KEY `idx_fal_action` (`action`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 23. PASSWORD RESETS TABLE (RECOVERY TOKENS)
CREATE TABLE IF NOT EXISTS `password_resets` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(150) NOT NULL,
    `token` VARCHAR(64) NOT NULL,
    `expires_at` DATETIME NOT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_pwd_reset_email` (`email`),
    KEY `idx_pwd_reset_token` (`token`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- SEED INITIAL AUTHENTIC CREATOR & MEDIA PRODUCTION DATA
-- ============================================================
INSERT INTO `users` (`id`, `organization_id`, `name`, `username`, `email`, `password_hash`, `role`, `avatar`, `banner_url`, `bio`, `specialty`, `gear`, `subscribers_count`, `followers_count`, `watch_hours_total`, `shorts_views_total`)
VALUES
(1, 1, 'Master Administrator', 'admin123', 'admin@asyvmedia.local', '$2y$10$vI8aWBnW3fID.ZQ4/zo1G.q1lRps.9cGLcZEiGDMVr5yUP1KUOYTa', 'admin', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200', 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1600', 'Master Administrator of ASYV Media. Super-control over productions, creator monetization, live streams, and advertising.', 'Executive Producer', 'Master Cinema Suite, Sony Venice 2, RED V-Raptor', 1840, 920, 5200.00, 4800000),
(2, 1, 'Elena Vance', 'elenavance', 'elena@lens.com', '$2y$10$vI8aWBnW3fID.ZQ4/zo1G.q1lRps.9cGLcZEiGDMVr5yUP1KUOYTa', 'member', 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200', 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=1600', 'Lead Cinematographer focused on dramatic landscapes, optical light flares, and mobile vertical storytelling.', 'Cinema Drone Director', 'Sony FX3 Cinema Line, DJI Inspire 3, 24-70mm GM II', 4210, 1540, 6800.00, 5200000),
(3, 1, 'Marcus Brody', 'marcus_films', 'marcus@filmcraft.org', '$2y$10$vI8aWBnW3fID.ZQ4/zo1G.q1lRps.9cGLcZEiGDMVr5yUP1KUOYTa', 'member', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200', 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1600', 'Architectural and wildlife photographer exploring high-contrast geometric sunlight in eastern Rwanda.', 'Architectural Cinema', 'Hasselblad X2D 100C, Leica SL2-S', 2890, 840, 3100.00, 3400000),
(4, 1, 'Sarah Chen', 'sarahc_visuals', 'sarah@chenmedia.io', '$2y$10$vI8aWBnW3fID.ZQ4/zo1G.q1lRps.9cGLcZEiGDMVr5yUP1KUOYTa', 'member', 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200', 'https://images.unsplash.com/photo-1507525428033-b723cf961d3e?w=1600', 'Documentary filmmaker capturing coastal horizons and community narratives with raw emotional rhythm.', 'Documentary Director', 'Canon C300 Mark III, Cooke Anamorphic Primes', 3420, 1120, 4100.00, 3900000)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

-- SEED REAL PRODUCTIONS (DISTINGUISHING REAL VIDEOS FROM STILL PHOTOS)
INSERT INTO `posts` (`id`, `organization_id`, `user_id`, `title`, `description`, `category`, `media_type`, `media_url`, `thumbnail_url`, `duration_seconds`, `duration_formatted`, `views`, `watch_time_seconds`, `is_monetized`)
VALUES
(1, 1, 2, 'Golden Hour Drone Over ASYV Village Horizons', 'Filmed on the DJI Inspire 3 in ProRes 422HQ. Capturing the breathtaking sunset over the Agahozo-Shalom hills.', 'Landscape', 'short_video', 'https://assets.mixkit.co/videos/preview/mixkit-sunset-over-a-calm-sea-41584-large.mp4', 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800', 24, '0:24', 3420, 82080, 1),
(2, 1, 2, 'Rwandan Hills: Full Cinematic 4K Film', 'A 4-minute visual exploration of community life, morning mist, and the green ridges of the eastern province.', 'Nature', 'long_video', 'https://assets.mixkit.co/videos/preview/mixkit-forest-stream-in-the-sunlight-529-large.mp4', 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=800', 245, '4:05', 8900, 2180500, 1),
(3, 1, 3, 'Youth in Motion: Rapid Vertical Reel', 'Athletics, dance, and music captured with 120fps slow-motion on the Sony FX3.', 'Cinematic Reel', 'short_video', 'https://assets.mixkit.co/videos/preview/mixkit-running-in-the-woods-32865-large.mp4', 'https://images.unsplash.com/photo-1517649763962-0c623266ddc0?w=800', 18, '0:18', 5210, 93780, 1),
(4, 1, 3, 'Solitude in Architecture — High Contrast Monolith', 'Monochrome architectural exhibition captured using natural geometric daylight shadows.', 'Architectural', 'image', 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200', 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=800', 0, 'Exhibition', 2150, 0, 1),
(5, 1, 2, 'Neon Nights & Night Markets', 'Street cinema colors in 4K widescreen with color grading inspired by 35mm film stock.', 'Street', 'long_video', 'https://assets.mixkit.co/videos/preview/mixkit-hands-holding-a-sparkler-at-night-42284-large.mp4', 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?w=800', 180, '3:00', 4500, 810000, 1)
ON DUPLICATE KEY UPDATE `title` = VALUES(`title`);

-- SEED INITIAL ADVERTISER & REAL SPONSORED CAMPAIGN
INSERT INTO `advertisers` (`id`, `user_id`, `organization_id`, `advertiser_type`, `business_name`, `contact_name`, `email`, `phone`, `country_id`, `tax_or_registration_number`, `billing_address`)
VALUES
(1, 1, 1, 'business', 'Kigali Cinema Optics Ltd', 'Jean-Luc Habimana', 'ads@kigalioptics.rw', '+250 788 123 456', 1, 'RW-REG-98214', 'KG 549 St, Kigali, Rwanda')
ON DUPLICATE KEY UPDATE `business_name` = VALUES(`business_name`);

INSERT INTO `advertisement_campaigns` (`id`, `campaign_uuid`, `advertiser_id`, `organization_id`, `product_name`, `campaign_title`, `campaign_description`, `destination_url`, `creative_type`, `image_url`, `target_country_id`, `target_category`, `duration_weeks`, `weekly_rate`, `total_amount`, `currency`, `payment_method_code`, `start_date`, `end_date`, `payment_status`, `approval_status`, `campaign_status`, `impressions_count`, `clicks_count`)
VALUES
(1, 'camp-seed-001', 1, 1, '4K Cinema Drone Filter Kit', 'Master High-Resolution Aerial Cinematography in East Africa', 'Professional multi-coated ND & polarizing filters engineered for Sony FX3, DJI Inspire 3 and aerial cinema lenses. Special 20% discount code: ASYV20.', 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1200', 'image', 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1200', 1, 'Landscape', 2, 300.00, 600.00, 'USD', 'momo_rw', NOW(), DATE_ADD(NOW(), INTERVAL 14 DAY), 'paid', 'approved', 'active', 2840, 194)
ON DUPLICATE KEY UPDATE `campaign_title` = VALUES(`campaign_title`);

-- SEED GENUINE ACTIVE LIVE STREAM (CAN BE STARTED / ENDED BY CREATOR)
INSERT INTO `live_streams` (`id`, `creator_id`, `organization_id`, `title`, `description`, `category`, `stream_key`, `playback_url`, `thumbnail_url`, `camera_device_name`, `stream_source_type`, `stream_status`, `viewer_count`, `peak_viewers`, `started_at`)
VALUES
(1, 2, 1, 'Sunset Masterclass — Cinematography Over Rwandan Ridges', 'Live camera stream from the Sony FX3 cinema setup. Testing low-light anamorphic lenses and color grading over the village valley.', 'Live Streams', 'live_sk_8921a971c082', 'https://assets.mixkit.co/videos/preview/mixkit-sunset-over-a-calm-sea-41584-large.mp4', 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200', 'Sony FX3 Cinema Line (HDMI Capture)', 'external_camera', 'live', 312, 485, NOW())
ON DUPLICATE KEY UPDATE `title` = VALUES(`title`);

-- SEED INITIAL MESSAGES BETWEEN VERIFIED MEMBERS
INSERT INTO `messages` (`id`, `sender_id`, `receiver_id`, `message_type`, `message_text`, `media_url`, `duration_seconds`, `is_read`, `created_at`)
VALUES
(1, 2, 1, 'text', 'Hi Admin! The 4K drone masterclass has been scheduled and the RTMP feed is calibrated.', NULL, 0, 1, DATE_SUB(NOW(), INTERVAL 1 HOUR)),
(2, 1, 2, 'text', 'Fantastic Elena! Hardware ingestion is verified on the admin console. Have a great stream!', NULL, 0, 1, DATE_SUB(NOW(), INTERVAL 50 MINUTE)),
(3, 3, 2, 'text', 'Hey Elena, what focal length lens are you using for the ridge sequence?', NULL, 0, 0, DATE_SUB(NOW(), INTERVAL 10 MINUTE))
ON DUPLICATE KEY UPDATE `message_text` = VALUES(`message_text`);

-- ============================================================
-- VIDEO QUALITY ENGINE (real FFmpeg transcoding) + DOWNLOAD ACCESS
-- These tables are also created automatically by db.php when the
-- pages load, so importing them here keeps a fresh database equal.
-- ============================================================

-- One processing job per uploaded video (1080p / 720p / 480p / 360p ladder)
CREATE TABLE IF NOT EXISTS `transcode_jobs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `post_id` int(10) unsigned NOT NULL,
  `user_id` int(10) unsigned DEFAULT NULL,
  `source_path` varchar(1000) NOT NULL,
  `source_width` int(10) unsigned NOT NULL DEFAULT 0,
  `source_height` int(10) unsigned NOT NULL DEFAULT 0,
  `source_short_side` int(10) unsigned NOT NULL DEFAULT 0,
  `source_duration_seconds` decimal(10,3) NOT NULL DEFAULT 0.000,
  `source_bitrate_kbps` int(10) unsigned NOT NULL DEFAULT 0,
  `wanted_profiles` varchar(200) NOT NULL DEFAULT '',
  `done_profiles` varchar(200) NOT NULL DEFAULT '',
  `status` enum('queued','running','completed','partial','failed','awaiting_ffmpeg','cancelled') NOT NULL DEFAULT 'queued',
  `progress_percent` tinyint(3) unsigned NOT NULL DEFAULT 0,
  `step_label` varchar(160) DEFAULT NULL,
  `attempts` smallint(5) unsigned NOT NULL DEFAULT 0,
  `engine` varchar(120) DEFAULT NULL,
  `error_message` text DEFAULT NULL,
  `spawn_key` char(32) NOT NULL DEFAULT '',
  `started_at` timestamp NULL DEFAULT NULL,
  `finished_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_tj_post` (`post_id`),
  KEY `idx_tj_status` (`status`),
  KEY `idx_tj_created` (`created_at`),
  CONSTRAINT `fk_tj_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Only files that were produced AND re-probed successfully are stored here
CREATE TABLE IF NOT EXISTS `post_renditions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `post_id` int(10) unsigned NOT NULL,
  `job_id` bigint(20) unsigned DEFAULT NULL,
  `profile` varchar(24) NOT NULL,
  `label` varchar(40) NOT NULL,
  `width` int(10) unsigned NOT NULL DEFAULT 0,
  `height` int(10) unsigned NOT NULL DEFAULT 0,
  `short_side` int(10) unsigned NOT NULL DEFAULT 0,
  `bitrate_kbps` int(10) unsigned NOT NULL DEFAULT 0,
  `duration_seconds` decimal(10,3) NOT NULL DEFAULT 0.000,
  `filesize_bytes` bigint(20) unsigned NOT NULL DEFAULT 0,
  `media_url` varchar(1000) NOT NULL,
  `codec` varchar(40) DEFAULT NULL,
  `is_source` tinyint(1) NOT NULL DEFAULT 0,
  `verified` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_rendition_profile` (`post_id`,`profile`),
  KEY `idx_renditions_post` (`post_id`),
  KEY `fk_rend_job` (`job_id`),
  CONSTRAINT `fk_rend_job` FOREIGN KEY (`job_id`) REFERENCES `transcode_jobs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_rend_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Viewers who subscribed to the admin account for download access
CREATE TABLE IF NOT EXISTS `download_subscriptions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `subscriber_name` varchar(100) NOT NULL,
  `subscriber_email` varchar(150) NOT NULL,
  `status` enum('pending','accepted','rejected') NOT NULL DEFAULT 'pending',
  `admin_note` text DEFAULT NULL,
  `requested_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `decided_at` timestamp NULL DEFAULT NULL,
  `decided_by_admin_id` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_ds_user` (`user_id`),
  KEY `idx_ds_status` (`status`),
  CONSTRAINT `fk_ds_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Proof of every file that left the platform
CREATE TABLE IF NOT EXISTS `download_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned DEFAULT NULL,
  `post_id` int(10) unsigned NOT NULL,
  `rendition_id` bigint(20) unsigned DEFAULT NULL,
  `quality_label` varchar(40) NOT NULL DEFAULT 'Original',
  `file_name` varchar(255) NOT NULL DEFAULT '',
  `filesize_bytes` bigint(20) unsigned NOT NULL DEFAULT 0,
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_dl_post` (`post_id`),
  KEY `idx_dl_user` (`user_id`),
  KEY `idx_dl_created` (`created_at`),
  CONSTRAINT `fk_dl_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_dl_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Dislikes on productions (images and videos)
CREATE TABLE IF NOT EXISTS `dislikes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `post_id` int(10) unsigned NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_dislike` (`post_id`,`user_id`),
  KEY `idx_dislikes_user` (`user_id`),
  CONSTRAINT `fk_dislikes_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_dislikes_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
