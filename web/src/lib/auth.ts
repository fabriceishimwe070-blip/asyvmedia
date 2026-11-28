import { cookies } from 'next/headers';
import type { users } from '@prisma/client';
import { prisma } from './db';
import { ApiError } from './http';
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from './constants';
import { randomToken, tokenHash } from './utils';

export type SessionUser = Omit<users, 'password_hash'>;

function publicUser(user: users): SessionUser {
  const { password_hash: _passwordHash, ...safe } = user;
  return safe;
}

export async function getUserFromRequest(request: Request): Promise<SessionUser | null> {
  const token = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!token) return null;
  return lookupSession(token);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return lookupSession(token);
}

async function lookupSession(token: string): Promise<SessionUser | null> {
  try {
    const session = await prisma.sessions.findUnique({ where: { id: tokenHash(token) } });
    if (!session || session.expires_at.getTime() < Date.now()) return null;
    const user = await prisma.users.findUnique({ where: { id: session.user_id } });
    return user ? publicUser(user) : null;
  } catch {
    return null;
  }
}

export async function createSession(userId: number): Promise<string> {
  const token = randomToken(32);
  await prisma.sessions.create({
    data: {
      id: tokenHash(token),
      user_id: userId,
      expires_at: new Date(Date.now() + SESSION_TTL_SECONDS * 1000),
    },
  });
  return token;
}

export async function destroySession(request: Request): Promise<void> {
  const token = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (token) {
    await prisma.sessions.deleteMany({ where: { id: tokenHash(token) } });
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: SESSION_TTL_SECONDS,
};

export function requireUser(user: SessionUser | null): SessionUser {
  if (!user) throw new ApiError('Please sign in to continue.', 401);
  return user;
}

export function requireMemberOrAdmin(user: SessionUser | null): SessionUser {
  const found = requireUser(user);
  if (found.role !== 'member' && found.role !== 'admin') {
    throw new ApiError('Member access is required.', 403);
  }
  return found;
}

export function requireAdmin(user: SessionUser | null): SessionUser {
  const found = requireUser(user);
  if (found.role !== 'admin') throw new ApiError('Administrator access is required.', 403);
  return found;
}
