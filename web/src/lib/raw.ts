import { prisma } from './db';

/**
 * Adapts the legacy SQLite-style positional placeholders for PostgreSQL.
 * Question marks inside SQL strings, quoted identifiers, comments, and
 * dollar-quoted bodies are left untouched.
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
  let output = '';
  let state: 'sql' | 'single' | 'double' | 'line-comment' | 'block-comment' | 'dollar' = 'sql';
  let dollarTag = '';

  for (let i = 0; i < sql.length; i += 1) {
    const char = sql[i];
    const next = sql[i + 1];

    if (state === 'single') {
      output += char;
      if (char === "'" && next === "'") {
        output += next;
        i += 1;
      } else if (char === "'") {
        state = 'sql';
      } else if (char === '\\' && next) {
        output += next;
        i += 1;
      }
      continue;
    }

    if (state === 'double') {
      output += char;
      if (char === '"' && next === '"') {
        output += next;
        i += 1;
      } else if (char === '"') {
        state = 'sql';
      }
      continue;
    }

    if (state === 'line-comment') {
      output += char;
      if (char === '\n') state = 'sql';
      continue;
    }

    if (state === 'block-comment') {
      output += char;
      if (char === '*' && next === '/') {
        output += next;
        i += 1;
        state = 'sql';
      }
      continue;
    }

    if (state === 'dollar') {
      if (sql.startsWith(dollarTag, i)) {
        output += dollarTag;
        i += dollarTag.length - 1;
        state = 'sql';
      } else {
        output += char;
      }
      continue;
    }

    if (char === "'") {
      state = 'single';
      output += char;
    } else if (char === '"') {
      state = 'double';
      output += char;
    } else if (char === '-' && next === '-') {
      state = 'line-comment';
      output += char + next;
      i += 1;
    } else if (char === '/' && next === '*') {
      state = 'block-comment';
      output += char + next;
      i += 1;
    } else if (char === '$') {
      const match = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(i));
      if (match) {
        dollarTag = match[0];
        state = 'dollar';
        output += dollarTag;
        i += dollarTag.length - 1;
      } else {
        output += char;
      }
    } else if (char === '?') {
      output += `$${++index}`;
    } else {
      output += char;
    }
  }

  return output;
}

export async function rawQuery<T = unknown>(sql: string, ...params: unknown[]): Promise<T> {
  return prisma.$queryRawUnsafe<T>(adapt(sql), ...params);
}

export async function rawExecute(sql: string, ...params: unknown[]): Promise<number> {
  return prisma.$executeRawUnsafe(adapt(sql), ...params);
}
