import { appendFile, mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '@/lib/db';
import { rawQuery } from '@/lib/raw';
import { ApiError } from '@/lib/http';
import { requireMemberOrAdmin } from '@/lib/auth';
import { LIVE_STREAM_RTMP_INGEST } from '@/lib/constants';
import { auditLog, clientIp, formatDuration, int, randomToken, text } from '@/lib/utils';
import { serialize } from '@/lib/serialize';
import { CHUNK_DIR, UPLOAD_ROOT, liveChunkMimePath, liveChunkPath, liveFramePath } from '@/lib/storage';
import type { ActionHandler } from '../types';

const LIVE_SELECT = `
  SELECT l.*, u.name AS creator_name, u.avatar AS creator_avatar, u.username AS creator_username,
         u.subscribers_count AS creator_subscribers_count
  FROM live_streams l JOIN users u ON l.creator_id = u.id
`;

async function fileExists(filePath: string): Promise<{ exists: boolean; mtime?: number; url?: string }> {
  try {
    const info = await stat(filePath);
    return {
      exists: true,
      mtime: info.mtimeMs,
      url: `uploads/live_streams/${path.basename(filePath)}?t=${Math.floor(info.mtimeMs)}`,
    };
  } catch {
    return { exists: false };
  }
}

async function liveMimeType(streamId: number): Promise<string | null> {
  try {
    const value = (await readFile(liveChunkMimePath(streamId), 'utf8')).trim();
    return /^video\/webm(;codecs=[a-z0-9,]+)?$/i.test(value) ? value : null;
  } catch {
    return null;
  }
}

async function requireLiveOwner(user: Parameters<typeof requireMemberOrAdmin>[0], id: number) {
  const me = requireMemberOrAdmin(user);
  const stream = await prisma.live_streams.findUnique({ where: { id } });
  if (!stream) throw new ApiError('Stream not found.', 404);
  if (stream.creator_id !== me.id && me.role !== 'admin') throw new ApiError('Unauthorized.', 403);
  return stream;
}

export const getLiveStreams: ActionHandler = async ({ url }) => {
  const onlyLive = text(url.searchParams.get('status'), 10) !== 'ended';
  const rows = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `${LIVE_SELECT} WHERE l.moderation_status = 'active' ${
        onlyLive ? "AND l.stream_status = 'live'" : ''
      } ORDER BY (l.stream_status = 'live') DESC, l.id DESC`,
    ),
  );
  return { streams: rows };
};

export const getLiveStreamDetails: ActionHandler = async ({ url, user }) => {
  const id = int(url.searchParams.get('stream_id'));
  const rows = serialize(
    await rawQuery<Record<string, unknown>[]>(`${LIVE_SELECT} WHERE l.id = ? LIMIT 1`, id),
  ) as Record<string, unknown>[];
  if (!rows[0]) throw new ApiError('Stream not found.', 404);
  rows[0].is_subscribed = false;
  if (user) {
    const subscription = await prisma.subscriptions.findUnique({
      where: {
        subscriber_id_creator_id: { subscriber_id: user.id, creator_id: int(rows[0].creator_id) },
      },
    });
    rows[0].is_subscribed = Boolean(subscription);
  }
  const frame = await fileExists(liveFramePath(id));
  const chunk = await fileExists(liveChunkPath(id));
  const mime = await liveMimeType(id);
  return {
    stream: {
      ...rows[0],
      has_live_frame: frame.exists,
      live_frame_url: frame.exists ? frame.url : null,
      has_live_chunk: chunk.exists,
      live_chunk_url: chunk.exists ? chunk.url : null,
      live_chunk_bytes: chunk.exists ? (await stat(liveChunkPath(id))).size : 0,
      live_chunk_version: chunk.mtime ?? 0,
      live_mime_type: mime,
    },
    // Live playback is delivered by progressive WebM chunk polling; no
    // third-party realtime service or token is required.
    transport: 'local_chunk',
  };
};

export const joinLiveStream: ActionHandler = async ({ user, input }) => {
  const id = int(input.stream_id);
  if (id <= 0) throw new ApiError('Invalid stream ID.', 400);
  const stream = await prisma.live_streams.findUnique({ where: { id } });
  if (!stream) throw new ApiError('Stream not found.', 404);
  const rawToken = text(input.viewer_session_token, 100).replace(/[^A-Za-z0-9_-]/g, '') || randomToken(8);
  void user;
  void rawToken;
  return {
    success: true,
    stream_id: id,
    stream_status: stream.stream_status,
    transport: 'local_chunk',
    message: 'Viewers receive the broadcast through the local WebM stream.',
  };
};

export const getBroadcasterToken: ActionHandler = async ({ user, input }) => {
  const me = requireMemberOrAdmin(user);
  const id = int(input.stream_id);
  if (id <= 0) throw new ApiError('Invalid stream ID.', 400);
  const stream = await prisma.live_streams.findUnique({ where: { id } });
  if (!stream) throw new ApiError('Stream not found.', 404);
  if (stream.creator_id !== me.id && me.role !== 'admin') throw new ApiError('Unauthorized.', 403);
  if (stream.stream_status !== 'live') throw new ApiError('Stream is not live.', 409);
  return {
    success: true,
    stream_id: id,
    transport: 'local_chunk',
    message: 'Broadcasting uses local camera capture and chunk upload.',
  };
};

export const createLiveStream: ActionHandler = async ({ user, input, request }) => {
  const me = requireMemberOrAdmin(user);
  const title = text(input.title, 200).trim();
  if (!title) throw new ApiError('Live stream title required.', 400);
  const sourceType = ['webcam', 'mobile_camera', 'external_camera', 'obs_rtmp'].includes(
    text(input.stream_source_type, 30),
  )
    ? text(input.stream_source_type, 30)
    : 'webcam';
  const streamKey = `live_sk_${randomToken(10).slice(0, 20)}`;
  await prisma.live_streams.updateMany({
    where: { creator_id: me.id, stream_status: 'live' },
    data: { stream_status: 'ended', ended_at: new Date() },
  });
  const stream = await prisma.live_streams.create({
    data: {
      creator_id: me.id,
      organization_id: 1,
      title,
      description: text(input.description, 5000) || null,
      category: text(input.category, 60) || 'Live Streams',
      stream_key: streamKey,
      playback_url: null,
      thumbnail_url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200',
      camera_device_name: text(input.camera_device_name, 150) || 'System Camera & Microphone',
      stream_source_type: sourceType,
      stream_status: 'live',
      started_at: new Date(),
    },
  });
  const playbackUrl = `uploads/live_streams/live_${stream.id}.webm`;
  await prisma.live_streams.update({
    where: { id: stream.id },
    data: { playback_url: playbackUrl, recorded_video_url: playbackUrl },
  });
  await Promise.all([
    unlink(liveChunkPath(stream.id)).catch(() => undefined),
    unlink(liveChunkMimePath(stream.id)).catch(() => undefined),
  ]);
  await auditLog({
    adminId: me.role === 'admin' ? me.id : null,
    action: 'live_stream_started',
    targetType: 'live_stream',
    targetId: stream.id,
    ipAddress: clientIp(request),
  });
  return {
    success: true,
    stream_id: stream.id,
    stream_key: streamKey,
    playback_url: playbackUrl,
    rtmp_ingest_url: LIVE_STREAM_RTMP_INGEST,
    camera_device_name: stream.camera_device_name,
    transport: 'local_chunk',
    message: 'Live broadcast started! Viewers will see your camera as it is uploaded.',
  };
};

export const uploadLiveFrame: ActionHandler = async ({ user, input }) => {
  const id = int(input.stream_id);
  if (id <= 0) throw new ApiError('Invalid stream ID.', 400);
  await requireLiveOwner(user, id);
  const value = input.frame_data ?? input.frame_image;
  let bytes: Buffer | null = null;
  if (typeof value === 'string' && value.startsWith('data:')) {
    const match = /^data:image\/\w+;base64,(.+)$/s.exec(value);
    if (match) bytes = Buffer.from(match[1], 'base64');
  } else if (value && typeof File !== 'undefined' && value instanceof File && value.size > 0) {
    bytes = Buffer.from(await value.arrayBuffer());
  }
  if (!bytes || bytes.length === 0) throw new ApiError('No frame provided.', 400);
  await mkdir(path.join(UPLOAD_ROOT, 'live_streams'), { recursive: true });
  await writeFile(liveFramePath(id), bytes);
  return { success: true };
};

export const uploadLiveChunk: ActionHandler = async ({ user, input }) => {
  const id = int(input.stream_id);
  if (id <= 0) throw new ApiError('Invalid stream ID.', 400);
  await requireLiveOwner(user, id);
  const file = input.video_chunk;
  if (!file || typeof File === 'undefined' || !(file instanceof File) || file.size === 0) {
    throw new ApiError('Chunk upload failed.', 400);
  }
  await mkdir(path.join(UPLOAD_ROOT, 'live_streams'), { recursive: true });
  const target = liveChunkPath(id);
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = text(input.mime_type, 100);
  if (mime) await writeFile(liveChunkMimePath(id), mime);
  if (text(input.is_append, 8) === '1') await appendFile(target, bytes);
  else await writeFile(target, bytes);
  const chunkUrl = `uploads/live_streams/live_${id}.webm`;
  await prisma.live_streams.update({
    where: { id },
    data: { playback_url: chunkUrl, recorded_video_url: chunkUrl },
  }).catch(() => undefined);
  return { success: true, chunk_url: chunkUrl };
};

export const liveSignalSend: ActionHandler = async ({ input }) => {
  const streamId = int(input.stream_id);
  const signalData = text(input.signal_data, 100000);
  if (streamId <= 0 || !signalData) throw new ApiError('Missing signal parameters.', 400);
  const role = ['broadcaster', 'viewer'].includes(text(input.sender_role, 20))
    ? text(input.sender_role, 20)
    : 'viewer';
  const signalType = ['offer', 'answer', 'ice_candidate', 'ping'].includes(text(input.signal_type, 20))
    ? text(input.signal_type, 20)
    : 'offer';
  await prisma.live_stream_signals.create({
    data: {
      stream_id: streamId,
      sender_role: role,
      client_id: text(input.client_id, 64) || `client_${Math.floor(Math.random() * 10000)}`,
      signal_type: signalType,
      signal_data: signalData,
    },
  });
  return { success: true };
};

export const liveSignalPoll: ActionHandler = async ({ url }) => {
  const streamId = int(url.searchParams.get('stream_id'));
  const forRole = text(url.searchParams.get('for_role'), 20) === 'broadcaster' ? 'broadcaster' : 'viewer';
  const senderRole = forRole === 'broadcaster' ? 'viewer' : 'broadcaster';
  const clientId = text(url.searchParams.get('client_id'), 64);
  const afterId = int(url.searchParams.get('after_id'));
  const conditions = ['stream_id = ?', 'sender_role = ?', 'id > ?'];
  const params: unknown[] = [streamId, senderRole, afterId];
  if (forRole === 'viewer') {
    conditions.push("(client_id = ? OR client_id = 'broadcast')");
    params.push(clientId);
  }
  const rows = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT id, stream_id, sender_role, client_id, signal_type, signal_data, created_at
       FROM live_stream_signals WHERE ${conditions.join(' AND ')} ORDER BY id ASC LIMIT 20`,
      ...params,
    ),
  );
  return { signals: rows };
};

export const endLiveStream: ActionHandler = async ({ user, input, request }) => {
  const me = requireMemberOrAdmin(user);
  const id = int(input.stream_id);
  if (id <= 0) throw new ApiError('Invalid stream ID.', 400);
  if (me.role === 'admin') {
    await prisma.live_streams.update({
      where: { id },
      data: { stream_status: 'ended', ended_at: new Date() },
    }).catch(() => undefined);
  } else {
    await prisma.live_streams.updateMany({
      where: { id, creator_id: me.id },
      data: { stream_status: 'ended', ended_at: new Date() },
    });
  }
  await auditLog({
    adminId: me.role === 'admin' ? me.id : null,
    action: 'live_stream_ended',
    targetType: 'live_stream',
    targetId: id,
    ipAddress: clientIp(request),
  });
  return { success: true, message: 'Live broadcast ended and marked in database.' };
};

export const saveEndedLiveStream: ActionHandler = async ({ user, input, request }) => {
  const me = requireMemberOrAdmin(user);
  const id = int(input.stream_id);
  if (id <= 0) throw new ApiError('Invalid stream ID.', 400);
  const stream = await prisma.live_streams.findUnique({ where: { id } });
  if (!stream) throw new ApiError('Stream not found.', 404);
  if (stream.creator_id !== me.id && me.role !== 'admin') throw new ApiError('Unauthorized.', 403);
  const savePublicly = int(input.save_publicly, 1) === 0 ? 0 : 1;
  await prisma.live_streams.update({
    where: { id },
    data: { stream_status: 'ended', is_saved_public: Boolean(savePublicly), ended_at: new Date() },
  });

  if (savePublicly === 1) {
    const chunk = await fileExists(liveChunkPath(id));
    const frame = await fileExists(liveFramePath(id));
    const recordedUrl = chunk.exists
      ? `uploads/live_streams/live_${id}.webm`
      : stream.recorded_video_url || stream.playback_url || '';
    const thumbnail = frame.exists
      ? `uploads/live_streams/frame_${id}.jpg`
      : stream.thumbnail_url || '';
    const seconds = Math.max(10, stream.started_at ? Math.floor((Date.now() - stream.started_at.getTime()) / 1000) : 180);
    const post = await prisma.posts.create({
      data: {
        organization_id: 1,
        user_id: stream.creator_id,
        title: `${stream.title} (Live Replay)`,
        description: `${stream.description || 'Live broadcast replay'} • Recorded live with audio and video.`,
        category: stream.category || 'Live Streams',
        media_type: 'live_replay',
        media_url: recordedUrl,
        thumbnail_url: thumbnail,
        duration_seconds: seconds,
        duration_formatted: formatDuration(seconds),
        is_monetized: true,
        live_stream_id: stream.id,
        visibility: 'published',
      },
    });
    await auditLog({
      adminId: me.role === 'admin' ? me.id : null,
      action: 'live_stream_published_to_posts',
      targetType: 'post',
      targetId: post.id,
      ipAddress: clientIp(request),
    });
    return {
      success: true,
      post_id: post.id,
      message: '🎉 Live stream successfully saved and published as a public video post!',
    };
  }

  await auditLog({
    adminId: me.role === 'admin' ? me.id : null,
    action: 'live_stream_closed_unlisted',
    targetType: 'live_stream',
    targetId: id,
    ipAddress: clientIp(request),
  });
  return { success: true, message: 'Live stream ended without public publication.' };
};

export const getLiveChat: ActionHandler = async ({ url }) => {
  const id = int(url.searchParams.get('stream_id'), 1);
  const rows = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT l.*, u.name AS author_name, u.avatar AS author_avatar, u.role AS author_role
       FROM live_chat_messages l JOIN users u ON l.user_id = u.id
       WHERE l.stream_id = ? AND l.is_deleted = FALSE ORDER BY l.id ASC LIMIT 100`,
      id,
    ),
  );
  return { chat: rows };
};

export const sendLiveChat: ActionHandler = async ({ user, input }) => {
  if (!user) throw new ApiError('Sign in required to chat.', 401);
  const message = text(input.message, 2000).trim();
  if (!message) throw new ApiError('Message cannot be empty.', 400);
  await prisma.live_chat_messages.create({
    data: { stream_id: int(input.stream_id, 1), user_id: user.id, message_text: message },
  });
  return { success: true };
};

export const sendSuperChat: ActionHandler = async ({ user, input }) => {
  if (!user) throw new ApiError('Sign in required to highlight a message.', 401);
  const streamId = int(input.stream_id, 1);
  const message = text(input.message, 2000) || 'Great stream!';
  const colorTier = ['blue', 'green', 'yellow', 'gold', 'orange', 'magenta'].includes(text(input.color_tier, 20))
    ? text(input.color_tier, 20)
    : 'gold';
  await prisma.live_chat_messages.create({
    data: {
      stream_id: streamId,
      user_id: user.id,
      message_type: 'super_chat',
      message_text: message,
      super_chat_amount: 0,
      currency: 'NONE',
      color_tier: colorTier,
      is_pinned: true,
    },
  });
  return { success: true, message: 'Message highlighted for everyone in the live chat.' };
};

export const heartbeatLiveViewer: ActionHandler = async ({ request, user, input }) => {
  const streamId = int(input.stream_id);
  if (streamId <= 0) throw new ApiError('Invalid stream ID.', 400);
  const fallback = clientIp(request) + (request.headers.get('user-agent') || '');
  let token = text(input.viewer_session_token, 100).replace(/[^A-Za-z0-9_-]/g, '');
  if (!token) {
    const { createHash } = await import('node:crypto');
    token = createHash('sha256').update(fallback).digest('hex').slice(0, 32);
  }
  const existing = await prisma.live_stream_viewers.findUnique({ where: { viewer_session_token: token } });
  if (existing) {
    await prisma.live_stream_viewers.update({
      where: { id: existing.id },
      data: { stream_id: streamId, user_id: user?.id ?? null, last_heartbeat_at: new Date() },
    });
  } else {
    await prisma.live_stream_viewers.create({
      data: { stream_id: streamId, user_id: user?.id ?? null, viewer_session_token: token },
    });
  }
  const cutoff = new Date(Date.now() - 45_000);
  await prisma.live_stream_viewers.deleteMany({ where: { last_heartbeat_at: { lt: cutoff } } });
  const count = await prisma.live_stream_viewers.count({ where: { stream_id: streamId } });
  const stream = await prisma.live_streams.findUnique({ where: { id: streamId } });
  await prisma.live_streams.update({
    where: { id: streamId },
    data: { viewer_count: count, peak_viewers: Math.max(count, stream?.peak_viewers ?? 0) },
  }).catch(() => undefined);
  return { success: true, viewer_count: count };
};

export async function readLiveFrame(streamId: number) {
  return readFile(liveFramePath(streamId));
}

export const chunkDirectory = CHUNK_DIR;
