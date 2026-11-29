# Vercel production deployment

Set the Vercel project **Root Directory** to `web`. The build script generates Prisma Client using Prisma 6 and `schema.postgres.prisma` before invoking Next.js. Keep the Prisma CLI and client on the same major version (6.x); do not apply Prisma 7 configuration syntax to this project.

## Required server environment

- `DATABASE_URL`: Supabase PostgreSQL pooler URL for runtime connections.
- `DIRECT_URL`: Supabase direct PostgreSQL URL used by Prisma schema operations.
- `AUTH_SECRET`: long random server-side session secret.
- `SUPABASE_URL`, `SUPABASE_STORAGE_BUCKET`, `SUPABASE_SERVICE_ROLE_KEY`: persistent public Supabase Storage destination for newly uploaded finalized media. The bucket must be public for the current client media playback model. Never expose the service-role key using a `NEXT_PUBLIC_` variable.

Do **not** run `prisma db push`, seed, table creation, or destructive migrations against the existing production project during deployment. The production Prisma model is an application mapping, not permission to change live data. Compare it with the existing schema using a read-only database inspection first.

## Persistent storage coverage and remaining work

Finalized files written by the app's one-shot upload paths are sent to Supabase Storage when the storage variables are configured. Local development continues to use the repository's existing `uploads/` folder.

The legacy resumable/chunked upload staging, live broadcast chunks/frames, and the FFmpeg worker still use filesystem paths. Those paths are not durable or shared across Vercel serverless invocations. Do not treat resumable uploads, the current local WebM live transport, or transcoding as production-ready on Vercel until chunk staging/live streaming and rendition inputs/outputs are moved to shared object storage and tested end-to-end. Use a separately hosted worker with FFmpeg, durable media access, and server-only PostgreSQL credentials for transcoding. Live broadcasting needs a dedicated persistent streaming/ingest service or a redesigned durable chunk pipeline; a separate FFmpeg worker alone does not provide live transport.

Existing legacy media URLs stored as relative `uploads/...` paths and files currently committed under `uploads/` are not moved by this change. Preserve them and perform a separately reviewed, verified migration/copy to durable storage before depending on those URLs in Vercel production.

## Validation

From the `web/` project root, run:

```sh
npm ci
npx prisma validate --schema prisma/schema.postgres.prisma
npm run typecheck
npm run build
npm test
```

`npm test` requires a running app/database and the expected test credentials. Confirm build and API tests in CI or a local environment with installed dependencies. A green build by itself does not verify the live Supabase schema or Vercel runtime environment.
