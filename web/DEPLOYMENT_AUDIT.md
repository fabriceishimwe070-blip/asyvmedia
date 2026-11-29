# ASYVMEDIA deployment audit and repair notes

## Findings from the repository review

### Confirmed code/configuration issues addressed on this branch

1. **Production Prisma client could be generated for SQLite.** `schema.prisma` defaults to SQLite while the hosted Supabase schema is a separate file. A regular Next build could package a SQLite-generated client even though production `DATABASE_URL` is PostgreSQL. The production `build`/`vercel-build` scripts now generate the Prisma Client from `schema.postgres.prisma` before building. Local development keeps the SQLite schema; the new `db:generate` script restores its documented local command.
2. **SQLite scalar `MAX()` was used in counter-update statements.** PostgreSQL interprets `MAX` as an aggregate, so unsubscribe/unfollow updates fail. Those expressions now use portable PostgreSQL `GREATEST` (also supported by SQLite).
3. **Raw SQL placeholder conversion blindly replaced every `?`.** It could change question marks inside SQL strings/comments. The adapter now changes only unquoted positional placeholders and honors quoted strings, identifiers, comments, and dollar-quoted bodies.
4. **Database verification printed the full connection URL.** This could reveal database usernames/passwords in logs. The script now prints only the provider and never logs the URL.
5. **The checked-in Supabase SQL schema and RLS bootstrap are useful for reviewing expected table names/columns, but do not prove the live Supabase project matches them.** No database connection credentials or live Supabase introspection access were available for this review.

### Confirmed deployment/runtime limitations requiring operational setup

6. **Vercel does not provide durable writable local disk between serverless invocations.** Current uploads, resumable chunks, live-stream recordings/frames, and generated renditions write under local `uploads/` and `.chunks/`. On Vercel they can fail on a read-only filesystem, disappear after an invocation, or be unavailable to another function instance. Existing repository media files also should not be assumed to be present in a function bundle, particularly when Vercel's project root is `web/`. This branch does not redirect or delete media: a durable object-storage adapter and migration/cutover plan are required to make these media features production-safe. Supabase Storage is mentioned in environment documentation but the code currently does not use it.
7. **FFmpeg cannot be relied on in Vercel serverless functions.** Transcode operations that spawn local binaries need to run in the separately deployed worker with access to durable media and the database. Existing worker code can remain for a host that supports FFmpeg; set no expectation that an unconfigured Vercel function can transcode.
8. **Database settings are deployment inputs.** Configure Vercel server-only `DATABASE_URL` with the Supabase pooler URL and `DIRECT_URL` with the Supabase direct URL. Never use a `NEXT_PUBLIC_` prefix for either. This branch does not contain or print credentials. Do not run `db push`, seed, or schema-generation SQL against the already populated project as part of deployment.
9. **Vercel root directory must be `web/`** for the Next.js app. The root package is a wrapper, not the Next.js project. The Vercel build script now generates a Postgres client when the project root is `web/`.
10. **Upload body/route limits are hosting-plan-dependent.** Existing uploads use chunked calls; a deployment should verify Vercel function payload/duration limits against configured chunk sizes. This review did not have Vercel project settings/log access.

### No confirmed missing application dependencies or TypeScript compile errors from static inspection

The runtime libraries imported by the inspected app (`@prisma/client`, `bcryptjs`, `jose`, `zod`, Next/React) are present in `web/package.json`. A complete typecheck and production build could not be executed through the available GitHub tools; results are not claimed here.

## Existing Supabase schema inventory in repository

The checked-in `schema.postgres.prisma` defines the app's tables, including `posts.visibility`, `live_stream_viewers`, and `sessions`. `supabase-schema.sql` creates the expected model tables and indexes; `supabase-rls.sql` enables RLS and limits direct anon/authenticated access; `supabase-sequences.sql` resets a subset of serial sequences after explicit-ID imports. These checked-in artifacts should be compared with the actual Supabase schema using a read-only inspection before deployment. No table deletion or live schema mutation was performed by this branch.

## Validation status

Not run in this environment: `npm ci`, `npm run typecheck`, `npm run build`, `npm test`, `prisma validate`, Supabase connectivity/schema introspection, or Vercel deployment. GitHub repository file tools do not provide a shell/runner, and no Supabase/Vercel credentials were supplied to the session. Run those checks in CI or locally after reviewing this branch. Production build now requires the repository's existing `DIRECT_URL` Prisma environment variable to be configured where Prisma validates it; no database URL is embedded in the code.
