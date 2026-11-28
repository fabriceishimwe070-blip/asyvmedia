import { prisma } from './db';

/**
 * Portable raw SQL helper.
 *
 * The existing action layer was written with SQLite `?` placeholders. Supabase
 * PostgreSQL uses `$1`, `$2`, ... instead. This helper keeps the legacy query
 * strings intact and adapts them at runtime, so the same code works with the
 * local SQLite database and with Supabase Postgres.
 */
function usesPostgres(): boolean {
  const override = process.env.DB_PROVIDER?.toLowerCase();
  if (override) return override === 'postgresql' || override === 'postgres';
  const url = process.env.DATABASE_URL || '';
  return !url.startsWith('file:');
}

function adapt(sql: string): string {
  if (!usesPostgres()) return sql;
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

export async function rawQuery<T = unknown>(sql: string, ...params: unknown[]): Promise<T> {
  return prisma.$queryRawUnsafe<T>(adapt(sql), ...params);
}

export async function rawExecute(sql: string, ...params: unknown[]): Promise<number> {
  return prisma.$executeRawUnsafe(adapt(sql), ...params);
}
