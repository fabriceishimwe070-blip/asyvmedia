-- Neon/Postgres bootstrap for ASYV Media (generated from prisma/schema.postgres.prisma)
-- Run this in Neon SQL Editor if you prefer creating tables manually.
-- Recommended app-side alternative (after filling web/.env): 
--   npm --prefix web run db:use:postgres
--   npm --prefix web run db:generate:postgres
--   npm --prefix web run db:push:postgres
-- CreateTable
CREATE TABLE "organizations" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tagline" TEXT,
    "logo_url" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "organization_id" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "username" TEXT,
    "email" TEXT,
    "password_hash" TEXT,
    "role" TEXT NOT NULL DEFAULT 'public',
    "avatar" TEXT NOT NULL DEFAULT 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200',
    "banner_url" TEXT NOT NULL DEFAULT 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1600',
    "bio" TEXT,
    "specialty" TEXT,
    "gear" TEXT,
    "subscribers_count" INTEGER NOT NULL DEFAULT 0,
    "followers_count" INTEGER NOT NULL DEFAULT 0,
    "watch_hours_total" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "shorts_views_total" BIGINT NOT NULL DEFAULT 0,
    "theme_mode" TEXT,
    "theme_accent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "posts" (
    "id" SERIAL NOT NULL,
    "organization_id" INTEGER NOT NULL DEFAULT 1,
    "user_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL DEFAULT 'General',
    "media_type" TEXT NOT NULL,
    "media_url" TEXT NOT NULL,
    "thumbnail_url" TEXT,
    "duration_seconds" INTEGER NOT NULL DEFAULT 0,
    "duration_formatted" TEXT DEFAULT '00:00',
    "views" BIGINT NOT NULL DEFAULT 0,
    "watch_time_seconds" BIGINT NOT NULL DEFAULT 0,
    "is_monetized" BOOLEAN NOT NULL DEFAULT true,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "visibility" TEXT NOT NULL DEFAULT 'published',
    "live_stream_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "likes" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "likes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dislikes" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dislikes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comments" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "comment_text" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" SERIAL NOT NULL,
    "subscriber_id" INTEGER NOT NULL,
    "creator_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follows" (
    "id" SERIAL NOT NULL,
    "follower_id" INTEGER NOT NULL,
    "following_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flower_gifts" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "creator_id" INTEGER NOT NULL,
    "sender_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flower_gifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "watch_history" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "post_id" INTEGER NOT NULL,
    "watched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watch_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "watch_later" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "post_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watch_later_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" SERIAL NOT NULL,
    "sender_id" INTEGER NOT NULL,
    "receiver_id" INTEGER NOT NULL,
    "message_type" TEXT NOT NULL DEFAULT 'text',
    "message_text" TEXT,
    "media_url" TEXT,
    "duration_seconds" INTEGER NOT NULL DEFAULT 0,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calls" (
    "id" SERIAL NOT NULL,
    "room_name" TEXT NOT NULL,
    "caller_id" INTEGER NOT NULL,
    "receiver_id" INTEGER NOT NULL,
    "call_type" TEXT NOT NULL DEFAULT 'video',
    "status" TEXT NOT NULL DEFAULT 'ringing',
    "started_at" TIMESTAMP(3),
    "ended_at" TIMESTAMP(3),
    "duration_seconds" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "calls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "sender_id" INTEGER,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "countries" (
    "id" SERIAL NOT NULL,
    "country_code" TEXT NOT NULL,
    "iso_alpha2" TEXT NOT NULL,
    "iso_alpha3" TEXT NOT NULL,
    "country_name" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL DEFAULT 'USD',
    "currency_name" TEXT NOT NULL DEFAULT 'US Dollar',
    "calling_code" TEXT NOT NULL DEFAULT '+1',
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "countries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_providers" (
    "id" SERIAL NOT NULL,
    "provider_code" TEXT NOT NULL,
    "provider_name" TEXT NOT NULL,
    "provider_type" TEXT NOT NULL DEFAULT 'card',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "country_payment_methods" (
    "id" SERIAL NOT NULL,
    "country_id" INTEGER NOT NULL,
    "provider_id" INTEGER NOT NULL,
    "method_code" TEXT NOT NULL,
    "method_label" TEXT NOT NULL,
    "icon_emoji" TEXT NOT NULL DEFAULT '≡ƒÆ│',
    "instructions" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "country_payment_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "advertisers" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "organization_id" INTEGER NOT NULL DEFAULT 1,
    "advertiser_type" TEXT NOT NULL DEFAULT 'business',
    "business_name" TEXT,
    "contact_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "country_id" INTEGER NOT NULL DEFAULT 1,
    "tax_or_registration_number" TEXT,
    "billing_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advertisers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "advertisement_campaigns" (
    "id" SERIAL NOT NULL,
    "campaign_uuid" TEXT NOT NULL,
    "advertiser_id" INTEGER NOT NULL,
    "organization_id" INTEGER NOT NULL DEFAULT 1,
    "product_name" TEXT NOT NULL,
    "campaign_title" TEXT NOT NULL,
    "campaign_description" TEXT NOT NULL,
    "destination_url" TEXT NOT NULL,
    "creative_type" TEXT NOT NULL DEFAULT 'image',
    "image_url" TEXT,
    "video_url" TEXT,
    "target_country_id" INTEGER NOT NULL DEFAULT 1,
    "target_category" TEXT NOT NULL DEFAULT 'All',
    "target_audience" TEXT NOT NULL DEFAULT 'General Audience',
    "placement" TEXT NOT NULL DEFAULT 'feed_banner',
    "duration_weeks" INTEGER NOT NULL DEFAULT 1,
    "weekly_rate" DECIMAL(65,30) NOT NULL DEFAULT 300,
    "total_amount" DECIMAL(65,30) NOT NULL DEFAULT 300,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "payment_method_code" TEXT,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "payment_status" TEXT NOT NULL DEFAULT 'pending',
    "approval_status" TEXT NOT NULL DEFAULT 'pending_review',
    "campaign_status" TEXT NOT NULL DEFAULT 'pending_payment',
    "admin_notes" TEXT,
    "impressions_count" BIGINT NOT NULL DEFAULT 0,
    "clicks_count" BIGINT NOT NULL DEFAULT 0,
    "renewal_count" INTEGER NOT NULL DEFAULT 0,
    "original_campaign_id" INTEGER,
    "last_renewal_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "advertisement_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_streams" (
    "id" SERIAL NOT NULL,
    "creator_id" INTEGER NOT NULL,
    "organization_id" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL DEFAULT 'Live',
    "stream_key" TEXT NOT NULL,
    "playback_url" TEXT,
    "thumbnail_url" TEXT,
    "camera_device_name" TEXT NOT NULL DEFAULT 'Default System Camera',
    "stream_source_type" TEXT NOT NULL DEFAULT 'webcam',
    "stream_status" TEXT NOT NULL DEFAULT 'live',
    "moderation_status" TEXT NOT NULL DEFAULT 'active',
    "viewer_count" INTEGER NOT NULL DEFAULT 0,
    "peak_viewers" INTEGER NOT NULL DEFAULT 0,
    "recorded_video_url" TEXT,
    "is_saved_public" BOOLEAN NOT NULL DEFAULT false,
    "livekit_room_name" TEXT,
    "started_at" TIMESTAMP(3),
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_streams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_stream_signals" (
    "id" SERIAL NOT NULL,
    "stream_id" INTEGER NOT NULL,
    "sender_role" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "signal_type" TEXT NOT NULL,
    "signal_data" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_stream_signals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_chat_messages" (
    "id" SERIAL NOT NULL,
    "stream_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "message_type" TEXT NOT NULL DEFAULT 'standard',
    "message_text" TEXT NOT NULL,
    "super_chat_amount" DECIMAL(65,30),
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "color_tier" TEXT,
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_stream_viewers" (
    "id" SERIAL NOT NULL,
    "stream_id" INTEGER NOT NULL,
    "user_id" INTEGER,
    "viewer_session_token" TEXT NOT NULL,
    "last_heartbeat_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_stream_viewers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_monetization" (
    "id" SERIAL NOT NULL,
    "creator_id" INTEGER NOT NULL,
    "organization_id" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'not_applied',
    "total_estimated_earnings" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "confirmed_earnings" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "pending_earnings" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "available_payout" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "total_paid_out" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_monetization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_revenue_events" (
    "id" SERIAL NOT NULL,
    "event_uuid" TEXT NOT NULL,
    "creator_id" INTEGER NOT NULL,
    "organization_id" INTEGER NOT NULL DEFAULT 1,
    "content_id" INTEGER,
    "content_type" TEXT NOT NULL DEFAULT 'long_video',
    "reference_transaction_id" TEXT,
    "gross_amount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "platform_share_percentage" DECIMAL(65,30) NOT NULL DEFAULT 30,
    "platform_share_amount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "creator_share_percentage" DECIMAL(65,30) NOT NULL DEFAULT 70,
    "creator_share_amount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "net_creator_amount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" TEXT NOT NULL DEFAULT 'confirmed',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_revenue_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_requests" (
    "id" SERIAL NOT NULL,
    "request_ref" TEXT NOT NULL,
    "creator_id" INTEGER NOT NULL,
    "payout_account_id" INTEGER,
    "amount" DECIMAL(65,30) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" TEXT NOT NULL DEFAULT 'requested',
    "processed_by_admin_id" INTEGER,
    "admin_notes" TEXT,
    "processed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_revenue" (
    "id" SERIAL NOT NULL,
    "organization_id" INTEGER NOT NULL DEFAULT 1,
    "revenue_source" TEXT NOT NULL DEFAULT 'advertisement',
    "source_reference_id" TEXT NOT NULL,
    "gross_amount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "platform_amount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "creator_payout_obligation" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "net_platform_profit" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_revenue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_audit_logs" (
    "id" SERIAL NOT NULL,
    "admin_id" INTEGER,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "previous_state" TEXT,
    "new_state" TEXT,
    "metadata_json" TEXT,
    "ip_address" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_resets" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_resets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transcode_jobs" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "user_id" INTEGER,
    "source_path" TEXT NOT NULL,
    "source_width" INTEGER NOT NULL DEFAULT 0,
    "source_height" INTEGER NOT NULL DEFAULT 0,
    "source_short_side" INTEGER NOT NULL DEFAULT 0,
    "source_duration_seconds" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "source_bitrate_kbps" INTEGER NOT NULL DEFAULT 0,
    "wanted_profiles" TEXT NOT NULL DEFAULT '',
    "done_profiles" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'queued',
    "progress_percent" INTEGER NOT NULL DEFAULT 0,
    "step_label" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "engine" TEXT,
    "error_message" TEXT,
    "spawn_key" TEXT NOT NULL DEFAULT '',
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "transcode_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "post_renditions" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "job_id" INTEGER,
    "profile" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "width" INTEGER NOT NULL DEFAULT 0,
    "height" INTEGER NOT NULL DEFAULT 0,
    "short_side" INTEGER NOT NULL DEFAULT 0,
    "bitrate_kbps" INTEGER NOT NULL DEFAULT 0,
    "duration_seconds" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "filesize_bytes" BIGINT NOT NULL DEFAULT 0,
    "media_url" TEXT NOT NULL,
    "codec" TEXT,
    "is_source" BOOLEAN NOT NULL DEFAULT false,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_renditions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "download_subscriptions" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "subscriber_name" TEXT NOT NULL,
    "subscriber_email" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "admin_note" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),
    "decided_by_admin_id" INTEGER,

    CONSTRAINT "download_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "download_logs" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "post_id" INTEGER NOT NULL,
    "rendition_id" INTEGER,
    "quality_label" TEXT NOT NULL DEFAULT 'Original',
    "file_name" TEXT NOT NULL DEFAULT '',
    "filesize_bytes" BIGINT NOT NULL DEFAULT 0,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "download_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "user_id" INTEGER NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- CreateIndex
CREATE INDEX "users_organization_id_idx" ON "users"("organization_id");

-- CreateIndex
CREATE INDEX "users_created_at_idx" ON "users"("created_at");

-- CreateIndex
CREATE INDEX "posts_user_id_idx" ON "posts"("user_id");

-- CreateIndex
CREATE INDEX "posts_media_type_idx" ON "posts"("media_type");

-- CreateIndex
CREATE INDEX "posts_category_idx" ON "posts"("category");

-- CreateIndex
CREATE INDEX "posts_visibility_idx" ON "posts"("visibility");

-- CreateIndex
CREATE INDEX "posts_created_at_idx" ON "posts"("created_at");

-- CreateIndex
CREATE INDEX "posts_views_idx" ON "posts"("views");

-- CreateIndex
CREATE INDEX "likes_user_id_idx" ON "likes"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "likes_post_id_user_id_key" ON "likes"("post_id", "user_id");

-- CreateIndex
CREATE INDEX "dislikes_user_id_idx" ON "dislikes"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "dislikes_post_id_user_id_key" ON "dislikes"("post_id", "user_id");

-- CreateIndex
CREATE INDEX "comments_post_id_idx" ON "comments"("post_id");

-- CreateIndex
CREATE INDEX "comments_user_id_idx" ON "comments"("user_id");

-- CreateIndex
CREATE INDEX "comments_created_at_idx" ON "comments"("created_at");

-- CreateIndex
CREATE INDEX "subscriptions_creator_id_idx" ON "subscriptions"("creator_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_subscriber_id_creator_id_key" ON "subscriptions"("subscriber_id", "creator_id");

-- CreateIndex
CREATE INDEX "follows_following_id_idx" ON "follows"("following_id");

-- CreateIndex
CREATE UNIQUE INDEX "follows_follower_id_following_id_key" ON "follows"("follower_id", "following_id");

-- CreateIndex
CREATE INDEX "flower_gifts_post_id_idx" ON "flower_gifts"("post_id");

-- CreateIndex
CREATE INDEX "flower_gifts_creator_id_idx" ON "flower_gifts"("creator_id");

-- CreateIndex
CREATE INDEX "flower_gifts_sender_id_idx" ON "flower_gifts"("sender_id");

-- CreateIndex
CREATE INDEX "watch_history_post_id_idx" ON "watch_history"("post_id");

-- CreateIndex
CREATE INDEX "watch_history_watched_at_idx" ON "watch_history"("watched_at");

-- CreateIndex
CREATE UNIQUE INDEX "watch_history_user_id_post_id_key" ON "watch_history"("user_id", "post_id");

-- CreateIndex
CREATE INDEX "watch_later_post_id_idx" ON "watch_later"("post_id");

-- CreateIndex
CREATE UNIQUE INDEX "watch_later_user_id_post_id_key" ON "watch_later"("user_id", "post_id");

-- CreateIndex
CREATE INDEX "messages_sender_id_idx" ON "messages"("sender_id");

-- CreateIndex
CREATE INDEX "messages_receiver_id_idx" ON "messages"("receiver_id");

-- CreateIndex
CREATE INDEX "messages_is_read_idx" ON "messages"("is_read");

-- CreateIndex
CREATE INDEX "messages_created_at_idx" ON "messages"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "calls_room_name_key" ON "calls"("room_name");

-- CreateIndex
CREATE INDEX "calls_caller_id_idx" ON "calls"("caller_id");

-- CreateIndex
CREATE INDEX "calls_receiver_id_idx" ON "calls"("receiver_id");

-- CreateIndex
CREATE INDEX "calls_status_idx" ON "calls"("status");

-- CreateIndex
CREATE INDEX "calls_created_at_idx" ON "calls"("created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_idx" ON "notifications"("user_id");

-- CreateIndex
CREATE INDEX "notifications_sender_id_idx" ON "notifications"("sender_id");

-- CreateIndex
CREATE INDEX "notifications_is_read_idx" ON "notifications"("is_read");

-- CreateIndex
CREATE INDEX "notifications_created_at_idx" ON "notifications"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "countries_country_code_key" ON "countries"("country_code");

-- CreateIndex
CREATE UNIQUE INDEX "countries_country_name_key" ON "countries"("country_name");

-- CreateIndex
CREATE UNIQUE INDEX "payment_providers_provider_code_key" ON "payment_providers"("provider_code");

-- CreateIndex
CREATE INDEX "country_payment_methods_country_id_idx" ON "country_payment_methods"("country_id");

-- CreateIndex
CREATE INDEX "country_payment_methods_provider_id_idx" ON "country_payment_methods"("provider_id");

-- CreateIndex
CREATE INDEX "advertisers_user_id_idx" ON "advertisers"("user_id");

-- CreateIndex
CREATE INDEX "advertisers_country_id_idx" ON "advertisers"("country_id");

-- CreateIndex
CREATE INDEX "advertisers_email_idx" ON "advertisers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "advertisement_campaigns_campaign_uuid_key" ON "advertisement_campaigns"("campaign_uuid");

-- CreateIndex
CREATE INDEX "advertisement_campaigns_advertiser_id_idx" ON "advertisement_campaigns"("advertiser_id");

-- CreateIndex
CREATE INDEX "advertisement_campaigns_campaign_status_idx" ON "advertisement_campaigns"("campaign_status");

-- CreateIndex
CREATE INDEX "advertisement_campaigns_approval_status_idx" ON "advertisement_campaigns"("approval_status");

-- CreateIndex
CREATE INDEX "advertisement_campaigns_start_date_end_date_idx" ON "advertisement_campaigns"("start_date", "end_date");

-- CreateIndex
CREATE INDEX "live_streams_creator_id_idx" ON "live_streams"("creator_id");

-- CreateIndex
CREATE INDEX "live_streams_stream_status_idx" ON "live_streams"("stream_status");

-- CreateIndex
CREATE INDEX "live_stream_signals_stream_id_idx" ON "live_stream_signals"("stream_id");

-- CreateIndex
CREATE INDEX "live_stream_signals_client_id_idx" ON "live_stream_signals"("client_id");

-- CreateIndex
CREATE INDEX "live_stream_signals_created_at_idx" ON "live_stream_signals"("created_at");

-- CreateIndex
CREATE INDEX "live_chat_messages_stream_id_idx" ON "live_chat_messages"("stream_id");

-- CreateIndex
CREATE INDEX "live_chat_messages_user_id_idx" ON "live_chat_messages"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "live_stream_viewers_viewer_session_token_key" ON "live_stream_viewers"("viewer_session_token");

-- CreateIndex
CREATE INDEX "live_stream_viewers_stream_id_idx" ON "live_stream_viewers"("stream_id");

-- CreateIndex
CREATE INDEX "live_stream_viewers_last_heartbeat_at_idx" ON "live_stream_viewers"("last_heartbeat_at");

-- CreateIndex
CREATE UNIQUE INDEX "creator_monetization_creator_id_key" ON "creator_monetization"("creator_id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_revenue_events_event_uuid_key" ON "creator_revenue_events"("event_uuid");

-- CreateIndex
CREATE INDEX "creator_revenue_events_creator_id_idx" ON "creator_revenue_events"("creator_id");

-- CreateIndex
CREATE INDEX "creator_revenue_events_status_idx" ON "creator_revenue_events"("status");

-- CreateIndex
CREATE UNIQUE INDEX "payout_requests_request_ref_key" ON "payout_requests"("request_ref");

-- CreateIndex
CREATE INDEX "payout_requests_creator_id_idx" ON "payout_requests"("creator_id");

-- CreateIndex
CREATE INDEX "payout_requests_status_idx" ON "payout_requests"("status");

-- CreateIndex
CREATE INDEX "platform_revenue_organization_id_idx" ON "platform_revenue"("organization_id");

-- CreateIndex
CREATE INDEX "platform_revenue_revenue_source_idx" ON "platform_revenue"("revenue_source");

-- CreateIndex
CREATE INDEX "financial_audit_logs_admin_id_idx" ON "financial_audit_logs"("admin_id");

-- CreateIndex
CREATE INDEX "financial_audit_logs_action_idx" ON "financial_audit_logs"("action");

-- CreateIndex
CREATE INDEX "password_resets_email_idx" ON "password_resets"("email");

-- CreateIndex
CREATE INDEX "password_resets_token_idx" ON "password_resets"("token");

-- CreateIndex
CREATE INDEX "transcode_jobs_post_id_idx" ON "transcode_jobs"("post_id");

-- CreateIndex
CREATE INDEX "transcode_jobs_status_idx" ON "transcode_jobs"("status");

-- CreateIndex
CREATE INDEX "transcode_jobs_created_at_idx" ON "transcode_jobs"("created_at");

-- CreateIndex
CREATE INDEX "post_renditions_post_id_idx" ON "post_renditions"("post_id");

-- CreateIndex
CREATE INDEX "post_renditions_job_id_idx" ON "post_renditions"("job_id");

-- CreateIndex
CREATE UNIQUE INDEX "post_renditions_post_id_profile_key" ON "post_renditions"("post_id", "profile");

-- CreateIndex
CREATE INDEX "download_subscriptions_status_idx" ON "download_subscriptions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "download_subscriptions_user_id_key" ON "download_subscriptions"("user_id");

-- CreateIndex
CREATE INDEX "download_logs_post_id_idx" ON "download_logs"("post_id");

-- CreateIndex
CREATE INDEX "download_logs_user_id_idx" ON "download_logs"("user_id");

-- CreateIndex
CREATE INDEX "download_logs_created_at_idx" ON "download_logs"("created_at");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

node.exe : ΓöîΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÉ
At line:1 char:1
+ & "C:\Program Files\nodejs/node.exe" "C:\Program Files\nodejs/node_mo ...
+ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : NotSpecified: (ΓöîΓöÇΓöÇΓöÇΓöÇ...ΓöÇΓöÇΓöÇΓöÇΓöÉ:String) [], RemoteException
    + FullyQualifiedErrorId : NativeCommandError
 
Γöé  Update available 6.12.0 -> 8.0.0-rc.43                 Γöé
Γöé                                                         Γöé
Γöé  This is a major update - please follow the guide at    Γöé
Γöé  https://pris.ly/d/major-version-upgrade                Γöé
Γöé                                                         Γöé
Γöé  Run the following to update                            Γöé
Γöé    npm i --save-dev prisma@latest                       Γöé
Γöé    npm i @prisma/client@latest                          Γöé
ΓööΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓö
ÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÿ

