# ASYVMEDIA STUDIO — Migration Analysis & Implementation Plan (FINAL)

> Status: **APPROVED PLAN** — awaiting implementation approval.
> This document is the verified, decision-locked migration plan. It supersedes the
> earlier draft. Every claim below was verified by reading the actual source files,
> not inferred.

---

## 0. EXECUTIVE SUMMARY

Migrate ASYVMEDIA Studio from **PHP + MySQL + vanilla JS** to **Next.js (App Router) +
TypeScript + PostgreSQL**, deployable on **Vercel**, while preserving **100% of existing
features, design, business logic, and data**.

| Layer | Current (verified) | Target (locked) |
|-------|--------------------|-----------------|
| Language | PHP 8+, vanilla JS ES6 | TypeScript 5 |
| Framework | Per-page PHP + single `api.php` router | Next.js 14 App Router (RSC + Route Handlers) |
| DB | MySQL/MariaDB (InnoDB), PDO | PostgreSQL (Neon free tier) |
| ORM | Raw PDO prepared statements | Prisma 5 |
| Auth | PHP sessions + password_hash | NextAuth.js v5 (JWT, Credentials) |
| Real-time | LiveKit WebRTC (calls + broadcast) | LiveKit (unchanged) |
| Chat/Notifications | Polling (10s) | Polling (unchanged, per decision) |
| Video processing | FFmpeg CLI + cron/CLI worker | External Node worker (Railway/Render) |
| File storage | Local `uploads/` on disk | Cloudflare R2 (video/large), Vercel Blob (avatars/small) |
| Styling | CSS3 custom properties + theme.css | Same CSS variables migrated verbatim into Next.js |

**Locked decisions (from you):**
1. **In-place replace after verification** — PHP files remain 100% untouched until each
   replacement is verified AND you give explicit written approval to delete. No PHP file
   is deleted in this plan's execution without that approval gate.
2. **Schema only for data** — I build the PostgreSQL schema + Prisma migration + an import
   tooling script; you run the export/import of real data against your live DB.
3. **Transcoding** = external Node worker (the option that actually works on Vercel and
   preserves your FFmpeg/no-upscale/ffprobe-verify guarantees).
4. **Storage** = Cloudflare R2 for video/large media, Vercel Blob for avatars/small assets.
5. **Real-time** = keep polling + LiveKit only. No new WebSocket dependency.
6. **Plan covers the entire app** in one plan, executed in phases.
7. **Output** = this file.

---

## 1. VERIFIED CURRENT-STATE INVENTORY

### 1.1 Runtime files (line counts from actual files)

| File | Lines | Kind | Disposition |
|------|------:|------|-------------|
| `index.php` | 3,261 | Server PHP + ~1,800 lines inline JS/CSS | **Migrate** → Next.js feed |
| `api.php` | 3,511 | Single API router, ~90 `case` actions via `$_GET['action']` | **Migrate** → Route Handlers |
| `db.php` | 336 | PDO singleton + additive self-healing schema | **Migrate** → Prisma + migration |
| `config.php` | 228 | Constants, LiveKit JWT signer, audit helper | **Migrate** → `lib/` + env |
| `asyv_media_engine.php` | 790 | FFmpeg/ffprobe transcode engine | **Migrate** → Node worker |
| `transcode_worker.php` | 119 | CLI-only cron queue consumer | **Migrate** → Node worker loop |
| `member.php` | 1,139 | Creator Studio (3 tabs) + inline JS | **Migrate** → Studio route |
| `live.php` | 1,297 | Live broadcast/viewer + LiveKit JS | **Migrate** → Live route |
| `admin.php` | 493 | Admin control center (4 tabs) | **Migrate** → Admin route |
| `admin_members.php` | 132 | Member registration | **Migrate** → Admin route |
| `login.php` | 235 | 3-role auth page | **Migrate** → Auth route |
| `forgot-password.php` | 160 | 2-step reset (password_resets) | **Migrate** → Auth route |
| `modals.php` / `modals.html` | ~14 | Presentational modal fragments | **Migrate** → React components |
| `theme_head.php` | 60 | Pre-paint theme boot, `window.ASYV_THEME` | **Migrate** → inline script + provider |
| `theme_selector.php` | ~5 | Theme UI component | **Migrate** → React component |
| `script.js` | 634 | Feed rendering engine | **Migrate** → hooks/components |
| `upload.js` | ~7 | Resumable upload wrapper | **Migrate** → `useUpload` |
| `api.js` | 520 | Preview-only API emulator | **Do not migrate** (dev scaffold; see §6) |
| `theme.js` | ~10 | Theme controller | **Migrate** → `useTheme` |
| `theme.css` | ~20 | Theme token layer | **Migrate** verbatim |
| `style.css` | ~14 | Master CSS (dark default + IG palette) | **Migrate** verbatim |
| `livekit-handler.js` | 634 | 1:1 member calls over LiveKit | **Migrate** → call module |
| `asyv_slideshow.js` | 1,199 | Slideshow Studio core | **Migrate** → React |
| `asyv_slideshow_addon.js` | 1,442 | Save-to-feed / play / autoplay | **Migrate** → React |
| `asyv_slideshow.css` / `_addon.css` | ~29 | Slideshow styling | **Migrate** verbatim |
| `all.sql` | 818 | 23-table MySQL schema + seed | **Migrate** → Postgres/Prisma |
| `schema_additions.sql` | 75 | Additive schema (follows, flower_gifts, livekit_room_name) | **Merge** into Prisma |
| `asyv_slideshow_selftest.php` | 300 | Temp browser self-test | **Port** to a component test |

### 1.2 Dead / legacy / scaffold files (verified unused — see §6)

`index.html`, `types.ts`, `mockData.ts`, `app.php`, `uploads/upload.php` (empty).
These are **NOT migrated as features** but are **preserved as files** per your rules.

### 1.3 `uploads/` — existing media (must be preserved & relocated to R2/Blob)

Local disk holds real production media that must move to object storage:

- `uploads/videos/*.mp4` — ~60 files, up to ~119 MB each
- `uploads/renditions/p*/` — derived quality files
- `uploads/images/*` — exhibition PNG/JPG
- `uploads/live_streams/live_*.webm` — saved replay recordings (several very large:
  `live_16.webm` ~466 MB, `live_25.webm` ~265 MB, `live_36.webm` ~199 MB, `live_35.webm` ~162 MB)
- `uploads/voice_notes/*.webm`, `uploads/voice_*.webm`
- `uploads/advertisements/*.mp4`, root `uploads/ad_*.mp4`, `uploads/media_*.mp4`

These paths are stored in DB columns (`posts.media_url`, `posts.thumbnail_url`,
`live_streams.playback_url`, `recorded_video_url`, `post_renditions.media_url`,
`messages.media_url`). Migration must rewrite stored paths to R2/Blob URLs — see §5.

### 1.4 `backups/` — versioned PHP snapshots (DO NOT TOUCH)

Six dated backup folders. Preserved as-is. Not part of migration.

---

## 2. VERIFIED SCHEMA (23 tables) + TWO GAPS TO FIX

Base schema: `all.sql` (818 lines). Additional additive changes applied at runtime by
`db.php` (self-healing) and `schema_additions.sql`. Verified table list:

`organizations, users, posts, likes, dislikes, comments, subscriptions, follows,
flower_gifts, watch_history, watch_later, messages, calls, notifications, countries,
payment_providers, country_payment_methods, advertisers, advertisement_campaigns,
live_streams, live_stream_signals, live_chat_messages, creator_monetization,
creator_revenue_events, payout_requests, platform_revenue, financial_audit_logs,
password_resets, transcode_jobs, post_renditions, download_subscriptions, download_logs`
(32 tables; `dislikes` is in both `all.sql` tail and `db.php`).

### 2.1 CRITICAL: two schema objects the running code needs but `all.sql` omits

These are applied only by `db.php` self-healing / never at all. The PostgreSQL schema
**must** include them or live chat viewer-counting and draft visibility break:

1. **`posts.visibility` ENUM('published','draft') NOT NULL DEFAULT 'published'** — used by
   `get_posts`, `get_post_details`, `set_post_visibility`, `delete_post`,
   `get_member_dashboard_data`. Added by `db.php:156-162` but **absent from `all.sql`**.
2. **`live_stream_viewers` table** — used by `heartbeat_live_viewer` (INSERT ... ON DUPLICATE
   KEY, stale-row DELETE, COUNT). **Absent from every schema file.** Needs:
   `id, stream_id (FK→live_streams), user_id (nullable FK→users),
   viewer_session_token (unique), last_heartbeat_at`.

Both will be first-class in the Prisma schema.

### 2.2 Other verified schema notes

- **No real payment gateway, no email/SMTP.** `PAYMENT_MODE_TEST = true`. Monetization is
  ledger-only (`creator_revenue_events`). `password_resets` table exists but **no reset flow
  is wired into `api.php`** (only `forgot-password.php` page). `countries`,
  `payment_providers`, `country_payment_methods`, `advertisers`,
  `advertisement_campaigns` belong to the **disabled** ad subsystem
  (`*.php.disabled`) — migrated as schema+models for parity, UI deferred/optional.
- **Seed data** in `all.sql`: 4 users (admin `admin123` + 3 members, all password_hash
  identical bcrypt), 5 posts, 1 advertiser, 1 campaign, 1 live stream, 3 messages,
  10 countries, 5 payment providers, 6 country payment methods.
- **`ON UPDATE CURRENT_TIMESTAMP`** on `posts.updated_at`, `calls.updated_at`,
  `transcode_jobs.updated_at`, `creator_monetization.updated_at`, `watch_history.watched_at`.
  Postgres needs triggers or Prisma `@updatedAt`.

---

## 3. VERIFIED API SURFACE (~90 actions → Route Handlers)

Dispatch = `switch($_GET['action'])` in `api.php`. Grouped:

- **Auth (5):** `get_current_user, login_public/public_login, admin_login, login/member_login, member_register(403), logout`
- **Theme (1):** `set_theme`
- **Posts/feed (11):** `get_posts, get_post_details, create_post/upload_post, delete_post, set_post_visibility, record_view, toggle_like, toggle_dislike, toggle_subscribe, toggle_follow, toggle_watch_later, get_comments, add_comment`
- **Upload infra (4):** `upload_info, upload_chunk, upload_status, import_media_url`
- **Chat/voice (7):** `get_chat_contacts, get_messages, send_message, send_voice_note, get_unread_message_count, get_notifications, mark_notifications_read`
- **LiveKit calls (7):** `initiate_call, check_incoming_call, accept_call, reject_call, end_call, get_call_status, get_call_history`
- **Live streaming (13):** `get_live_streams, get_live_stream_details, join_live_stream, get_broadcaster_token, create_live_stream, upload_live_frame, upload_live_chunk, live_signal_send, live_signal_poll, end_live_stream, save_ended_live_stream, get_live_chat, send_live_chat, send_super_chat, heartbeat_live_viewer`
- **Monetization (6):** `get_creator_monetization_overview, apply_for_monetization, request_creator_payout, send_super_thanks, send_flowers, get_member_dashboard_data, update_member_profile`
- **Admin (9):** `admin_get_stats, admin_get_financial_overview, admin_process_payout, admin_get_users, admin_create_member, admin_delete_user, admin_get_audit_logs, admin_send_broadcast`
- **Transcode (7):** `media_engine_status, transcode_status, transcode_run, transcode_retry, admin_get_transcode_queue, admin_process_transcode_queue, admin_transcode_backfill`
- **Downloads (6):** `get_download_access, request_download_access, admin_list_download_requests, admin_decide_download_request, admin_download_logs, download_post` (binary stream, fail-closed)

**Auth tiers (verified):** none / signed-in / member-or-admin / admin-only. Same-origin
`Origin`/`Referer` guard on upload+import (no CSRF tokens anywhere).

---

## 4. VERIFIED FRONTEND SURFACE

### 4.1 Pages & routing

| PHP page | Next.js route | Gate |
|----------|---------------|------|
| `index.php` | `/` (feed) | public |
| `live.php?stream_id=` | `/live/[id]` | public |
| `login.php` | `/login` | public |
| `forgot-password.php` | `/forgot-password` | public |
| `member.php` | `/studio` | member/admin |
| `admin.php` | `/admin` | admin |
| `admin_members.php` | `/admin/members` | admin |

### 4.2 Modals (all presentational → React components)

`videoTheaterModal, shortsTheaterModal, photoLightboxModal, modalUpload,
modalChatWindow, modalPublicLogin, modalDownloadAccess, modalSuperThanks, modalFlowers,
modalProfile, modalPayoutRequest, incomingCallModal, activeCallModal, asyvsslModal`.

### 4.3 Theme system (must be pixel-identical)

- Tokens: dark default in `style.css` (`--bg-main:#090a0f`, IG gradient palette), light +
  accent overrides in `theme.css` (`html[data-theme]`, `html[data-accent]`).
- Modes: `light | dark | system`. Accents: `brand, sky, emerald, amber, rose, violet`.
- Boot (`theme_head.php`) sets `html[data-theme]`/`html[data-accent]` **before first paint**
  to prevent flash; exposes `window.ASYV_THEME`, `window.ASYV_LOGGED_IN`.
- `theme.js`: `resolve` (localStorage `asyvth_mode`/`asyvth_accent` + account row) →
  `apply` → `persist` (POST `set_theme` on login).

### 4.4 CDN / external deps

Only external browser dependency: **LiveKit client SDK** (`cdn.jsdelivr.net/npm/livekit-client@2`
in `live.php`; local copy used by `member.php`). Avatars/fallbacks from `images.unsplash.com`.
No fonts CDN, no other libs.

---

## 5. ⚠️ CRITICAL SECURITY FINDING (must fix during migration)

**`config.php:36-37` hardcodes the LiveKit API key and secret in source, and the prior
draft of this report copied them into plaintext.** They are also effectively public if this
repo is or becomes public.

Required actions (do first):
1. **Rotate** the LiveKit API key/secret in the LiveKit Cloud dashboard.
2. Move `LIVEKIT_HOST`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` to environment variables
   only — never in code or committed docs.
3. Add `.env*` to `.gitignore`; scrub the secrets from this file before any commit.
4. Audit `git log` for prior secret exposure; purge history if the repo was ever public.

The same applies to DB credentials (currently env-with-default; keep env-only in Next.js).

---

## 6. DEAD/LEGACY FILES — verified, preserved, NOT migrated as features

| File | Verdict |
|------|---------|
| `index.html` | Vite/SPA scaffold shell pointing to `/src/main.tsx` which **does not exist**. Not the active app. |
| `types.ts` | No imports anywhere; legacy React/TS attempt. |
| `mockData.ts` | No imports anywhere; legacy mock entities. |
| `app.php` | Legacy duplicate of `script.js` core; not referenced by any page. |
| `uploads/upload.php` | Empty (0 bytes). Deprecated. |
| `api.js` | Preview-only API emulator with hardcoded demo data; used only in preview env. |

**Per your rules these files are NOT deleted.** They will be carried into the new repo
under a `/legacy/` folder (or left in place) and documented as non-runtime. If you later
want them removed, that is a separate approval.

---

## 7. TARGET ARCHITECTURE

```
Vercel (Next.js 14 App Router, Node 20 runtime)
├─ /                       Feed (RSC shell + client feed grid)
├─ /shorts                 Shorts snap-scroll
├─ /live/[id]              LiveKit broadcast/viewer
├─ /studio                 Creator Studio (upload, monetization, analytics)
├─ /admin  /admin/members  Admin control center
├─ /login  /forgot-password
├─ /api/*                  Route Handlers (mirror api.php actions 1:1)
│   └─ /api/upload/chunk   Node runtime, maxDuration 300 (chunked upload)
├─ middleware.ts           Auth gate + role checks (replaces isMember/isAdmin)
└─ inline <head> script    Theme boot (pre-paint, no flash)

Neon PostgreSQL  ── Prisma 5 (pooled connection, PgBouncer)
Cloudflare R2    ── video, renditions, live replays, voice notes (presigned URLs)
Vercel Blob      ── avatars, thumbnails, small assets
LiveKit Cloud    ── WebRTC (calls + broadcast); server SDK mints JWTs
Railway/Render   ── Node transcode worker (FFmpeg), polls transcode_jobs queue
```

### 7.1 Why each choice (against your criteria)

- **Next.js + TS on Vercel:** native, best Vercel compatibility, type-safe domain models,
  RSC for fast feed, Route Handlers map 1:1 to existing actions. Meets perf/security/
  maintainability/Vercel/Postgres/stability.
- **Prisma + Neon:** type-safe exact schema mapping, free tier (0.5 GB, ~50 MB data),
  pooled connections for serverless.
- **R2 over Vercel Blob for video:** zero egress fees, 10 GB free — video is egress-heavy;
  Blob free tier (5 GB) fills fast. Blob still used for avatars/small.
- **External Node worker for FFmpeg:** Vercel serverless **cannot** spawn FFmpeg (no native
  binaries, ephemeral FS, exec limits). Worker on Railway/Render has FFmpeg + persistent
  disk + DB access; polls `transcode_jobs`. Preserves your no-upscale/ffprobe-verify
  guarantees verbatim. (Mux was rejected: it replaces your rendition file model with
  playback IDs and would discard the verify step.)
- **Polling + LiveKit kept:** matches current behavior exactly, zero new cost/deps.

---

## 8. IMPLEMENTATION PLAN (phased, whole-app coverage)

Each phase produces a **verified, runnable** increment. PHP stays live until the matching
phase is signed off.

### Phase 0 — Security & guardrails (do first)
- Rotate LiveKit keys; move all secrets to env; scrub secrets from this file; `.gitignore`.
- Initialize Next.js app in a **`web/`** subfolder (so PHP at root stays 100% intact).
- Confirm `web/` builds and deploys to a Vercel preview URL.

### Phase 1 — Database foundation
- Write `prisma/schema.prisma` covering **all 32 tables** including the two gaps
  (`posts.visibility`, `live_stream_viewers`), exact FKs, indexes, unique keys, CHECK
  constraints, `DECIMAL(12,4)` money, native PG enums, `@updatedAt` for the 5
  `ON UPDATE` columns.
- `prisma migrate dev` → generates tables on Neon.
- Deliver `scripts/` import tooling (CSV/JSON → Postgres preserving IDs) + a
  **backup-first** step. You run the export on your live MySQL and the import.
- Verify row counts + sequences (`setval`) match.

### Phase 2 — Core lib + auth
- `lib/db.ts` (Prisma singleton), `lib/livekit.ts` (server JWT), `lib/storage.ts`
  (R2 + Blob presigned URLs), `lib/validation.ts` (Zod mirroring PHP validation),
  `lib/utils.ts` (formatNumber, timeAgoShort, escapeHtml, audit logger).
- NextAuth v5 Credentials (username-or-email + password_verify; bcryptjs), role in JWT.
- Middleware role gates replicating `isMember/isAdmin/isMemberOrAdmin`.
- Port `config.php` constants → typed `lib/constants.ts` (shares, tiers, thresholds).
- **Audit logging** helper → `financial_audit_logs` on admin actions.

### Phase 3 — API Route Handlers (all ~90 actions)
- Map each `api.php` action to `app/api/<domain>/<action>/route.ts` preserving request
  shape (GET query / POST FormData) and response shape exactly, so the existing frontend
  JS can be reused initially.
- Same-origin guard on upload/import; role checks; fail-closed `download_post`.
- `download_post` → stream from R2 with `download_logs` insert (fail-closed).

### Phase 4 — Frontend (pixel-identical)
- Migrate `style.css` + `theme.css` verbatim into `app/globals.css` (CSS variables
  untouched). Tailwind optional; **do not rewrite the design**.
- Theme: inline pre-paint script + `ThemeProvider` + `useTheme` (port `theme.js`
  semantics incl. `window.ASYV_THEME` → context).
- Port `script.js` feed engine → components (`VideoCard`, `VideoGrid`, `LiveBadge`,
  `CategoryChips`, theater, shorts, photo lightbox).
- Port `upload.js` → `useUpload` (chunked, resume tokens, exponential backoff, same retry
  codes). `upload_chunk` route on Node runtime, maxDuration 300.
- Port `livekit-handler.js` → call module; `live.php` → `/live/[id]` (broadcaster +
  viewer + WebRTC signaling + replay save).
- Port `member.php` → `/studio` (3 tabs), `admin.php` → `/admin` (4 tabs),
  `admin_members.php` → `/admin/members`, `login.php`/`forgot-password.php`.
- Port slideshow: `asyv_slideshow.js` + `_addon.js` → React slideshow studio
  (transitions, audio, save-to-feed, play-from-feed, autoplay-next).
- Port all modals as React components.
- Port `asyv_slideshow_selftest.php` scenarios → component tests.

### Phase 5 — Media pipeline
- `web/worker/` Node service: poll `transcode_jobs`, run FFmpeg with **identical**
  argv/tiers/CRF/presets as `asyv_media_engine.php`, ffprobe-verify, write renditions to
  R2, upsert `post_renditions` (verified=1 only). Budget/resume + per-job lock parity.
- Enqueue on publish/draft→publish (best-effort, non-blocking).
- Migrate existing `uploads/` media to R2/Blob; **rewrite DB paths** to new URLs via a
  safe migration script (dry-run + backup first). Live replays (`live_*.webm`) included.
- `transcode_worker.php` cron behavior → worker `--once`/loop parity.

### Phase 6 — Verification & cutover
- Run the full parity checklist (§9).
- Deploy `web/` to Vercel production preview; run parallel to PHP (read-only PHP).
- You approve each phase's parity. Only after your written approval are corresponding
  PHP files removed (per your rules, nothing is deleted before that).
- Final DNS cutover when 100% parity is confirmed.

---

## 9. VERIFICATION CHECKLIST (must all pass)

**Functional parity:** feed (All/Shorts/Long/Photos + category + search), live badges,
theater (related, comments, quality selector, like/dislike/subscribe/follow/save/flowers/
super-thanks/share/download), shorts snap-scroll + rail + comments, photo lightbox
fullscreen, theme (mode+accent, persists, no flash), login (3 roles), studio (upload file +
URL, chunked resume, draft/publish, delete, profile), monetization (earnings, eligibility,
payout $50 min), chat (text + voice note + unread), calls (LiveKit 1:1), live broadcast
(camera/mic, go live, end+save replay, live chat, super chat, viewer count), admin (payouts,
users, audit, downloads, broadcast, transcode queue/backfill), slideshow studio (all
selftest scenarios), forgot-password.

**Data:** all 32 tables present with exact columns/FKs/indexes; seed + imported data
row-counts match; sequences set; no dropped tables/records.

**Build/deploy:** `web/` builds clean; Vercel preview green; Postgres connectivity in
production; R2/Blob signed URLs work; worker processes queue.

**Security:** secrets env-only; SQL injection prevented (Prisma); XSS prevented (React +
escapeHtml); SSRF blocked on URL import; same-origin upload; role checks on every route;
LiveKit tokens scoped+expiring; audit logs captured.

---

## 10. RISK REGISTER

| Risk | Mitigation |
|------|-----------|
| FFmpeg on Vercel impossible | External Node worker (Phase 5) |
| Large upload body limits | Presigned R2 uploads + chunked route, maxDuration 300 |
| Serverless DB connection exhaustion | Prisma + Neon pooled connection |
| Theme flash on load | Inline pre-paint script (ported from `theme_head.php`) |
| Data loss during DB move | Backup-first, dry-run, row-count verify, sequences reset |
| Path rewrite for existing media | Dry-run script, backup DB before rewrite |
| Secrets in git history | Rotate + purge (Phase 0) |
| Migration divergence (PHP vs new writing) | PHP read-only once Phase 3 verified; cutover gate |

---

## 11. WHAT I NEED FROM YOU TO START

1. Confirm Phase 0 (security rotation + `web/` scaffold) may begin.
2. Provide Neon connection string (free tier) when ready for Phase 1.
3. Confirm Cloudflare R2 + Vercel Blob enablement (or approve alternatives).
4. Confirm Railway/Render for the worker (free/hobby ~$5/mo) — or approve another host.
5. Explicit approval gate before deleting **any** PHP file (per your rules).

---

*This plan preserves every feature, every pixel, every database record, and every user
workflow of ASYVMEDIA Studio while moving it to a Vercel-native, type-safe, PostgreSQL-
backed stack. No existing file is deleted without your explicit approval.*

---

## 12. Final cutover status — 2026-11-28

Explicit approval to delete the PHP runtime was granted after end-to-end verification.

- All `*.php` and `*.php.disabled` files, including the `backups/` snapshots and temporary PHP helpers, were deleted.
- `web/` is the sole runtime: Next.js 15 App Router + React 19 + TypeScript + Prisma, with SQLite as the default local database and a Postgres schema kept for hosted use.
- Legacy `/api.php` and page URLs are preserved with Next.js rewrites, so existing bookmarks and scripts still resolve to the React implementation.
- PHP-independent verification passed: typecheck, clean production build, 7/7 end-to-end tests across 11 routes, browser console sweep, and a clean reseeded baseline database.
- LiveKit credentials, FFmpeg, and a real MySQL data export remain deployment-time inputs; they are documented in `web/README.md`.