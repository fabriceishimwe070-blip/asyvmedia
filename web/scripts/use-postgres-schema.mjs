/** Switches the active Prisma schema from SQLite to the Supabase PostgreSQL schema. */
import { copyFile } from 'node:fs/promises';
import path from 'node:path';

const webRoot = path.resolve(import.meta.dirname, '..');
const source = path.join(webRoot, 'prisma', 'schema.postgres.prisma');
const destination = path.join(webRoot, 'prisma', 'schema.prisma');

await copyFile(source, destination);
console.log('Active Prisma schema is now prisma/schema.postgres.prisma (copied to schema.prisma).');
console.log('Set DATABASE_URL and DIRECT_URL in .env, then run: npm run db:generate && npm run db:push');
