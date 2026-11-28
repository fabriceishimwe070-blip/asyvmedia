import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const rows = await prisma.$queryRawUnsafe("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'financial_audit_logs'");
console.log(rows);
await prisma.$disconnect();
