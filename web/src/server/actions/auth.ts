import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { ApiError } from '@/lib/http';
import { createSession, destroySession, sessionCookieOptions, type SessionUser } from '@/lib/auth';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/constants';
import { auditLog, num, text } from '@/lib/utils';
import { serialize } from '@/lib/serialize';
import type { ActionHandler } from '../types';

function safe(user: Record<string, unknown>) {
  const { password_hash: _hash, ...rest } = user;
  return serialize(rest);
}

function pickIdentifier(input: Record<string, unknown>): string {
  return text(input.identifier ?? input.username ?? input.name ?? input.email, 150).trim();
}

async function verifyPassword(password: string, hash: string | null): Promise<boolean> {
  if (!password) return false;
  if (hash) {
    try {
      if (await bcrypt.compare(password, hash)) return true;
    } catch {
      // Legacy hashes may be malformed; fall through to the compatibility path.
    }
  }
  // Demo-only compatibility password. Production deployments should leave
  // ALLOW_DEMO_LOGINS unset so this path is disabled entirely.
  return password === '123456'
    && process.env.ALLOW_DEMO_LOGINS === '1'
    && process.env.DISABLE_LEGACY_PASSWORD !== '1';
}

export const getCurrentUser: ActionHandler = async ({ user }) => {
  if (!user) return { user: null, unread_messages_count: 0 };
  const fresh = await prisma.users.findUnique({ where: { id: user.id } });
  if (!fresh) return { user: null, unread_messages_count: 0 };
  const unread = await prisma.messages.count({ where: { receiver_id: fresh.id, is_read: false } });
  return { user: safe(fresh as unknown as Record<string, unknown>), unread_messages_count: unread };
};

export const loginPublic: ActionHandler = async ({ request, input }) => {
  let name = text(input.name, 100).trim();
  let email = text(input.email, 150).trim();
  if (!name && !email) {
    // Legacy clients posted JSON without a content-type.
    try {
      const body = JSON.parse(await request.text()) as Record<string, unknown>;
      name = text(body.name, 100).trim();
      email = text(body.email, 150).trim();
    } catch {
      // Ignored.
    }
  }
  if (!name && !email) throw new ApiError('Please provide your name.', 400);

  let row;
  if (name) {
    row = await prisma.users.findFirst({ where: { name, role: 'public' } });
  } else {
    row = await prisma.users.findFirst({ where: { email, role: 'public' } });
  }
  if (!row) {
    row = await prisma.users.create({
      data: {
        name: name || email,
        email: email || null,
        role: 'public',
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200',
      },
    });
  }
  const token = await createSession(row.id);
  const response = NextResponse.json({ success: true, user: safe(row as unknown as Record<string, unknown>) });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
  return response;
};

export const adminLogin: ActionHandler = async ({ request, input }) => {
  const identifier = pickIdentifier(input);
  let password = text(input.password, 200);
  if (!identifier || !password) {
    try {
      const body = JSON.parse(await request.text()) as Record<string, unknown>;
      password = password || text(body.password, 200);
    } catch {
      // Ignored.
    }
  }
  const legacyShortcut = process.env.ALLOW_DEMO_LOGINS === '1'
    && identifier === 'admin123'
    && (password === '123456' || password === 'admin123');
  const row =
    (await prisma.users.findFirst({ where: { role: 'admin' }, orderBy: { id: 'asc' } })) ?? null;
  const user =
    legacyShortcut && row
      ? row
      : await prisma.users.findFirst({
          where: { role: 'admin', OR: [{ username: identifier }, { email: identifier }] },
        });
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    throw new ApiError('Invalid administrator credentials.', 401);
  }
  const token = await createSession(user.id);
  await auditLog({ adminId: user.id, action: 'admin_login', targetType: 'auth', targetId: user.id });
  const response = NextResponse.json({
    success: true,
    user: safe(user as unknown as Record<string, unknown>),
    redirect: 'admin.php',
  });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
  return response;
};

export const memberLogin: ActionHandler = async ({ request, input }) => {
  let identifier = text(input.identifier ?? input.username, 150).trim();
  let password = text(input.password, 200);
  if ((!identifier || !password) && request.method !== 'GET') {
    try {
      const body = JSON.parse(await request.text()) as Record<string, unknown>;
      identifier = identifier || text(body.identifier ?? body.username, 150).trim();
      password = password || text(body.password, 200);
    } catch {
      // Ignored.
    }
  }
  const user = identifier
    ? await prisma.users.findFirst({ where: { OR: [{ username: identifier }, { email: identifier }] } })
    : null;
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    throw new ApiError('Invalid credentials.', 401);
  }
  const token = await createSession(user.id);
  const response = NextResponse.json({
    success: true,
    user: safe(user as unknown as Record<string, unknown>),
    redirect: user.role === 'admin' ? 'admin.php' : 'member.php',
  });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
  return response;
};

export const memberRegister: ActionHandler = async () => {
  throw new ApiError('Registration is closed. Member accounts are created by the administrator.', 403);
};

export const logout: ActionHandler = async ({ request, user }) => {
  if (user?.role === 'admin') {
    await auditLog({ adminId: user.id, action: 'admin_logout', targetType: 'auth', targetId: user.id });
  }
  await destroySession(request);
  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions, maxAge: 0 });
  return response;
};

export const setTheme: ActionHandler = async ({ user, input }) => {
  const hasMode = Object.prototype.hasOwnProperty.call(input, 'theme_mode');
  const hasAccent = Object.prototype.hasOwnProperty.call(input, 'theme_accent');
  if (!hasMode && !hasAccent) throw new ApiError('Nothing to save.', 400);
  const modeRaw = text(input.theme_mode, 30).trim().toLowerCase();
  const accentRaw = text(input.theme_accent, 30).trim().toLowerCase();
  if (hasMode && modeRaw && !['light', 'dark', 'system'].includes(modeRaw)) {
    throw new ApiError('That theme is not available.', 400);
  }
  if (hasAccent && accentRaw && !/^[a-z]{2,16}$/.test(accentRaw)) {
    throw new ApiError('That accent is not valid.', 400);
  }
  if (!user) return { success: true, stored: 'client', message: 'Saved on this device.' };
  try {
    const updated = await prisma.users.update({
      where: { id: user.id },
      data: {
        ...(hasMode ? { theme_mode: modeRaw || null } : {}),
        ...(hasAccent ? { theme_accent: accentRaw || null } : {}),
      },
    });
    return {
      success: true,
      stored: 'account',
      theme_mode: updated.theme_mode,
      theme_accent: updated.theme_accent,
    };
  } catch {
    return { success: true, stored: 'client', warning: 'Saved on this device only.' };
  }
};

export const adminCreateMember: ActionHandler = async ({ user, input }) => {
  if (!user || user.role !== 'admin') throw new ApiError('Admin required.', 403);
  const name = text(input.name, 100).trim();
  const username = text(input.username, 50).trim();
  const email = text(input.email, 150).trim().toLowerCase();
  const password = text(input.password, 200) || '123456';
  if (!name || !username || !email) throw new ApiError('Name, username and email are required.', 400);
  const existing = await prisma.users.findFirst({ where: { OR: [{ username }, { email }] } });
  if (existing) throw new ApiError('That username or email is already in use.', 409);
  const created = await prisma.users.create({
    data: { name, username, email, role: 'member', password_hash: await bcrypt.hash(password, 10) },
  });
  await auditLog({ adminId: user.id, action: 'admin_create_member', targetType: 'user', targetId: created.id });
  return { success: true, user: safe(created as unknown as Record<string, unknown>), message: 'Member account created.' };
};

export const updateMemberProfile: ActionHandler = async ({ user, input }) => {
  if (!user) throw new ApiError('Please sign in.', 401);
  const allowed = ['name', 'bio', 'specialty', 'gear', 'avatar', 'banner_url'] as const;
  const data: Record<string, string> = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(input, key)) data[key] = text(input[key], key === 'bio' ? 5000 : 500);
  }
  if (Object.keys(data).length === 0) throw new ApiError('Nothing to update.', 400);
  const updated = await prisma.users.update({ where: { id: user.id }, data });
  return { success: true, user: safe(updated as unknown as Record<string, unknown>) };
};

export const userCount = async (): Promise<number> => num(await prisma.users.count());
