# ASYVMEDIA Studio

The PHP runtime has been retired and deleted. This repository now runs entirely on
Next.js 15, React 19, TypeScript, Node, and Prisma. The application lives in `web/`;
`uploads/` remains the local media store.

## Run locally

```powershell
npm install --prefix web
npm run dev
```

The default URL is `http://localhost:3000`. If port 3000 is occupied:

```powershell
$env:PORT = '3001'
npm run dev
```

For a production run:

```powershell
npm run build
npm start
```

## Common commands

Run these from the repository root:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build the production bundle |
| `npm start` | Start the production server |
| `npm run typecheck` | Run TypeScript checks |
| `npm test` | Run the end-to-end tests against a running server |
| `npm run db:push` | Sync the Prisma schema to SQLite |
| `npm run db:seed` | Load the verified baseline data |
| `npm run db:verify` | Print database row counts |
| `npm run worker` | Run the FFmpeg transcode worker |

Set `BASE_URL` before `npm test` when the server is not on port 3000:

```powershell
$env:BASE_URL = 'http://localhost:3001'
npm test
```

## Legacy URLs

`web/next.config.mjs` rewrites the old PHP URLs to the React routes, including
`/api.php`, `/index.php`, `/login.php`, `/member.php`, `/admin.php`,
`/admin_members.php`, `/forgot-password.php`, and `/live.php`. Existing uploads are
served from `/uploads/...` through the Node media route.

## Configuration

Copy and edit `web/.env`. LiveKit credentials are required for calls and live rooms,
and FFmpeg is required for multi-quality transcoding. Secrets stay in the environment;
none are hardcoded in source.

Full setup, routes, data migration, and operational notes are in [`web/README.md`](web/README.md).
