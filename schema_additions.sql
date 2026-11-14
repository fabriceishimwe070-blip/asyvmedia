-- ============================================================
-- ASYVMEDIA — ADDITIVE SCHEMA ADDITIONS
-- File: schema_additions.sql
-- ------------------------------------------------------------
-- PURPOSE: Adds ONLY the structures required by the newly
-- requested features (Follow, Flower gifts, LiveKit livestream).
-- Every statement is idempotent (IF NOT EXISTS) and ADDITIVE:
-- no existing table, column, relationship, or data is altered
-- or dropped. Safe to re-run.
--
-- Import order for a fresh install:
--   1) mysql -u root < all.sql
--   2) mysql -u root asyvmedia < schema_additions.sql
-- (all.sql already contains these same definitions; this file
--  exists so an already-running database can be upgraded.)
-- ============================================================

USE `if0_43104248_asyvmedia`;

SET FOREIGN_KEY_CHECKS = 0;

-- ------------------------------------------------------------
-- 1. FOLLOWS TABLE  (feature: Follow)
--    Matches the structure already present in the running
--    database exactly. Separate from `subscriptions`: a follow
--    is a lightweight social link; a subscribe drives the
--    subscriber feed + subscribers_count.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `follows` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `follower_id` INT UNSIGNED NOT NULL,
    `following_id` INT UNSIGNED NOT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `unique_follow` (`follower_id`, `following_id`),
    KEY `idx_follows_following` (`following_id`),
    CONSTRAINT `fk_follows_follower` FOREIGN KEY (`follower_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_follows_following` FOREIGN KEY (`following_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
    CONSTRAINT `chk_follow_not_self` CHECK (`follower_id` <> `following_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 2. FLOWER GIFTS TABLE  (feature: Flowers)
--    A free appreciation gift a signed-in viewer sends on a
--    post (no money / no payment gateway — deliberately NOT a
--    fabricated revenue event). One row per flower sent; the
--    per-post total is COUNT(*)/SUM(quantity).
-- ------------------------------------------------------------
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
    CONSTRAINT `fk_fg_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_fg_creator` FOREIGN KEY (`creator_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_fg_sender` FOREIGN KEY (`sender_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 3. LIVE STREAMS — LiveKit BROADCAST ROOM NAME  (feature: LiveKit livestream)
--    Stores the unique LiveKit room for each broadcast so the
--    broadcaster and every viewer join the SAME room, and so
--    broadcast rooms never collide with member-to-member call
--    rooms (which use the separate `calls.room_name`).
-- ------------------------------------------------------------
ALTER TABLE `live_streams` ADD COLUMN IF NOT EXISTS `livekit_room_name` VARCHAR(120) DEFAULT NULL;

SET FOREIGN_KEY_CHECKS = 1;
