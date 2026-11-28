import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { ApiError } from '@/lib/http';
import { int, text } from '@/lib/utils';
import type { ActionHandler } from '../types';

export const requestPasswordCode: ActionHandler = async ({ input }) => {
  const identifier = text(input.identifier ?? input.email ?? input.username, 150).trim().toLowerCase();
  if (!identifier) throw new ApiError('No media creator found with that email or username.', 404);
  const user = await prisma.users.findFirst({
    where: {
      OR: [{ email: identifier }, { username: identifier }],
      role: { in: ['member', 'admin'] },
    },
  });
  if (!user) throw new ApiError('No media creator found with that email or username.', 404);
  const code = String(Math.floor(100000 + Math.random() * 900000));
  await prisma.password_resets.deleteMany({ where: { email: user.email ?? identifier } });
  await prisma.password_resets.create({
    data: {
      email: user.email ?? identifier,
      token: code,
      expires_at: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  const demo = process.env.ALLOW_DEMO_LOGINS === '1';
  return {
    success: true,
    message: demo
      ? 'Recovery code generated for this local demo account.'
      : 'If the account exists, a recovery request has been recorded. Contact an administrator for the code.',
    ...(demo ? { code } : {}),
  };
};

export const resetPassword: ActionHandler = async ({ input }) => {
  const identifier = text(input.identifier ?? input.email ?? input.username, 150).trim().toLowerCase();
  const code = text(input.code, 10).trim();
  const password = text(input.password ?? input.new_password, 200);
  if (password.length < 6) {
    throw new ApiError('Password must be at least 6 characters.', 400);
  }
  if (!identifier || !code) {
    throw new ApiError('Invalid or expired recovery code.', 400);
  }
  const user = await prisma.users.findFirst({
    where: { OR: [{ email: identifier }, { username: identifier }], role: { in: ['member', 'admin'] } },
  });
  if (!user) throw new ApiError('No media creator found with that email or username.', 404);
  const token = await prisma.password_resets.findFirst({
    where: { email: user.email ?? identifier, token: code, expires_at: { gt: new Date() } },
    orderBy: { id: 'desc' },
  });
  if (!token) throw new ApiError('Invalid or expired recovery code.', 400);
  await prisma.users.update({ where: { id: user.id }, data: { password_hash: await bcrypt.hash(password, 10) } });
  await prisma.password_resets.deleteMany({ where: { email: user.email ?? identifier } });
  return { success: true, message: 'Password reset. You can now sign in.' };
};

export const ignoredAction = async () => int(0);
