/** Regenerates prisma/supabase-schema.sql from the PostgreSQL Prisma schema. */
import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

const webRoot = path.resolve(import.meta.dirname, '..');
const placeholder = 'postgresql://user:pass@localhost:5432/postgres';
const schema = path.join(webRoot, 'prisma', 'schema.postgres.prisma');
const output = path.join(webRoot, 'prisma', 'supabase-schema.sql');

const prismaCli = path.join(webRoot, 'node_modules', 'prisma', 'build', 'index.js');
const result = spawnSync(
  process.execPath,
  [prismaCli, 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', schema, '--script'],
  {
    cwd: webRoot,
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: placeholder, DIRECT_URL: placeholder },
  },
);
if (result.status !== 0) {
  process.stderr.write(result.stderr || 'Failed to generate Supabase SQL.\n');
  process.exit(result.status ?? 1);
}
await writeFile(output, result.stdout, 'utf8');
console.log(`Wrote ${path.relative(webRoot, output)}`);
