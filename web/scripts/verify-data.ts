/** Prints row counts for every table in the configured database. */
import { prisma } from '../src/lib/db';

async function tableNames(): Promise<string[]> {
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    return rows.map((row) => row.name);
  } catch {
    const rows = await prisma.$queryRawUnsafe<Array<{ table_name: string }>>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
    );
    return rows.map((row) => row.table_name);
  }
}

async function main() {
  const names = await tableNames();
  let total = 0;
  console.log('Table'.padEnd(38), 'Rows');
  console.log('-'.repeat(50));
  for (const name of names) {
    const safe = name.replace(/[^A-Za-z0-9_]/g, '');
    const result = await prisma.$queryRawUnsafe<Array<{ count: bigint | number }>>(
      `SELECT COUNT(*) AS count FROM "${safe}"`,
    );
    const count = Number(result[0]?.count ?? 0);
    total += count;
    console.log(name.padEnd(38), String(count));
  }
  console.log('-'.repeat(50));
  console.log('Total'.padEnd(38), String(total));
  console.log(`Database: ${process.env.DATABASE_URL || '(not set)'}`);
}

void main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
