# ASYVMEDIA Migration — Locked Decisions & Progress

## User's non-negotiable rules (from master instructions)
- PRESERVE everything. Migrate implementation, not the project.
- Do NOT delete any file/folder/feature/design/data without explicit approval.
- No PHP, no Python in the target stack.
- PostgreSQL primary DB. Vercel hosting. Free-tier where possible.
- Replace PHP functionality with suitable alternatives; keep app recognizable & equivalent.

## Locked decisions (user answers)
1. END GOAL: final app runs with ZERO PHP executing, but looks & works IDENTICALLY.
   PHP files removed ONLY after each replacement is built, tested, verified working
   (never deleted upfront — that would break the running project).
2. Build location: new Next.js app in C:\xampp\htdocs\asyvmedia\web (subfolder).
   PHP keeps running at root until cutover.
3. First coding step: scaffold Next.js + TS in web/, move secrets to .env, verify build.
4. Data: Schema only — I build PG schema + import tooling; user loads real data.
5. Transcoding: external Node worker on Railway/Render (works on Vercel; preserves
   FFmpeg/no-upscale/ffprobe-verify guarantees). Mux rejected (changes data model).
6. Storage: Cloudflare R2 (video/large) + Vercel Blob (avatars/small).
7. Real-time: keep polling (10s) + LiveKit only. No new WebSocket deps.
8. Plan covers whole app, phased. Output = MIGRATION_REPORT.md.
9. "Do not change my project" = behavior/design parity, NOT file location (web/ is fine).

## Env verified
- Node v24.21.0, npm 11.19.0, git 2.52.0 — all present, ready to scaffold.

## Phase 0 first actions (once out of plan mode)
- Create web/ ; scaffold Next.js 14 App Router + TS + Tailwind + src-dir + eslint.
- .gitignore .env*; move LiveKit/DB creds to web/.env.example (NO real secrets).
- Verify `npm run build` succeeds and dev server boots. PHP at root untouched.
- DO NOT commit yet (secrets must be scrubbed from MIGRATION_REPORT.md + history first).

## CRITICAL SECURITY
- config.php:36-37 hardcodes LiveKit API key+secret in source. Prior report copied them.
- MUST: rotate keys, move to env only, scrub from report, .gitignore, purge git history.
- Do this FIRST (Phase 0). Flag to user before any commit.

## Verified schema gaps to fix in Prisma
- posts.visibility ENUM('published','draft') DEFAULT 'published' — used by api.php but
  absent from all.sql (only added by db.php self-heal).
- live_stream_viewers table — used by heartbeat_live_viewer, absent from ALL schema files.
  Cols: id, stream_id FK, user_id nullable FK, viewer_session_token unique, last_heartbeat_at.

## Dead/legacy files (verified unused) — PRESERVE, do not migrate as features
- index.html (Vite scaffold, no src/), types.ts, mockData.ts (no imports), app.php (dup of
  script.js), uploads/upload.php (empty), api.js (preview emulator).

## Existing media to relocate to R2/Blob + rewrite DB paths
- uploads/videos/*.mp4 (~60 files up to 119MB), uploads/images/*, uploads/live_streams/
  live_*.webm (some 150-466MB), uploads/voice_notes/*, uploads/renditions/p*/, ad/media mp4.
- DB columns: posts.media_url/thumbnail_url, live_streams.playback_url/recorded_video_url,
  post_renditions.media_url, messages.media_url.

## Phases
0 Security + web/ scaffold (Next.js in subfolder, PHP untouched)
1 Prisma schema (all 32 tables incl. 2 gaps) + Neon + import tooling
2 lib/ (db, livekit, storage, validation, utils, constants) + NextAuth + middleware
3 ~90 API route handlers (map api.php 1:1, same shapes)
4 Frontend: CSS verbatim, theme (no flash), feed, theater, shorts, lightbox, studio,
  admin, login, live, slideshow, modals, upload hook
5 Media: Node transcode worker (R2), migrate uploads/, rewrite DB paths
6 Verify parity checklist + parallel deploy + approval-gated PHP removal + cutover

## Status
- [x] Inspection complete (all files read/verified via explore agents)
- [x] Plan written to MIGRATION_REPORT.md (decision-locked)
- [ ] Awaiting user approval to begin Phase 0