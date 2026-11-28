import { createHash, randomBytes } from 'node:crypto';
import { prisma } from './db';

export function num(value: unknown, fallback = 0): number {
  const n = Number(typeof value === 'string' ? value.trim() : value);
  return Number.isFinite(n) ? n : fallback;
}

export function int(value: unknown, fallback = 0): number {
  return Math.trunc(num(value, fallback));
}

export function bool(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true' || value === 'on';
}

export function text(value: unknown, max = 100000): string {
  if (value === undefined || value === null) return '';
  return String(value).slice(0, max);
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function formatNumber(value: unknown): string {
  const n = num(value);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export function timeAgoShort(value: unknown): string {
  if (!value) return '';
  const ts = value instanceof Date ? value.getTime() : new Date(String(value)).getTime();
  if (!Number.isFinite(ts)) return '';
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDuration(seconds: unknown): string {
  const s = int(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

export function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}

export function safeJson(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

export async function auditLog(params: {
  adminId?: number | null;
  action: string;
  targetType: string;
  targetId: string | number;
  previousState?: unknown;
  newState?: unknown;
  metadata?: unknown;
  ipAddress?: string;
}): Promise<void> {
  try {
    await prisma.financial_audit_logs.create({
      data: {
        admin_id: params.adminId ?? null,
        action: params.action,
        target_type: params.targetType,
        target_id: String(params.targetId),
        previous_state: safeJson(params.previousState),
        new_state: safeJson(params.newState),
        metadata_json: safeJson(params.metadata),
        ip_address: params.ipAddress || '127.0.0.1',
      },
    });
  } catch {
    // Auditing must never break the user action, matching the original helper.
  }
}

export async function notifyAdmins(
  title: string,
  message: string,
  senderId?: number | null,
  link = 'admin.php',
): Promise<void> {
  try {
    const admins = await prisma.users.findMany({ where: { role: 'admin' }, select: { id: true } });
    await prisma.notifications.createMany({
      data: admins.map((a) => ({
        user_id: a.id,
        sender_id: senderId ?? null,
        type: 'admin_notice',
        title,
        message,
        link,
      })),
    });
  } catch {
    // Non-critical.
  }
}

export function clientIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    '127.0.0.1'
  );
}

/** Sanitises a user-provided filename without changing the file's purpose. */
export function safeFilename(name: string): string {
  return String(name)
    .replace(/\\/g, '/')
    .split('/')
    .pop()!
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 180) || 'file';
}
