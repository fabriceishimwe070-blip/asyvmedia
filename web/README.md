# ASYVMEDIA Studio — JavaScript/React implementation

This folder contains the complete JavaScript replacement for the original PHP application at the repository root. It is a Next.js 15 (App Router) + React 19 + TypeScript app with a Node API, Prisma data layer, DB-backed sessions, a Node FFmpeg worker, and the original stylesheets reused verbatim.

The retired PHP runtime files were removed after verification. `web/` is now the only runtime. Legacy `/api.php` and page URLs are rewritten to the matching Next.js routes so old bookmarks keep working.

---

## 1. Requirements

- Node.js 20.19+ (Node 22 LTS recommended)
- npm 10+ (npm 11 requires one-time install-script approval, see below)
- SQLite (included with Node/Prisma) for the default local database
- Optional: PostgreSQL for hosted deployments
- Optional: `ffmpeg` / `ffprobe` on `PATH` for multi-quality transcoding
- Live broadcasting uses sequential local WebM chunk uploads; no third-party realtime service is required

## 2. Install and run

```powershell
cd web
npm install
```

If npm blocks dependency install scripts (npm 11):

```powershell
npm install-scripts approve @prisma/client@6.19.3 prisma@6.19.3 @prisma/engines@6.19.3 esbuild@0.28.2
npm rebuild
```

Configure and initialise the database:

```powershell
Copy-Item .env.example .env
npx prisma generate
npm run db:push
npm run db:seed
npm run dev
```

Open <http://localhost:3000>.

Production build:

```powershell
npm run build
npm run start
```

## 3. Environment variables

All secrets live in `web/.env`; none are hardcoded in source.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `file:./dev.db` | Prisma connection string. SQLite locally; Supabase Postgres pooler URL in production. |
| `DIRECT_URL` | unset | Supabase direct (non-pooled) Postgres URL used by Prisma migrations. |
| `DB_PROVIDER` | inferred | Optional `sqlite` / `postgresql` override for portable raw SQL placeholders. |
| `NEXT_PUBLIC_SUPABASE_URL` | unset | Supabase project URL for optional public REST reads. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | unset | Public anon key for optional REST reads. Never store a service-role key here. |
| `SUPABASE_STORAGE_BUCKET` | unset | Optional bucket name if media is later moved to Supabase Storage. |
| `AUTH_SECRET` | placeholder | Set to a long random value in production. |
| `UPLOAD_ROOT` | `../uploads` | Existing media directory at the repository root. Never delete it. |
| `CHUNK_DIR` | `../.chunks` | Temporary resumable-upload pieces (outside the public tree). |
| `FFMPEG_BIN` | empty | Optional explicit path to `ffmpeg`; auto-detected when blank. |
| `FFPROBE_BIN` | empty | Optional explicit path to `ffprobe`; auto-detected when blank. |
| `ALLOW_DEMO_LOGINS` | unset | Set to `1` only in local/demo environments to enable shared demo passwords and recovery-code responses. Never enable in production. |
| `NEXT_PUBLIC_SHOW_DEMO_LOGINS` | unset | Set to `1` only if the login screen should display demo credential hints. Keep `0` in production. |
| `DISABLE_LEGACY_PASSWORD` | unset | Set to `1` to disable the original shared development password `123456`. |

## 4. Database setup

### SQLite (default)

`npm run db:push` creates `web/prisma/dev.db` from `prisma/schema.prisma`. The schema mirrors every table in `all.sql` plus `sessions`, `live_stream_viewers`, rendition/download/audit tables and the columns added by `db.php`'s self-healing logic.

`npm run db:seed` loads the original baseline accounts, productions, countries, payment methods, advertiser/campaign, live stream and messages. With `ALLOW_DEMO_LOGINS=1`, demo credentials are `admin123 / 123456` (admin) and the seeded member accounts from `all.sql` with `123456`.

### Supabase PostgreSQL (primary database)

1. In `web/.env`, set `DATABASE_URL` to the Supabase **pooler** connection string and `DIRECT_URL` to the Supabase **direct** connection string. Never put either in source control.
2. Run `npm run db:sql:supabase` to regenerate `prisma/supabase-schema.sql` if the model changed.
3. In the Supabase SQL Editor, run, in order:
   1. `prisma/supabase-schema.sql`
   2. `prisma/supabase-rls.sql`
   3. `prisma/supabase-sequences.sql` after seeding/importing rows with explicit IDs.
4. Run `npm run db:use:postgres`, then `npm run db:generate` and `npm run db:push`.
5. Seed or import data with `npm run db:seed` / `npm run db:import`, re-run `prisma/supabase-sequences.sql`, and verify with `npm run db:verify`.
6. `npm run typecheck`, `npm run build`, and `npm test` with `BASE_URL` pointing at the running app.

`prisma/schema.postgres.prisma` intentionally matches the SQLite schema field-for-field, including `Int` identifiers, so application and API types do not change. The server accesses the database through the server-only Prisma connection (`DATABASE_URL`), not through the anon REST key. RLS is enabled on every table; anon/authenticated clients get read-only access to published posts, live streams, reference data and the safe `app_public_users` view. No write policies are granted to the public roles.

### Importing real legacy data

Export the live MySQL database to a SQL file first (keep a backup), then:

```powershell
npm run db:import -- --file ../all.sql --dry-run
npm run db:import -- --file ../production.sql
npm run db:verify
```

The importer preserves explicit primary keys, maps MySQL date expressions and converts `BIGINT`/`BOOLEAN` columns according to the Prisma schema. Already-existing rows are skipped rather than overwritten. Add `--truncate` only if you intentionally want to replace the target tables, and `--tables=users,posts` to limit the import.

## 5. Running the transcode worker

When FFmpeg is installed, quality renditions are generated automatically when a video is published. To process queued jobs manually:

```powershell
npm run worker:once
npm run worker
```

Without FFmpeg, jobs are parked as `awaiting_ffmpeg`; no fake renditions are created. Run the worker after installing FFmpeg to finish them.

## 6. Routes

| Route | Replaces | Purpose |
| --- | --- | --- |
| `/` | `index.php` | Public feed, shorts, theater, categories, search, modals. |
| `/login` | `login.php` | Public/member/admin sign-in and registration. |
| `/forgot-password` | `forgot-password.php` | 6-digit recovery-code flow. |
| `/studio` | `member.php` | Creator Studio: upload, drafts, profile, monetization, payouts, analytics. |
| `/admin` | `admin.php` | Admin dashboard, finance, payouts, audit, transcode queue. |
| `/admin/members` | `admin_members.php` | Member management. |
| `/live` and `/live/[id]` | `live.php` | Broadcast, viewer, chat, super chat, replay. |
| `/api?action=…` (also `/api.php?action=…`) | `api.php?action=…` | All 90+ legacy actions, with the same names and response shapes. |
| `/media/…` and `/uploads/…` | `/uploads/…` | Existing media files with HTTP Range support. |

Legacy page URLs such as `/index.php`, `/login.php`, `/member.php`, `/admin.php`, `/admin_members.php`, `/forgot-password.php`, and `/live.php` are rewritten to their React routes.

## 7. What was preserved

- All original pages, portals, tabs, buttons, forms, modals and navigation items.
- Original CSS files and selectors, theme system (`asyvth_mode`, `asyvth_accent`), accents and responsive layouts.
- All database tables, columns and relationships; existing uploads directory and filenames.
- Legacy action names, form field names, upload chunk protocol and resume keys (`asyv_up:<name>|<size>|<lastModified>`).
- Roles and workflows: public viewer, media member, administrator.
- Feed, theater, shorts, photography exhibitions, comments, likes/dislikes, follows/subscriptions, watch later, notifications, member chat, voice notes.
- Creator Studio publishing, drafts, deletion, profile/monetization/payouts/analytics, resumable uploads and URL import.
- Live broadcasting through local WebM chunk uploads, viewer polling, chat, highlights, viewers/heartbeat and replay.
- Text chat, voice notes, slideshow studio/add-on, autoplay-next keys, admin finance/download requests/audit log and transcode management. Voice/video call controls were removed.

## 8. Improvements over the PHP implementation

- Secrets moved out of source into environment variables; no realtime-service credentials are required.
- Sessions are DB-backed with `httpOnly`, `SameSite=Lax` cookies and expiry, replacing PHP session files.
- Passwords use bcrypt; the legacy shared password remains only for parity and can be disabled.
- Every action is centralised in a typed dispatch table with consistent JSON errors and HTTP status codes.
- Uploads are resumable with ordered-chunk validation, same-origin checks, XML/HTML rejection and size limits.
- Downloads are access-checked and logged before streaming, with support for verified quality renditions.
- Media routes support HTTP Range requests and path traversal protection.
- Prisma schema and import tooling give reproducible database setup and real data migration.
- React components replace inline HTML string generation; no `innerHTML` injection from user content.
- FFmpeg transcode logic moved to an explicit worker with verification and no invented renditions.
- Toast feedback replaces blocking `alert()` calls; keyboard/Escape handling for modals.

## 9. Verification

```powershell
npm run typecheck
npm run build
npm run db:verify
```

End-to-end smoke tests can be run against a live server:

```powershell
$env:BASE_URL = 'http://localhost:3000'
node --env-file=.env --test tests/*.test.mjs
```

If port 3000 is occupied, start the app with `$env:PORT = '3001'; npm run dev` and set `BASE_URL` to `http://localhost:3001`.

## 10. Known operational requirements

- Live broadcasting needs camera/microphone permission and a browser that supports `MediaRecorder`; viewers need `MediaSource` for seamless playback (a buffered fallback is provided).
- Highest-quality renditions need FFmpeg; otherwise the UI shows the honest `awaiting_ffmpeg` status.
- Real production data must be imported from a MySQL dump; the seed contains only the original baseline data.
- PHP runtime files were retired and deleted after explicit approval; the legacy URLs above remain supported by Next.js rewrites.
