import { prisma } from '@/lib/db';
import { rawQuery } from '@/lib/raw';
import { ApiError } from '@/lib/http';
import { requireMemberOrAdmin, requireUser } from '@/lib/auth';
import { int, safeFilename, text, timeAgoShort } from '@/lib/utils';
import { writeUploadFile } from '@/lib/storage';
import { serialize } from '@/lib/serialize';
import type { ActionHandler } from '../types';

function memberGate(user: Parameters<typeof requireMemberOrAdmin>[0], message: string) {
  if (!user || !['member', 'admin'].includes(user.role)) throw new ApiError(message, 403);
  return requireMemberOrAdmin(user);
}

export const getChatContacts: ActionHandler = async ({ user }) => {
  const me = memberGate(user, 'Member Chat is available to ASYVMEDIA members only.');
  const candidates = await prisma.users.findMany({
    where: { id: { not: me.id }, role: { in: ['member', 'admin'] } },
    orderBy: { name: 'asc' },
  });
  const contacts = await Promise.all(
    candidates.map(async (person) => {
      const [unread, last] = await Promise.all([
        prisma.messages.count({ where: { receiver_id: me.id, sender_id: person.id, is_read: false } }),
        prisma.messages.findFirst({
          where: { OR: [{ sender_id: me.id, receiver_id: person.id }, { sender_id: person.id, receiver_id: me.id }] },
          orderBy: { id: 'desc' },
        }),
      ]);
      return {
        id: person.id,
        name: person.name,
        username: person.username,
        avatar: person.avatar,
        specialty: person.specialty,
        role: person.role,
        unread_count: unread,
        last_message_text: last?.message_text ?? null,
        last_message_type: last?.message_type ?? null,
        last_message_time: last?.created_at ? timeAgoShort(last.created_at) : null,
      };
    }),
  );
  contacts.sort((a, b) => {
    if ((b.unread_count ?? 0) !== (a.unread_count ?? 0)) return b.unread_count - a.unread_count;
    return String(b.last_message_time || '').localeCompare(String(a.last_message_time || ''));
  });
  return { contacts };
};

export const getMessages: ActionHandler = async ({ url, user }) => {
  const me = memberGate(user, 'Member authorization required.');
  const otherUserId = int(url.searchParams.get('other_user_id'));
  if (otherUserId <= 0) throw new ApiError('Select a member to chat.', 400);
  await prisma.messages.updateMany({
    where: { receiver_id: me.id, sender_id: otherUserId, is_read: false },
    data: { is_read: true },
  });
  const rows = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT m.*, u.name AS sender_name, u.avatar AS sender_avatar FROM messages m
       JOIN users u ON m.sender_id = u.id
       WHERE (m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?)
       ORDER BY m.id ASC`,
      me.id,
      otherUserId,
      otherUserId,
      me.id,
    ),
  ) as Record<string, unknown>[];
  const messages = rows.map((row) => ({
    ...row,
    voice_note_url: row.message_type === 'audio' ? row.media_url : null,
    voice_duration_seconds: row.message_type === 'audio' ? row.duration_seconds : null,
  }));
  const unread = await prisma.messages.count({ where: { receiver_id: me.id, is_read: false } });
  return { messages, unread_messages_count: unread };
};

export const sendMessage: ActionHandler = async ({ user, input }) => {
  const me = memberGate(user, 'Member authorization required.');
  const receiverId = int(input.receiver_id);
  const messageText = text(input.message_text, 5000).trim();
  if (receiverId <= 0 || !messageText) throw new ApiError('Receiver and message text required.', 400);
  const created = await prisma.messages.create({
    data: { sender_id: me.id, receiver_id: receiverId, message_type: 'text', message_text: messageText },
  });
  await prisma.notifications.create({
    data: {
      user_id: receiverId,
      sender_id: me.id,
      type: 'chat',
      title: 'New Message',
      message: `${me.name}: ${messageText.slice(0, 80)}`,
    },
  });
  return {
    success: true,
    message_id: created.id,
    message: {
      id: created.id,
      sender_id: created.sender_id,
      receiver_id: created.receiver_id,
      message_type: 'text',
      message_text: created.message_text,
      is_read: false,
      created_at: created.created_at.toISOString(),
    },
  };
};

export const sendVoiceNote: ActionHandler = async ({ user, input }) => {
  const me = memberGate(user, 'Member authorization required to send voice notes.');
  const receiverId = int(input.receiver_id);
  if (receiverId <= 0) throw new ApiError('Receiver required.', 400);
  const fileValue = input.audio_data ?? input.voice_file;
  if (!fileValue || typeof File === 'undefined' || !(fileValue instanceof File) || fileValue.size === 0) {
    throw new ApiError('Audio recording payload missing or corrupted.', 400);
  }
  const original = safeFilename(fileValue.name || 'voice.webm');
  const ext = /^(webm|ogg|wav|mp3|m4a|aac)$/i.test(original.split('.').pop() || '')
    ? original.split('.').pop()!.toLowerCase()
    : 'webm';
  const name = `voice_${Date.now()}_${Math.random().toString(16).slice(2, 14)}.${ext}`;
  const saved = await writeUploadFile('voice_notes', name, Buffer.from(await fileValue.arrayBuffer()));
  const duration = Math.max(1, int(input.duration_seconds, 5));
  const created = await prisma.messages.create({
    data: {
      sender_id: me.id,
      receiver_id: receiverId,
      message_type: 'audio',
      message_text: '🎙️ Voice Note',
      media_url: saved.url,
      duration_seconds: duration,
    },
  });
  await prisma.notifications.create({
    data: {
      user_id: receiverId,
      sender_id: me.id,
      type: 'chat',
      title: 'New Voice Note',
      message: `${me.name} sent you a voice note (${duration}s)`,
    },
  });
  return {
    success: true,
    message_id: created.id,
    voice_note_url: saved.url,
    media_url: saved.url,
    duration_seconds: duration,
    message: 'Voice note sent successfully!',
  };
};

export const getUnreadMessageCount: ActionHandler = async ({ user }) => {
  if (!user) return { unread_count: 0 };
  return { unread_count: await prisma.messages.count({ where: { receiver_id: user.id, is_read: false } }) };
};

export const getNotifications: ActionHandler = async ({ user }) => {
  if (!user) return { notifications: [], unread_count: 0 };
  const rows = serialize(
    await prisma.notifications.findMany({ where: { user_id: user.id }, orderBy: { id: 'desc' }, take: 30 }),
  ) as Record<string, unknown>[];
  return {
    notifications: rows,
    unread_count: rows.filter((row) => !row.is_read).length,
  };
};

export const markNotificationsRead: ActionHandler = async ({ user }) => {
  if (user) await prisma.notifications.updateMany({ where: { user_id: user.id }, data: { is_read: true } });
  return { success: true };
};

export { requireUser };
