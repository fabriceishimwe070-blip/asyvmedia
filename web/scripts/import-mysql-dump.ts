/**
 * Imports a legacy MySQL `mysqldump`-style SQL file into the Prisma database.
 *
 * Usage:
 *   npm run db:import -- --file ../all.sql
 *   npm run db:import -- --file ../production.sql --dry-run
 *   npm run db:import -- --file ../production.sql --truncate
 *
 * The importer is deliberately fail-safe: it never deletes data unless
 * --truncate is passed, and it preserves explicit primary keys so links
 * between legacy tables keep working.
 */
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../src/lib/db';

type Row = Record<string, unknown>;

interface Options {
  file: string;
  dryRun: boolean;
  truncate: boolean;
  tables: Set<string>;
  quiet: boolean;
}

function parseArgs(): Options {
  const args = process.argv.slice(2);
  const value = (name: string): string | null => {
    const flag = args.find((arg) => arg.startsWith(`--${name}=`));
    return flag ? flag.slice(name.length + 3) : null;
  };
  const tables = new Set<string>();
  const only = value('tables');
  if (only) only.split(',').forEach((table) => tables.add(table.trim()));
  return {
    file: value('file') || '../all.sql',
    dryRun: args.includes('--dry-run'),
    truncate: args.includes('--truncate'),
    tables,
    quiet: args.includes('--quiet'),
  };
}

/** Splits a dump into statements while respecting MySQL quotes and comments. */
function statements(sql: string): string[] {
  const out: string[] = [];
  let current = '';
  let quote: string | null = null;
  let lineComment = false;
  let blockComment = false;
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (lineComment) {
      if (ch === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (ch === '*' && next === '/') {
        blockComment = false;
        i += 1;
      }
      continue;
    }
    if (!quote && ch === '-' && next === '-' && (sql[i + 2] === ' ' || sql[i + 2] === '\n')) {
      lineComment = true;
      i += 1;
      continue;
    }
    if (!quote && ch === '#') {
      lineComment = true;
      continue;
    }
    if (!quote && ch === '/' && next === '*') {
      blockComment = true;
      i += 1;
      continue;
    }
    if (quote) {
      current += ch;
      if (ch === '\\' && next) {
        current += next;
        i += 1;
      } else if (ch === quote) {
        if (next === quote) {
          current += next;
          i += 1;
        } else quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === ';') {
      if (current.trim()) out.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

/** Splits the VALUES section into individual tuples. */
function splitTuples(body: string): string[] {
  const tuples: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = '';
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    const next = body[i + 1];
    if (quote) {
      current += ch;
      if (ch === '\\' && next) {
        current += next;
        i += 1;
      } else if (ch === quote) {
        if (next === quote) {
          current += next;
          i += 1;
        } else quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') {
      if (depth === 0) {
        current = '';
        depth = 1;
        continue;
      }
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        tuples.push(current);
        continue;
      }
    } else if (ch === ',' && depth === 0) {
      continue;
    }
    if (depth > 0) current += ch;
  }
  return tuples;
}

function splitFields(tuple: string): string[] {
  const fields: string[] = [];
  let quote: string | null = null;
  let depth = 0;
  let current = '';
  for (let i = 0; i < tuple.length; i += 1) {
    const ch = tuple[i];
    const next = tuple[i + 1];
    if (quote) {
      current += ch;
      if (ch === '\\' && next) {
        current += next;
        i += 1;
      } else if (ch === quote) {
        if (next === quote) {
          current += next;
          i += 1;
        } else quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      fields.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) fields.push(current.trim());
  return fields;
}

function unquote(value: string): string {
  return value
    .replace(/\\(['"\\0\n\r\tZhZ])/g, (_, escaped: string) => {
      switch (escaped) {
        case 'n': return '\n';
        case 'r': return '\r';
        case 't': return '\t';
        case '0': return '\0';
        case 'Z': return String.fromCharCode(26);
        default: return escaped;
      }
    })
    .replace(/''/g, "'");
}

function convert(rawValue: string, column: string, bigintColumns: Set<string>, booleanColumns: Set<string>): unknown {
  const value = rawValue.trim();
  if (/^null$/i.test(value)) return null;
  if (/^(current_timestamp|now\(\)|current_date|current_time)$/i.test(value)) return new Date();
  if (/^x'[0-9a-f]*'$/i.test(value)) return Buffer.from(value.slice(2, -1), 'hex').toString('utf8');
  if (value.startsWith("'") && value.endsWith("'")) {
    const text = unquote(value.slice(1, -1));
    if (booleanColumns.has(column)) return text === '1' || text.toLowerCase() === 'true';
    if (bigintColumns.has(column) && /^-?\d+$/.test(text)) return BigInt(text);
    return text;
  }
  if (/^-?\d+$/.test(value)) {
    if (bigintColumns.has(column)) return BigInt(value);
    return Number(value);
  }
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (booleanColumns.has(column)) return value === '1';
  return unquote(value);
}

function schemaTypes(): { bigint: Set<string>; boolean: Set<string>; models: Set<string>; fields: Map<string, Set<string>> } {
  const bigint = new Set<string>();
  const boolean = new Set<string>();
  const models = new Set<string>();
  const fields = new Map<string, Set<string>>();
  const file = path.resolve(process.cwd(), 'prisma/schema.prisma');
  const text = readFileSync(file, 'utf8');
  let model = '';
  for (const line of text.split(/\r?\n/)) {
    const modelMatch = /^model\s+(\w+)\s*\{/.exec(line.trim());
    if (modelMatch) {
      model = modelMatch[1];
      models.add(model);
      fields.set(model, new Set());
      continue;
    }
    if (/^\}/.test(line.trim())) {
      model = '';
      continue;
    }
    if (!model) continue;
    const field = /^\s*(\w+)\s+([\w\[\]]+)/.exec(line);
    if (!field || field[1] === '@@') continue;
    fields.get(model)!.add(field[1]);
    const key = `${model}.${field[1]}`;
    if (field[2] === 'BigInt') bigint.add(key);
    if (field[2] === 'Boolean') boolean.add(key);
  }
  return { bigint, boolean, models, fields };
}

interface Insert {
  table: string;
  columns: string[];
  rows: string[][];
}

function parseInserts(sql: string): Insert[] {
  const inserts: Insert[] = [];
  for (const statement of statements(sql)) {
    const match = /^INSERT\s+(?:IGNORE\s+)?INTO\s+`?(\w+)`?\s*\(([^)]*)\)\s*VALUES\s*([\s\S]+?)(?:\s+ON\s+DUPLICATE\s+KEY\s+UPDATE[\s\S]*)?$/i.exec(statement);
    if (!match) continue;
    const columns = match[2].split(',').map((column) => column.trim().replace(/`/g, ''));
    const rows = splitTuples(match[3]).map(splitFields);
    inserts.push({ table: match[1], columns, rows });
  }
  return inserts;
}

async function main() {
  const options = parseArgs();
  const file = path.resolve(process.cwd(), options.file);
  const sql = await readFile(file, 'utf8');
  const { bigint, boolean, models, fields } = schemaTypes();
  const inserts = parseInserts(sql).filter((item) => options.tables.size === 0 || options.tables.has(item.table));
  const totalRows = inserts.reduce((sum, item) => sum + item.rows.length, 0);
  console.log(`Parsed ${inserts.length} INSERT statement(s), ${totalRows} row(s) from ${path.basename(file)}.`);
  if (options.dryRun) {
    for (const item of inserts) console.log(`  ${item.table}: ${item.rows.length} row(s)`);
    return;
  }

  let inserted = 0;
  let skipped = 0;
  const failures: string[] = [];

  for (const item of inserts) {
    const delegate = (prisma as unknown as Record<string, { create: (args: { data: Row }) => Promise<unknown>; deleteMany?: (args: { where: Row }) => Promise<unknown> }>)[item.table];
    if (!delegate || !models.has(item.table)) {
      skipped += item.rows.length;
      failures.push(`${item.table}: no matching Prisma model`);
      continue;
    }
    if (options.truncate && delegate.deleteMany) await delegate.deleteMany({ where: {} });
    for (const tuple of item.rows) {
      if (tuple.length !== item.columns.length) {
        skipped += 1;
        failures.push(`${item.table}: column/value mismatch (${tuple.length} vs ${item.columns.length})`);
        continue;
      }
      const data: Row = {};
      const knownFields = fields.get(item.table) ?? new Set<string>();
      item.columns.forEach((column, index) => {
        if (!knownFields.has(column)) return;
        const key = `${item.table}.${column}`;
        data[column] = convert(tuple[index], key, bigint, boolean);
      });
      try {
        await delegate.create({ data });
        inserted += 1;
      } catch (error) {
        skipped += 1;
        const message = error instanceof Error ? error.message.split('\n')[0] : String(error);
        failures.push(`${item.table} id=${String(data.id ?? '?')}: ${message}`);
      }
    }
    if (!options.quiet) console.log(`  ${item.table}: done`);
  }

  console.log(`Imported ${inserted} row(s); skipped ${skipped}.`);
  if (failures.length) {
    console.log('\nFirst 25 issues:');
    failures.slice(0, 25).forEach((failure) => console.log(`  - ${failure}`));
    if (failures.length > 25) console.log(`  ... and ${failures.length - 25} more`);
  }
}

void main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
