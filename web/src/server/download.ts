import { prisma } from '@/lib/db';
import { serialize } from '@/lib/serialize';

export async function downloadAccess(user: { id: number; role: string } | null) {
  if (!user) {
    return { allowed: false, status: 'signed_out', reason: 'Please sign in first.', request: null } as const;
  }
  if (user.role === 'admin') {
    return { allowed: true, status: 'admin', reason: 'Administrator access.', row: null } as const;
  }
  try {
    const row = await prisma.download_subscriptions.findUnique({ where: { user_id: user.id } });
    if (!row) {
      return {
        allowed: false,
        status: 'none',
        reason: 'Downloads are reserved for viewers whose subscription to the admin account has been accepted.',
        row: null,
      } as const;
    }
    const allowed = row.status === 'accepted';
    let reason = 'Not approved yet.';
    if (row.status === 'pending') reason = 'Your subscription request is waiting for the administrator to review it.';
    else if (row.status === 'rejected') {
      reason = 'The administrator declined your subscription request.';
      if (row.admin_note) reason += ` Note: ${row.admin_note}`;
    } else if (allowed) reason = 'Approved - you can download any production.';
    return { allowed, status: row.status, reason, row } as const;
  } catch {
    return {
      allowed: false,
      status: 'none',
      reason: 'Download access records are unavailable right now.',
      row: null,
    } as const;
  }
}

export async function downloadAccessPayload(user: { id: number; role: string } | null) {
  const access = await downloadAccess(user);
  if (!user) return { allowed: false, status: 'signed_out', reason: 'Please sign in first.' };
  const row = 'row' in access ? access.row : null;
  return {
    allowed: access.allowed,
    status: access.status,
    reason: access.reason,
    request: row ? serialize(row) : null,
  };
}
