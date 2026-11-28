import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { rawQuery } from '@/lib/raw';
import { ApiError } from '@/lib/http';
import { requireAdmin } from '@/lib/auth';
import { auditLog, clientIp, int, notifyAdmins, text } from '@/lib/utils';
import { serialize } from '@/lib/serialize';
import type { ActionHandler } from '../types';

function admin(ctx: Parameters<typeof requireAdmin>[0]) {
  return requireAdmin(ctx);
}

export const adminGetStats: ActionHandler = async ({ user }) => {
  admin(user);
  const [totalUsers, memberUsers, totalPosts, earnings, platform] = await Promise.all([
    prisma.users.count(),
    prisma.users.count({ where: { role: 'member' } }),
    prisma.posts.count(),
    prisma.creator_revenue_events.aggregate({ where: { status: 'confirmed' }, _sum: { creator_share_amount: true } }),
    prisma.platform_revenue.aggregate({ _sum: { net_platform_profit: true } }),
  ]);
  return {
    stats: {
      total_users: totalUsers,
      member_users: memberUsers,
      total_posts: totalPosts,
      creator_total_earnings: Number(earnings._sum.creator_share_amount ?? 0),
      net_platform_revenue: Number(platform._sum.net_platform_profit ?? 0),
    },
  };
};

export const adminGetFinancialOverview: ActionHandler = async ({ user }) => {
  admin(user);
  const rows = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT pr.*, u.name AS creator_name, u.email AS creator_email FROM payout_requests pr
       LEFT JOIN users u ON pr.creator_id = u.id
       ORDER BY (pr.status = 'requested') DESC, pr.id DESC`,
    ),
  );
  return { payout_requests: rows };
};

export const adminProcessPayout: ActionHandler = async ({ user, input, request }) => {
  const me = admin(user);
  const id = int(input.request_id);
  const status = text(input.status, 20) === 'rejected' ? 'rejected' : 'completed';
  const notes = text(input.notes, 2000) || 'Marked complete by administrator after external payment.';
  await prisma.payout_requests.update({
    where: { id },
    data: { status, admin_notes: notes, processed_by_admin_id: me.id, processed_at: new Date() },
  }).catch(() => undefined);
  await auditLog({
    adminId: me.id,
    action: 'admin_process_payout',
    targetType: 'payout_request',
    targetId: id,
    newState: { status, notes },
    ipAddress: clientIp(request),
  });
  return { success: true };
};

export const adminGetUsers: ActionHandler = async ({ user }) => {
  admin(user);
  const rows = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT u.id, u.name, u.username, u.email, u.role, u.subscribers_count,
              (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count
       FROM users u ORDER BY (u.role = 'admin') DESC, u.id ASC`,
    ),
  );
  return { users: rows };
};

export const adminCreateMember: ActionHandler = async ({ user, input, request }) => {
  const me = admin(user);
  const name = text(input.name, 100).trim();
  const username = text(input.username, 50).trim().toLowerCase();
  const email = text(input.email, 150).trim().toLowerCase();
  const password = text(input.password, 200);
  if (!name || !/^[a-z0-9_.-]{3,30}$/.test(username) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
    throw new ApiError(
      'Enter a name, a username (3-30 letters/numbers), a valid email and a password of at least 6 characters.',
      400,
    );
  }
  const existing = await prisma.users.findFirst({ where: { OR: [{ username }, { email }] } });
  if (existing) throw new ApiError('Username or email already registered.', 400);
  const created = await prisma.users.create({
    data: {
      name,
      username,
      email,
      role: 'member',
      specialty: text(input.specialty, 100) || 'Cinematographer',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200',
      password_hash: await bcrypt.hash(password, 10),
    },
  });
  await auditLog({
    adminId: me.id,
    action: 'admin_create_member',
    targetType: 'user',
    targetId: created.id,
    ipAddress: clientIp(request),
  });
  return {
    success: true,
    user: { id: created.id, name: created.name, username: created.username, email: created.email, role: 'member' },
    message: 'Member registered. They can now sign in, post and use all member features.',
  };
};

export const adminDeleteUser: ActionHandler = async ({ user, input, request }) => {
  const me = admin(user);
  const id = int(input.user_id);
  if (id <= 1) throw new ApiError('Super admin cannot be deleted.', 400);
  const target = await prisma.users.findUnique({ where: { id } });
  if (target && target.role !== 'admin') {
    await prisma.$transaction([
      prisma.posts.deleteMany({ where: { user_id: id } }),
      prisma.likes.deleteMany({ where: { user_id: id } }),
      prisma.dislikes.deleteMany({ where: { user_id: id } }),
      prisma.comments.deleteMany({ where: { user_id: id } }),
      prisma.messages.deleteMany({ where: { OR: [{ sender_id: id }, { receiver_id: id }] } }),
      prisma.notifications.deleteMany({ where: { user_id: id } }),
      prisma.subscriptions.deleteMany({ where: { OR: [{ subscriber_id: id }, { creator_id: id }] } }),
      prisma.follows.deleteMany({ where: { OR: [{ follower_id: id }, { following_id: id }] } }),
      prisma.sessions.deleteMany({ where: { user_id: id } }),
      prisma.users.delete({ where: { id } }),
    ]);
  }
  await auditLog({
    adminId: me.id,
    action: 'admin_delete_user',
    targetType: 'user',
    targetId: id,
    ipAddress: clientIp(request),
  });
  return { success: true };
};

export const adminGetAuditLogs: ActionHandler = async ({ user }) => {
  admin(user);
  const rows = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT f.*, u.name AS admin_name FROM financial_audit_logs f
       LEFT JOIN users u ON f.admin_id = u.id ORDER BY f.id DESC LIMIT 50`,
    ),
  );
  return { logs: rows };
};

export const adminSendBroadcast: ActionHandler = async ({ user, input }) => {
  const me = admin(user);
  const message = text(input.message, 5000).trim();
  if (!message) throw new ApiError('Message required.', 400);
  const title = text(input.title, 150) || 'Official ASYVMEDIA Announcement';
  const users = await prisma.users.findMany({ select: { id: true } });
  await prisma.notifications.createMany({
    data: users.map((u) => ({ user_id: u.id, sender_id: me.id, type: 'admin_notice', title, message })),
  });
  return { success: true, recipients_count: users.length };
};

export const adminListDownloadRequests: ActionHandler = async ({ user }) => {
  admin(user);
  const rows = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT ds.*, u.name AS account_name, u.username AS account_username, u.role AS account_role,
              (SELECT COUNT(*) FROM download_logs dl WHERE dl.user_id = ds.user_id) AS downloads_count
       FROM download_subscriptions ds JOIN users u ON ds.user_id = u.id
       ORDER BY CASE ds.status WHEN 'pending' THEN 0 WHEN 'rejected' THEN 1 ELSE 2 END, ds.requested_at DESC`,
    ),
  );
  return { requests: rows };
};

export const adminDecideDownloadRequest: ActionHandler = async ({ user, input, request }) => {
  const me = admin(user);
  const id = int(input.request_id);
  const decision = text(input.decision, 20);
  if (id <= 0 || !['accepted', 'rejected'].includes(decision)) {
    throw new ApiError('A request and a decision (accepted or rejected) are required.', 400);
  }
  const row = await prisma.download_subscriptions.findUnique({ where: { id } });
  if (!row) throw new ApiError('Request not found.', 404);
  const note =
    text(input.message, 2000) ||
    (decision === 'accepted' ? 'Approved - you may now download productions.' : 'Declined for now.');
  await prisma.download_subscriptions.update({
    where: { id },
    data: { status: decision, admin_note: note, decided_at: new Date(), decided_by_admin_id: me.id },
  });
  await prisma.notifications.create({
    data: {
      user_id: row.user_id,
      sender_id: me.id,
      type: 'admin_notice',
      title: decision === 'accepted' ? 'Download access approved' : 'Download access declined',
      message: note,
      link: 'index.php',
    },
  });
  await auditLog({
    adminId: me.id,
    action: 'admin_decide_download_request',
    targetType: 'download_subscription',
    targetId: id,
    previousState: { status: row.status },
    newState: { status: decision, note },
    ipAddress: clientIp(request),
  });
  return {
    success: true,
    message: `Decision saved and ${
      decision === 'accepted' ? 'approved' : 'declined'
    } message sent to ${row.subscriber_name}.`,
  };
};

export const adminDownloadLogs: ActionHandler = async ({ user }) => {
  admin(user);
  const rows = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT dl.*, u.name AS downloader_name, u.email AS downloader_email, p.title AS post_title,
              p.media_type, c.name AS creator_name
       FROM download_logs dl
       LEFT JOIN users u ON dl.user_id = u.id
       LEFT JOIN posts p ON dl.post_id = p.id
       LEFT JOIN users c ON p.user_id = c.id
       ORDER BY dl.id DESC LIMIT 200`,
    ),
  );
  return { downloads: rows };
};

export const requestDownloadAccess: ActionHandler = async ({ user, input, request }) => {
  if (!user) throw new ApiError('Please sign in before requesting download access.', 401);
  const name = text(input.name, 300).trim();
  const email = text(input.email, 300).trim().toLowerCase();
  if (!name || name.length > 100) {
    throw new ApiError('Enter your full name (it is what the admin will see).', 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError('Enter a valid email address so the admin can reply to you.', 400);
  }
  const existing = await prisma.download_subscriptions.findUnique({ where: { user_id: user.id } });
  const row = existing
    ? await prisma.download_subscriptions.update({
        where: { id: existing.id },
        data: {
          subscriber_name: name,
          subscriber_email: email,
          status: 'pending',
          admin_note: null,
          requested_at: new Date(),
          decided_at: null,
          decided_by_admin_id: null,
        },
      })
    : await prisma.download_subscriptions.create({
        data: { user_id: user.id, subscriber_name: name, subscriber_email: email, status: 'pending' },
      });
  await notifyAdmins(
    'New download subscription request',
    `${name} (${email}) asked to subscribe to the admin account for downloads.`,
    user.id,
  );
  await auditLog({
    adminId: null,
    action: 'download_access_request',
    targetType: 'download_subscription',
    targetId: row.id,
    newState: { name, email },
    ipAddress: clientIp(request),
  });
  return {
    success: true,
    status: 'pending',
    message: 'Request sent. An administrator will review it and answer you by message.',
  };
};

export { notifyAdmins };
