# ASYVMEDIA STUDIO — Migration Analysis & Implementation Plan

## Executive Summary

This document provides a comprehensive analysis of the existing ASYVMEDIA Studio project and a detailed migration plan to modernize the technology stack while preserving **100% of existing functionality, design, data, and user experience**.

**Current Stack:** PHP 8+, MySQL, Vanilla JS ES6+, HTML5/CSS3, LiveKit WebRTC, FFmpeg
**Target Stack:** Next.js 14+ (App Router), TypeScript, PostgreSQL, Vercel, LiveKit, FFmpeg (via serverless functions or external worker)

---

## 1. CURRENT PROJECT ANALYSIS

### 1.1 Technology Inventory

| Layer | Current Technology | Files |
|-------|-------------------|-------|
| **Backend Language** | PHP 7.4+/8.0+ | 22 core .php files |
| **Database** | MySQL/MariaDB (InnoDB) | `all.sql` (818 lines), `schema_additions.sql` |
| **Database Access** | PDO Singleton (`db.php`) | Prepared statements, transactions |
| **Frontend Language** | Vanilla JavaScript ES6+ | `script.js` (634 lines), `app.php` (JS), inline JS |
| **Styling** | CSS3 with Custom Properties | `style.css` (693 lines), `theme.css`, inline styles |
| **Real-time** | LiveKit WebRTC (CDN) | `live.php`, `livekit-handler.js` |
| **Video Processing** | FFmpeg/FFprobe (CLI) | `asyv_media_engine.php` (790 lines) |
| **Authentication** | PHP Sessions + Password Hashing | `config.php`, `login.php`, `api.php` |
| **File Uploads** | Chunked/Resumable (custom) | `api.php` (upload_* actions) |
| **Templating** | PHP inline HTML | All .php pages |

### 1.2 Core Features Inventory

#### Public-Facing Features
- **Video Feed** — YouTube-style grid with 16:9 thumbnails, hover play overlay, LIVE badges
- **Shorts Feed** — Vertical scroll (9:16), TikTok/YouTube Shorts UX, interaction rail
- **Photography Exhibitions** — Square grid, lightbox with fullscreen support
- **Live Streaming** — WebRTC via LiveKit, real-time chat, Super Chats, viewer counts
- **Video Theater Modal** — 16:9 player, related sidebar, quality selector, comments
- **Search & Filtering** — Global search, category chips, view switching (All/Shorts/Long/Photos)
- **Theme System** — Light/Dark/System + 6 accent colors, persists to account + localStorage

#### Member Features (role: `member` / `admin`)
- **Creator Studio** — Upload (chunked, resumable, URL import), draft/publish, media management
- **Monetization Dashboard** — Earnings breakdown, eligibility meters, immutable revenue ledger
- **Payout Requests** — $50 minimum, admin approval, audit trail
- **Member Chat** — Instagram-style DM with voice notes, unread badges, real-time sync
- **Live Broadcasting** — Camera/mic selection, hardware constraints, local replay recording
- **Profile Management** — Bio, specialty, gear, avatar

#### Admin Features (role: `admin`)
- **Super-Control Center** — Payout processing, user management, financial audit logs
- **Download Access Control** — Subscription requests, approval/rejection, activity logs
- **Broadcast Announcements** — Global notifications to all users
- **Member Registration** — Create member accounts (self-registration disabled)

#### Technical Infrastructure
- **Resumable Uploads** — 8MB chunks, localStorage resume tokens, exponential backoff retry
- **Video Quality Engine** — FFmpeg transcoding (1080p/720p/480p/360p), ffprobe verification, no upscaling
- **Database Self-Healing** — Auto-migration on connection (live_streams, posts, users, themes)
- **Audit Logging** — Immutable financial_audit_logs with IP tracking
- **Security** — Parameterized queries, SSRF protection for URL imports, same-origin upload guard

### 1.3 Database Schema (23 Tables)

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `organizations` | Multi-org support | id, slug, name, currency |
| `users` | Auth + profiles | id, name, username, email, password_hash, role, avatar, subscribers_count, followers_count, theme_mode, theme_accent |
| `posts` | Videos/Shorts/Photos/Live Replays | id, user_id, title, media_type, media_url, duration, views, visibility, category |
| `likes` / `dislikes` | Engagement | post_id, user_id (unique) |
| `comments` | Threaded comments | post_id, user_id, comment_text |
| `subscriptions` / `follows` | Social graph | subscriber/creator, follower/following |
| `flower_gifts` | Free appreciation | post_id, creator_id, sender_id, quantity |
| `watch_history` / `watch_later` | User activity | user_id, post_id |
| `messages` | DM + voice notes | sender_id, receiver_id, message_type, media_url, duration |
| `calls` | LiveKit 1:1 calls | room_name, caller_id, receiver_id, status |
| `notifications` | System + social alerts | user_id, type, title, message, link |
| `live_streams` | Broadcast metadata | creator_id, stream_key, playback_url, camera_device_name, stream_source_type, stream_status, is_saved_public |
| `live_stream_signals` | WebRTC signaling | stream_id, sender_role, signal_type, signal_data |
| `live_chat_messages` | Live chat + Super Chats | stream_id, user_id, message_type, super_chat_amount |
| `creator_monetization` | Earnings balances | creator_id, status, confirmed_earnings, available_payout |
| `creator_revenue_events` | Immutable ledger | event_uuid, creator_id, content_type, gross_amount, shares, net_creator_amount |
| `payout_requests` | Withdrawal requests | creator_id, amount, status, payout_account_details |
| `platform_revenue` | Platform accounting | revenue_source, gross_amount, platform_amount |
| `financial_audit_logs` | Admin action trail | admin_id, action, target_type, target_id, previous/new state |
| `advertisers` / `advertisement_campaigns` | Ad system | business info, targeting, $300/week pricing |
| `countries` / `payment_providers` / `country_payment_methods` | Global payments | Multi-country, mobile money, cards, bank |
| `transcode_jobs` / `post_renditions` | Video quality pipeline | job status, profiles, verified renditions |
| `download_subscriptions` / `download_logs` | Gated downloads | user_id, status, admin_decision, file tracking |

---

## 2. MIGRATION STRATEGY

### 2.1 Guiding Principles

1. **Zero Data Loss** — All existing records, IDs, relationships preserved
2. **Zero Feature Loss** — Every button, modal, feed, and workflow replicated
3. **Zero Design Loss** — Pixel-perfect CSS migration, all animations preserved
4. **Incremental Migration** — Page-by-page, API-by-API, with feature flags
5. **Rollback Ready** — Original PHP files untouched until verified

### 2.2 Recommended Target Stack

| Layer | Technology | Rationale |
|-------|------------|-----------|
| **Framework** | Next.js 14+ (App Router) | Vercel-native, React Server Components, API Routes, Edge middleware |
| **Language** | TypeScript 5+ | Type safety for complex domain models (Post, User, Monetization, etc.) |
| **Database** | PostgreSQL (Neon / Supabase / Railway) | ACID, JSONB, Row Level Security, free tiers available |
| **ORM** | Prisma 5+ | Type-safe migrations, relation modeling, connection pooling |
| **Auth** | NextAuth.js v5 (Auth.js) | Session/JWT, OAuth ready, role-based, edge-compatible |
| **Real-time** | LiveKit (unchanged) | Server SDK for token generation, client SDK unchanged |
| **Video Processing** | FFmpeg via Railway/Render worker OR Mux/Cloudflare Stream | Vercel cannot run FFmpeg; external worker or managed transcoding |
| **File Storage** | Vercel Blob / Cloudflare R2 / Supabase Storage | S3-compatible, CDN, signed URLs |
| **Styling** | Tailwind CSS + CSS Variables | Preserve existing design system, migrate CSS custom properties |
| **State** | React Query (TanStack Query) + Zustand | Server state, optimistic updates, modal management |
| **Forms** | React Hook Form + Zod | Type-safe validation matching PHP logic |
| **Deployment** | Vercel (Hobby/Pro) | Native Next.js, Edge Functions, free PostgreSQL via Neon |

### 2.3 Architecture Mapping

```
┌─────────────────────────────────────────────────────────────────┐
│                        VERCEL EDGE                              │
├─────────────────────────────────────────────────────────────────┤
│  Next.js App Router (React Server Components)                   │
│  ├─ / (Feed)          → RSC + Client Components                 │
│  ├─ /shorts           → Client (Infinite Scroll)                │
│  ├─ /live/[id]        → Client (LiveKit)                        │
│  ├─ /studio           → Protected (Member/Admin)                │
│  ├─ /admin            → Protected (Admin only)                  │
│  ├─ /api/*            → Route Handlers (Edge + Node)            │
│  └─ /auth/*           → NextAuth.js                             │
├─────────────────────────────────────────────────────────────────┤
│  PostgreSQL (Neon) — Connection Pooling via Prisma              │
│  Vercel Blob / R2 — Media Assets (Original + Renditions)        │
│  LiveKit Cloud — WebRTC Signaling & Media Transport             │
│  FFmpeg Worker (Railway/Render) — Transcoding Queue Consumer    │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. DETAILED MIGRATION PLAN

### Phase 1: Foundation (Week 1-2)

#### 3.1 Project Initialization
```bash
# Create Next.js project with TypeScript, Tailwind, ESLint
npx create-next-app@latest asyvmedia-next \
  --typescript --tailwind --eslint --app --src-dir --import-alias "@/*"
cd asyvmedia-next
npm install prisma @prisma/client next-auth@beta livekit-server-sdk \
  @tanstack/react-query zustand react-hook-form zod \
  date-fns clsx tailwind-merge lucide-react
npm install -D @types/node
```

#### 3.2 Database Schema Migration (Prisma)
```prisma
// prisma/schema.prisma - Full schema with all 23 tables
// Key decisions:
// - Use BIGINT for auto-increment IDs (matches MySQL UNSIGNED)
// - Map ENUMs to native PostgreSQL ENUM types
// - Preserve all foreign keys, indexes, constraints
// - Add @@map("table_name") for exact table names
// - Use Decimal for monetary fields (12,4)
```

**Critical Migration Steps:**
1. Export MySQL data → CSV/JSON
2. Create Prisma schema with exact column mappings
3. Run `prisma migrate dev` to create tables
4. Import data with `COPY` or Prisma `createMany` (preserving IDs)
5. Set sequences: `SELECT setval(pg_get_serial_sequence('table','id'), (SELECT MAX(id) FROM table))`

#### 3.3 Environment Configuration
```env
# .env
DATABASE_URL="postgresql://user:pass@ep-xxx.neon.tech/asyvmedia?sslmode=require"
NEXTAUTH_SECRET="generated-secret"
NEXTAUTH_URL="https://asyvmedia.vercel.app"
LIVEKIT_HOST="wss://asyvmedia-8hnfq5s6.livekit.cloud"
LIVEKIT_API_KEY="API8Jk7XJpd3Lcy"
LIVEKIT_API_SECRET="bIx2tRYzeLTRIfKeyemCsLeWKv39pvzZHFwUt9C1TlEA"
BLOB_READ_WRITE_TOKEN="vercel_blob_token"
# OR for R2:
R2_ACCOUNT_ID="..."
R2_ACCESS_KEY_ID="..."
R2_SECRET_ACCESS_KEY="..."
R2_BUCKET="asyvmedia-uploads"
R2_PUBLIC_URL="https://pub-xxx.r2.dev"
FFMPEG_WORKER_URL="https://asyvmedia-transcode.railway.app"
FFMPEG_WORKER_SECRET="shared-secret"
```

### Phase 2: Core API Migration (Week 2-3)

#### 3.4 API Route Structure
```
src/app/api/
├── auth/[...nextauth]/route.ts           # NextAuth.js
├── posts/
│   ├── route.ts                          # GET (feed), POST (create)
│   ├── [id]/route.ts                     # GET (details), PATCH, DELETE
│   ├── [id]/qualities/route.ts           # GET verified renditions
│   ├── [id]/transcode/route.ts           # GET status, POST trigger
│   └── [id]/visibility/route.ts          # PATCH published/draft
├── live/
│   ├── route.ts                          # GET active, POST create
│   ├── [id]/route.ts                     # GET details, POST end
│   ├── [id]/token/route.ts               # GET broadcaster/viewer tokens
│   ├── [id]/viewer-count/route.ts        # GET/POST viewer tracking
│   ├── [id]/chat/route.ts                # GET messages, POST send
│   └── [id]/superchat/route.ts           # POST Super Chat
├── upload/
│   ├── info/route.ts                     # GET chunk size limits
│   ├── chunk/route.ts                    # POST chunk upload
│   ├── status/route.ts                   # GET upload progress
│   ├── import/route.ts                   # POST URL import
│   └── complete/route.ts                 # POST finalize + create post
├── user/
│   ├── me/route.ts                       # GET current user + unread count
│   ├── theme/route.ts                    # POST set_theme
│   ├── dashboard/route.ts                # GET member studio data
│   └── monetization/route.ts             # GET overview, POST apply/payout
├── admin/
│   ├── stats/route.ts                    # GET dashboard stats
│   ├── financials/route.ts               # GET payouts, POST process
│   ├── users/route.ts                    # GET list, DELETE user
│   ├── audit/route.ts                    # GET logs
│   ├── downloads/
│   │   ├── requests/route.ts             # GET list, POST decide
│   │   └── logs/route.ts                 # GET activity
│   └── broadcast/route.ts                # POST global announcement
├── chat/
│   ├── conversations/route.ts            # GET list
│   ├── [id]/messages/route.ts            # GET history, POST send
│   ├── [id]/read/route.ts                # POST mark read
│   └── unread/route.ts                   # GET count
├── notifications/
│   ├── route.ts                          # GET list
│   ├── [id]/read/route.ts                # POST mark read
│   └── all/route.ts                      # POST mark all read
├── subscriptions/
│   ├── route.ts                          # GET mine, POST create
│   └── [id]/route.ts                     # DELETE unsubscribe
├── follows/
│   ├── route.ts                          # GET mine, POST create
│   └── [id]/route.ts                     # DELETE unfollow
├── likes/
│   ├── route.ts                          # POST toggle
│   └── [postId]/route.ts                 # GET status
├── dislikes/
│   └── route.ts                          # POST toggle
├── comments/
│   ├── [postId]/route.ts                 # GET list, POST create
│   └── [id]/route.ts                     # DELETE
├── watch-history/
│   ├── route.ts                          # GET mine, POST add
│   └── [id]/route.ts                     # DELETE
├── watch-later/
│   ├── route.ts                          # GET mine, POST toggle
│   └── [id]/route.ts                     # DELETE
├── flowers/
│   └── route.ts                          # POST send gift
├── download/
│   ├── access/route.ts                   # GET permission
│   ├── request/route.ts                  # POST subscribe
│   └── [postId]/route.ts                 # GET signed URL
└── transcode/
    ├── run/route.ts                      # POST worker callback
    └── trigger/route.ts                  # POST manual retry
```

#### 3.5 Key Implementation Patterns

**Database Access (Prisma):**
```typescript
// lib/db.ts
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }

export const prisma = globalForPrisma.prisma || new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
})

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
```

**Authentication (NextAuth.js v5):**
```typescript
// auth.config.ts
import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { PrismaAdapter } from "@auth/prisma-adapter"
import { prisma } from "@/lib/db"
import bcrypt from "bcryptjs"

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      name: "credentials",
      credentials: { identifier: {}, password: {} },
      authorize: async (creds) => {
        const user = await prisma.user.findFirst({
          where: { OR: [{ username: creds.identifier }, { email: creds.identifier }] }
        })
        if (user && await bcrypt.compare(creds.password, user.passwordHash)) {
          return { id: user.id, name: user.name, email: user.email, role: user.role, image: user.avatar }
        }
        return null
      }
    })
  ],
  callbacks: {
    jwt: ({ token, user }) => { if (user) token.role = user.role; return token },
    session: ({ session, token }) => { session.user.role = token.role; return session }
  }
})
```

**LiveKit Token Generation (Server):**
```typescript
// lib/livekit.ts
import { AccessToken } from "livekit-server-sdk"

export function createLiveKitToken(
  identity: string,
  name: string,
  roomName: string,
  grants: { roomJoin: true; canPublish: true; canSubscribe: true; canPublishData: true }
) {
  const at = new AccessToken(
    process.env.LIVEKIT_API_KEY!,
    process.env.LIVEKIT_API_SECRET!,
    { identity, name, ttl: "6h" }
  )
  at.addGrant({ room: roomName, ...grants })
  return at.toJwt()
}
```

### Phase 3: Frontend Migration (Week 3-5)

#### 3.6 Component Architecture
```
src/
├── app/
│   ├── layout.tsx                    # Root layout, providers, theme
│   ├── page.tsx                      # Feed (RSC + Client)
│   ├── shorts/page.tsx               # Shorts feed (Client)
│   ├── live/[id]/page.tsx            # Live stream (Client)
│   ├── studio/page.tsx               # Creator Studio (Protected)
│   ├── admin/page.tsx                # Admin Center (Protected)
│   ├── login/page.tsx                # Auth pages
│   └── globals.css                   # CSS Variables + Tailwind
├── components/
│   ├── ui/                           # Base components (Button, Input, Modal, etc.)
│   ├── feed/
│   │   ├── VideoCard.tsx             # YouTube-style 16:9 card
│   │   ├── ShortsCard.tsx            # Vertical iPhone frame
│   │   ├── PhotoCard.tsx             # Square exhibition
│   │   ├── LiveBadge.tsx             # 🔴 LIVE indicator
│   │   ├── CategoryChips.tsx         # Filter chips
│   │   └── VideoGrid.tsx             # Responsive grid
│   ├── theater/
│   │   ├── VideoTheaterModal.tsx     # 16:9 player + sidebar
│   │   ├── QualitySelector.tsx       # Verified renditions
│   │   ├── TheaterInfoPane.tsx       # Metadata, actions
│   │   └── TheaterComments.tsx       # Threaded comments
│   ├── shorts/
│   │   ├── ShortsFeed.tsx            # Snap-scroll container
│   │   ├── ShortsFrame.tsx           # 9:16 player + rail
│   │   ├── ShortsMetaOverlay.tsx     # Description gradient
│   │   └── ShortsCommentPanel.tsx    # Slide-up comments
│   ├── live/
│   │   ├── LivePlayer.tsx            # LiveKit video element
│   │   ├── LiveChat.tsx              # Messages + Super Chats
│   │   ├── LiveControls.tsx          # Play/mute/volume/fullscreen
│   │   ├── BroadcasterStudio.tsx     # Camera/mic selection
│   │   └── EndStreamModal.tsx        # Save & Publish / Don't Save
│   ├── studio/
│   │   ├── UploadForm.tsx            # Chunked + URL import
│   │   ├── MediaTable.tsx            # Published productions
│   │   ├── MonetizationDashboard.tsx # Earnings, eligibility, ledger
│   │   ├── PayoutModal.tsx           # Request withdrawal
│   │   └── ProfileModal.tsx          # Edit profile
│   ├── admin/
│   │   ├── PayoutsTable.tsx          # Pending/completed
│   │   ├── UsersTable.tsx            # Directory + delete
│   │   ├── AuditTable.tsx            # Financial logs
│   │   ├── DownloadRequests.tsx      # Approve/reject
│   │   └── DownloadLogs.tsx          # Activity history
│   ├── chat/
│   │   ├── ChatModal.tsx             # Instagram-style DM
│   │   ├── ContactList.tsx           # Sidebar with unread
│   │   ├── ConversationView.tsx      # Bubbles + voice notes
│   │   └── VoiceRecorder.tsx         # Record/playback
│   ├── layout/
│   │   ├── Header.tsx                # yt-header with search
│   │   ├── Sidebar.tsx               # yt-sidebar collapsible
│   │   └── ThemeSelector.tsx         # Light/Dark/System + Accents
│   └── common/
│       ├── Avatar.tsx
│       ├── Badge.tsx
│       ├── ProgressBar.tsx
│       └── Toast.tsx
├── hooks/
│   ├── useFeed.ts                    # TanStack Query for posts
│   ├── useAuth.ts                    # NextAuth session
│   ├── useTheme.ts                   # Theme controller
│   ├── useLiveKit.ts                 # Room connection
│   ├── useUpload.ts                  # Chunked upload state machine
│   ├── useChat.ts                    # Messages + realtime
│   └── useMediaRecorder.ts           # Voice notes
├── lib/
│   ├── db.ts                         # Prisma client
│   ├── livekit.ts                    # Token generation
│   ├── storage.ts                    # Vercel Blob / R2 helpers
│   ├── upload.ts                     # Chunked upload logic
│   ├── validation.ts                 # Zod schemas
│   └── utils.ts                      # formatNumber, timeAgo, escapeHtml
├── types/
│   └── index.ts                      # All domain types (Post, User, etc.)
└── styles/
    └── theme.css                     # CSS Variables for theming
```

#### 3.7 CSS Migration Strategy

**Preserve Exact Design System:**
```css
/* src/app/globals.css - Direct migration of style.css variables */
:root {
  --bg-main: #090a0f;
  --bg-sidebar: #0e1017;
  --bg-card: #131520;
  --bg-card-hover: #191c2b;
  --bg-subtle: #1a1d2d;
  --bg-input: #10121b;
  --border: #232738;
  --border-focus: #e1306c;
  --text-main: #f8fafc;
  --text-muted: #94a3b8;
  --text-dim: #64748b;
  --ig-orange: #f09433;
  --ig-coral: #e6683c;
  --ig-red: #dc2743;
  --ig-pink: #cc2366;
  --ig-purple: #bc1888;
  --ig-gradient: linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%);
  --ig-glow: 0 4px 20px rgba(220, 39, 67, 0.35);
  --radius-sm: 8px;
  --radius-md: 14px;
  --radius-lg: 20px;
  --radius-full: 9999px;
  --shadow-sm: 0 2px 8px rgba(0, 0, 0, 0.5);
  --shadow-md: 0 8px 24px rgba(0, 0, 0, 0.6);
  --shadow-lg: 0 16px 40px rgba(0, 0, 0, 0.8);
}

[data-theme="light"] {
  --bg-main: #f8fafc;
  --bg-sidebar: #ffffff;
  --bg-card: #ffffff;
  --bg-subtle: #f1f5f9;
  --bg-input: #ffffff;
  --border: #e2e8f0;
  --text-main: #0f172a;
  --text-muted: #64748b;
  --text-dim: #94a3b8;
  /* ... light overrides */
}

/* Accent variations via data-accent */
[data-accent="sky"] { --ig-pink: #0ea5e9; --ig-gradient: linear-gradient(45deg, #0ea5e9, #3b82f6); }
/* ... emerald, amber, rose, violet */
```

**Tailwind Config Extension:**
```js
// tailwind.config.ts
export default {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: {
          main: "var(--bg-main)",
          sidebar: "var(--bg-sidebar)",
          card: "var(--bg-card)",
          subtle: "var(--bg-subtle)",
          input: "var(--bg-input)",
        },
        text: {
          main: "var(--text-main)",
          muted: "var(--text-muted)",
          dim: "var(--text-dim)",
        },
        border: "var(--border)",
        ig: {
          orange: "var(--ig-orange)",
          coral: "var(--ig-coral)",
          red: "var(--ig-red)",
          pink: "var(--ig-pink)",
          purple: "var(--ig-purple)",
        },
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        full: "var(--radius-full)",
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
        ig: "var(--ig-glow)",
      },
    },
  },
  plugins: [],
}
```

#### 3.8 Client-Side State Management

**Upload State Machine (Port from script.js):**
```typescript
// hooks/useUpload.ts
export function useUpload() {
  const [progress, setProgress] = useState<UploadProgress>({ pct: 0, state: 'idle' })
  const [busy, setBusy] = useState(false)
  
  const upload = useCallback(async (file: File, onProgress: (p: UploadProgress) => void) => {
    // 1. Get upload_id from localStorage or generate
    // 2. Check server status (resume)
    // 3. Chunked upload with exponential backoff
    // 4. Finalize with create_post
  }, [])
  
  return { upload, progress, busy }
}
```

**Theme Controller (Port from theme.js):**
```typescript
// hooks/useTheme.ts
export function useTheme() {
  const [mode, setMode] = useState<'light'|'dark'|'system'>('system')
  const [accent, setAccent] = useState<'brand'|'sky'|'emerald'|'amber'|'rose'|'violet'>('brand')
  
  useEffect(() => {
    // Apply to document.documentElement
    // Sync with localStorage
    // POST to /api/user/theme if logged in
  }, [mode, accent])
  
  return { mode, setMode, accent, setAccent }
}
```

### Phase 4: Video Processing Migration (Week 4-5)

#### 3.9 FFmpeg Worker Architecture

**Option A: Railway/Render Background Worker (Recommended)**
```typescript
// worker/src/index.ts (Separate Node.js service)
import { PrismaClient } from '@prisma/client'
import { spawn } from 'child_process'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

const prisma = new PrismaClient()
const s3 = new S3Client({ region: 'auto', endpoint: process.env.R2_ENDPOINT })

async function processJob(jobId: string) {
  const job = await prisma.transcodeJob.findUnique({ where: { id: jobId } })
  // Download master from R2
  // Run ffmpeg with same parameters as asyv_media_engine.php
  // Verify each rendition with ffprobe
  // Upload to R2, create post_renditions rows
  // Update job status
}

// Poll queue every 10s
setInterval(async () => {
  const jobs = await prisma.transcodeJob.findMany({
    where: { status: 'queued' },
    take: 1
  })
  for (const job of jobs) await processJob(job.id)
}, 10000)
```

**Option B: Mux / Cloudflare Stream (Managed)**
- Replace custom transcoding with Mux API
- Upload master → Mux creates renditions automatically
- Store playback IDs instead of local rendition URLs
- Simpler but adds cost (~$0.003/min)

**API Integration:**
```typescript
// app/api/transcode/trigger/route.ts
export async function POST(req: Request) {
  const { jobId, spawnKey } = await req.json()
  // Verify spawnKey matches job
  // Call worker endpoint (Railway) or trigger Mux
  return NextResponse.json({ success: true })
}
```

### Phase 5: Real-time Features (Week 5)

#### 3.10 LiveKit Integration (Unchanged Client SDK)
```typescript
// components/live/LivePlayer.tsx
import { Room, RemoteParticipant, Track } from 'livekit-client'

export function LivePlayer({ token, url, isBroadcaster }) {
  const roomRef = useRef<Room>(new Room())
  const videoRef = useRef<HTMLVideoElement>(null)
  
  useEffect(() => {
    const room = roomRef.current
    room.on('trackSubscribed', (track, publication, participant) => {
      if (track.kind === 'video' && videoRef.current) {
        videoRef.current.srcObject = new MediaStream([track.attach()])
      }
    })
    await room.connect(url, token)
    if (isBroadcaster) {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      await room.localParticipant.publishTrack(stream.getVideoTracks()[0], { source: 'camera' })
      await room.localParticipant.publishTrack(stream.getAudioTracks()[0], { source: 'microphone' })
    }
  }, [token, url, isBroadcaster])
  
  return <video ref={videoRef} autoPlay playsInline />
}
```

#### 3.11 Chat & Notifications (WebSocket Alternative)
For member chat and real-time notifications, use:
- **Pusher / Ably** — Managed WebSocket, free tiers available
- **Supabase Realtime** — PostgreSQL changes → WebSocket
- **Custom WebSocket on Railway** — If keeping infrastructure minimal

---

## 4. DATABASE MIGRATION DETAILS

### 4.1 MySQL → PostgreSQL Type Mapping

| MySQL | PostgreSQL | Notes |
|-------|------------|-------|
| `INT UNSIGNED` | `INTEGER` + `CHECK (id >= 0)` | Use `BIGINT` for `BIGINT UNSIGNED` |
| `TINYINT(1)` | `BOOLEAN` | Direct mapping |
| `ENUM('a','b')` | `ENUM` type or `CHECK` constraint | Create custom ENUM types |
| `DECIMAL(12,4)` | `NUMERIC(12,4)` | Exact |
| `TIMESTAMP DEFAULT CURRENT_TIMESTAMP` | `TIMESTAMPTZ DEFAULT NOW()` | Use timezone-aware |
| `ON UPDATE CURRENT_TIMESTAMP` | Trigger or application-level | Prisma handles `updatedAt` |
| `utf8mb4_unicode_ci` | Default UTF-8 | PostgreSQL is UTF-8 native |

### 4.2 Prisma Schema (Complete)

```prisma
// prisma/schema.prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// Custom ENUMs
enum UserRole { admin member public }
enum MediaType { image short_video long_video live_replay }
enum StreamStatus { scheduled live ended }
enum StreamSourceType { webcam mobile_camera external_camera obs_rtmp }
enum ModerationStatus { active hidden terminated }
enum Visibility { published draft }
enum SubscriptionStatus { pending accepted rejected }
enum CallType { audio video }
enum CallStatus { ringing accepted rejected ended missed cancelled }
enum NotificationType { like comment subscribe follow chat call admin_notice upload monetization ad_expiration payout super_chat }
enum MessageType { text audio }
enum SignalType { offer answer ice_candidate ping }
enum LiveChatMessageType { standard super_chat }
enum MonetizationStatus { not_applied pending_review approved suspended rejected }
enum RevenueStatus { pending confirmed disbursed reversed }
enum PayoutStatus { requested processing completed rejected }
enum RevenueSource { advertisement super_chat super_thanks channel_membership }
enum AuditAction { ... } // Extensive list
enum CampaignCreativeType { image video }
enum CampaignPlacement { feed_banner watch_page shorts_interstitial sidebar }
enum PaymentStatus { pending paid failed refunded }
enum ApprovalStatus { pending_review approved rejected }
enum CampaignStatus { draft pending_payment paid pending_review approved active paused rejected expired cancelled refunded }

// Tables (abbreviated - full schema in migration repo)
model Organization { ... }
model User { ... }
model Post { ... }
model Like { ... }
model Dislike { ... }
model Comment { ... }
model Subscription { ... }
model Follow { ... }
model FlowerGift { ... }
model WatchHistory { ... }
model WatchLater { ... }
model Message { ... }
model Call { ... }
model Notification { ... }
model LiveStream { ... }
model LiveStreamSignal { ... }
model LiveChatMessage { ... }
model CreatorMonetization { ... }
model CreatorRevenueEvent { ... }
model PayoutRequest { ... }
model PlatformRevenue { ... }
model FinancialAuditLog { ... }
model PasswordReset { ... }
model Country { ... }
model PaymentProvider { ... }
model CountryPaymentMethod { ... }
model Advertiser { ... }
model AdvertisementCampaign { ... }
model TranscodeJob { ... }
model PostRendition { ... }
model DownloadSubscription { ... }
model DownloadLog { ... }

// Indexes and constraints preserved exactly
```

### 4.3 Data Migration Script

```typescript
// scripts/migrate-data.ts
import { PrismaClient } from '@prisma/client'
import mysql from 'mysql2/promise'
import fs from 'fs'

const mysqlConn = await mysql.createConnection({
  host: 'localhost', user: 'root', password: '', database: 'asyvmedia'
})
const prisma = new PrismaClient()

// For each table in dependency order:
// 1. SELECT * FROM table
// 2. Transform row (snake_case → camelCase, type conversions)
// 3. prisma.table.createMany({ data: rows, skipDuplicates: true })
// 4. Reset sequences: await prisma.$executeRaw`SELECT setval(pg_get_serial_sequence('"Table"', 'id'), (SELECT MAX(id) FROM "Table"))`

// Critical: Preserve exact IDs for all foreign key relationships
```

---

## 5. VERCEL DEPLOYMENT CONFIGURATION

### 5.1 vercel.json
```json
{
  "framework": "nextjs",
  "buildCommand": "npm run build",
  "devCommand": "npm run dev",
  "installCommand": "npm install",
  "regions": ["iad1"],
  "functions": {
    "src/app/api/**/*.ts": {
      "maxDuration": 60,
      "runtime": "nodejs20.x"
    },
    "src/app/api/upload/chunk/route.ts": {
      "maxDuration": 300,
      "runtime": "nodejs20.x"
    }
  },
  "headers": [
    {
      "source": "/uploads/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    },
    {
      "source": "/api/live/(.*)",
      "headers": [
        { "key": "Access-Control-Allow-Origin", "value": "*" },
        { "key": "Access-Control-Allow-Methods", "value": "GET, POST, OPTIONS" }
      ]
    }
  ],
  "rewrites": [
    { "source": "/live/:id", "destination": "/live/:id" }
  ]
}
```

### 5.2 Vercel Project Settings
- **Framework Preset:** Next.js
- **Node.js Version:** 20.x
- **Environment Variables:** All from `.env` (Production + Preview)
- **PostgreSQL:** Neon integration (free tier: 0.5 GB, 100 hrs compute/month)
- **Blob Storage:** Vercel Blob (free tier: 5 GB) or Cloudflare R2
- **Edge Functions:** Middleware, auth callbacks, lightweight API routes
- **Node.js Functions:** Heavy routes (upload, transcode trigger, admin)

### 5.3 Free Tier Compatibility

| Service | Free Tier Limits | ASYVMEDIA Fit |
|---------|------------------|---------------|
| **Vercel Hobby** | 100 GB bandwidth, 100 GB-hours compute | ✅ Sufficient |
| **Neon PostgreSQL** | 0.5 GB storage, 100 hrs compute/month | ✅ ~50 MB data |
| **Vercel Blob** | 5 GB storage, 1 TB bandwidth | ⚠️ May need R2 for video |
| **Cloudflare R2** | 10 GB free, no egress fees | ✅ Recommended for video |
| **LiveKit Cloud** | 50 GB/month free | ✅ Sufficient |
| **Railway/Render Worker** | $5/month hobby | ✅ Low-cost transcoding |

---

## 6. RISK ASSESSMENT & MITIGATION

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| **FFmpeg on Vercel** | Cannot run native binaries | High | External worker (Railway) or Mux |
| **Large file uploads** | Vercel 4.5MB body limit | High | Chunked uploads directly to R2 (presigned URLs) |
| **WebSocket connections** | Vercel doesn't support persistent WS | High | LiveKit handles WebRTC; Pusher/Ably for chat |
| **Session storage** | Edge runtime limitations | Medium | NextAuth.js JWT strategy, Prisma adapter |
| **Database connections** | Serverless connection exhaustion | Medium | Prisma Data Proxy / PgBouncer / connection pooling |
| **Migration data loss** | Irreversible | Low | Full backup, test import, verify row counts |
| **LiveKit token timing** | Clock skew between servers | Low | Use NTP, generous `nbf` buffer |
| **Theme flash on load** | SSR/CSR mismatch | Medium | Inline script in `<head>` (already implemented) |

---

## 7. TESTING CHECKLIST

### 7.1 Functional Parity Tests
- [ ] Feed loads with all view modes (All, Shorts, Long, Photos)
- [ ] Category filtering works
- [ ] Search returns results
- [ ] Live stream badge appears, clicking navigates to `/live/:id`
- [ ] Video theater modal opens with correct post
- [ ] Quality selector shows verified renditions only
- [ ] Comments load and submit
- [ ] Shorts feed snap-scrolls, interaction rail works
- [ ] Photography lightbox opens fullscreen
- [ ] Theme selector changes mode/accent, persists
- [ ] Member login → studio access
- [ ] Admin login → admin center access
- [ ] Public login → viewer features (like, comment, save)
- [ ] Creator upload (file + URL) → chunked, resumable, publishes
- [ ] Draft vs Published visibility
- [ ] Monetization dashboard shows earnings, eligibility
- [ ] Payout request → admin approval → disbursement
- [ ] Member chat: send text, record voice, unread badges
- [ ] Live broadcast: camera/mic select, go live, end + save
- [ ] Live chat + Super Chats
- [ ] Admin: payouts, users, audit logs, download requests
- [ ] Notifications dropdown + mark read
- [ ] Subscriptions/follows/watch later/history

### 7.2 Performance Benchmarks
- [ ] Feed FCP < 1.5s (RSC + streaming)
- [ ] Shorts scroll 60fps
- [ ] Video start time < 2s (CDN + HLS)
- [ ] Upload 1GB file completes without timeout
- [ ] Transcode job completes in background

### 7.3 Security Tests
- [ ] SQL injection prevented (Prisma parameterized)
- [ ] XSS prevented (React auto-escape + escapeHtml)
- [ ] SSRF blocked on URL import
- [ ] Same-origin upload guard
- [ ] Role-based access enforced on all API routes
- [ ] LiveKit tokens expire, scoped to room
- [ ] Audit logs capture all admin actions

---

## 8. MIGRATION TIMELINE SUMMARY

| Week | Phase | Deliverables |
|------|-------|--------------|
| 1 | Foundation | Next.js + Prisma + Neon + Auth + CI/CD |
| 2 | Database | Full schema migrated, data imported, sequences set |
| 2-3 | Core API | All 40+ API routes implemented + tested |
| 3-4 | Frontend | All pages/components migrated, theme system |
| 4 | Video Pipeline | FFmpeg worker deployed, transcoding integrated |
| 5 | Real-time | LiveKit + Chat + Notifications verified |
| 5-6 | Testing | Full parity checklist, load testing, security audit |
| 6 | Deploy | Vercel production, DNS, monitoring |

**Total Estimated: 6 weeks** (can parallelize frontend + API after schema)

---

## 9. ROLLBACK STRATEGY

1. **Keep PHP project running** on current domain (`asyvmedia.org`)
2. **Deploy Next.js to preview domain** (`asyvmedia-new.vercel.app`)
3. **Run parallel** with shared PostgreSQL (read-only for PHP, write for Next.js)
4. **Gradual traffic shift** via Vercel traffic splitting or DNS weight
5. **Full cutover** only after 100% parity verified
6. **PHP backup** remains untouched for instant rollback

---

## 10. NEXT STEPS

1. **Approve this plan** — Confirm technology choices (Railway vs Mux, R2 vs Blob, Pusher vs Supabase Realtime)
2. **Provision infrastructure** — Neon PostgreSQL, Vercel project, Railway worker, Cloudflare R2, LiveKit
3. **Begin Phase 1** — Initialize Next.js repo, create Prisma schema, configure CI/CD
4. **Weekly sync** — Review progress against checklist, adjust scope if needed

---

*This migration preserves every feature, every pixel, every database record, and every user workflow of ASYVMEDIA Studio while modernizing the stack for scalability, security, and Vercel-native deployment.*