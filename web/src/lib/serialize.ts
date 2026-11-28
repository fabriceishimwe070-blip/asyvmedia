import { Prisma } from '@prisma/client';

/** Prisma returns BigInt/Decimal; JSON.stringify cannot handle either. */
export function serialize<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'bigint') return Number(value) as T;
  if (value instanceof Date) return value.toISOString() as T;
  if (value instanceof Prisma.Decimal) return value.toNumber() as T;
  // Raw SQL in different Prisma engines may hand back a plain { d, e, s }
  // object rather than a Decimal instance.
  if (
    typeof value === 'object'
    && value !== null
    && 'd' in value
    && 'e' in value
    && 's' in value
    && Array.isArray((value as { d?: unknown }).d)
    && typeof (value as { toString?: unknown }).toString === 'function'
  ) {
    return Number(String(value)) as T;
  }
  if (Array.isArray(value)) return value.map((item) => serialize(item)) as T;
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) out[key] = serialize(item);
    return out as T;
  }
  return value;
}
