import { readFile, unlink, rm } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '@/lib/db';
import { rawExecute, rawQuery } from '@/lib/raw';
import { ApiError } from '@/lib/http';
import { requireMemberOrAdmin, requireUser } from '@/lib/auth';
import { bool, clientIp, formatDuration, int, randomToken, safeFilename, text } from '@/lib/utils';
import { serialize } from '@/lib/serialize';
import {
  localPathForUrl,
  mergeChunks,
  partPath,
  publishMarkerPath,
  validateRemoteUrl,
  writeUploadFile,
} from '@/lib/storage';
import { downloadAccess } from '../download';
import { enqueueTranscode, transcodeState } from '../transcode';
import type { ActionContext, ActionHandler } from '../types';

type Row = Record<string, unknown>;

const POST_COLUMNS = `
  p.*,
  u.name AS creator_name,
  u.username AS creator_username,
  u.avatar AS creator_avatar,
  u.specialty AS creator_specialty,
  u.gear AS creator_gear,
  u.subscribers_count AS creator_subscribers_count,
  u.followers_count AS creator_followers_count,
  (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS likes_count,
  (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments_count,
  (SELECT COALESCE(SUM(f.quantity), 0) FROM flower_gifts f WHERE f.post_id = p.id) AS flowers_count
`;

const LIVE_COLUMNS = `
  l.*, u.name AS creator_name, u.avatar AS creator_avatar, u.username AS creator_username
`;

function cleanRows(rows: Row[]): Row[] {
  return serialize(rows) as Row[];
}

function sanitizeUploadId(value: unknown): string {
  return text(value, 64).replace(/[^a-f0-9]/gi, '').toLowerCase();
}

function sniffMime(buffer: Buffer, declared = ''): string {
  const start = buffer.subarray(0, 16).toString('latin1');
  if (buffer.length > 8 && start.slice(4, 8) === 'ftyp') return 'video/mp4';
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) return 'video/webm';
  if (buffer[0] === 0x89 && start.slice(1, 4) === 'PNG') return 'image/png';
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'image/jpeg';
  if (start.slice(0, 6) === 'GIF87a' || start.slice(0, 6) === 'GIF89a') return 'image/gif';
  if (start.slice(8, 12) === 'WEBP') return 'image/webp';
  return declared.split(';')[0] || '';
}

function extensionFor(mime: string, fallbackName: string): string {
  const ext = path.extname(fallbackName).toLowerCase();
  if (mime === 'video/mp4') return ext || 'mp4';
  if (mime === 'video/webm') return ext || 'webm';
  if (mime === 'video/quicktime') return ext || 'mov';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/gif') return 'gif';
  if (mime === 'image/webp') return 'webp';
  return ext && /^\.[a-z0-9]{2,5}$/.test(ext) ? ext : 'bin';
}

function resolveMediaType(explicit: string, mime: string, durationSeconds: number): string {
  if (mime.startsWith('image/')) return 'image';
  if (explicit === 'image') return 'image';
  if (explicit === 'short_video' || explicit === 'long_video' || explicit === 'live_replay') return explicit;
  if (durationSeconds > 0 && durationSeconds <= 60) return 'short_video';
  if (durationSeconds === 0) return 'image';
  return 'long_video';
}

async function userFlags(ctx: ActionContext, rows: Row[]) {
  if (!ctx.user || rows.length === 0) {
    for (const row of rows) {
      row.is_liked = false;
      row.is_disliked = false;
      row.is_watch_later = false;
      row.is_subscribed = false;
      row.is_following = false;
    }
    return;
  }
  const ids = rows.map((r) => int(r.id));
  const postIds = ids;
  const creatorIds = [...new Set(rows.map((r) => int(r.user_id)))];
  const [liked, disliked, saved, subscriptions, follows] = await Promise.all([
    prisma.likes.findMany({ where: { user_id: ctx.user.id, post_id: { in: postIds } }, select: { post_id: true } }),
    prisma.dislikes.findMany({ where: { user_id: ctx.user.id, post_id: { in: postIds } }, select: { post_id: true } }),
    prisma.watch_later.findMany({ where: { user_id: ctx.user.id, post_id: { in: postIds } }, select: { post_id: true } }),
    prisma.subscriptions.findMany({ where: { subscriber_id: ctx.user.id, creator_id: { in: creatorIds } }, select: { creator_id: true } }),
    prisma.follows.findMany({ where: { follower_id: ctx.user.id, following_id: { in: creatorIds } }, select: { following_id: true } }),
  ]);
  const likedSet = new Set(liked.map((r) => r.post_id));
  const dislikedSet = new Set(disliked.map((r) => r.post_id));
  const savedSet = new Set(saved.map((r) => r.post_id));
  const subSet = new Set(subscriptions.map((r) => r.creator_id));
  const followSet = new Set(follows.map((r) => r.following_id));
  for (const row of rows) {
    row.is_liked = likedSet.has(int(row.id));
    row.is_disliked = dislikedSet.has(int(row.id));
    row.is_watch_later = savedSet.has(int(row.id));
    row.is_subscribed = subSet.has(int(row.user_id));
    row.is_following = followSet.has(int(row.user_id));
  }
}

export const getPosts: ActionHandler = async ({ url, user, request }) => {
  const params: unknown[] = [];
  const where: string[] = [];
  void request;

  if (user?.role !== 'admin') {
    if (user) {
      where.push(`(p.visibility = 'published' OR p.user_id = ?)`);
      params.push(user.id);
    } else {
      where.push(`p.visibility = 'published'`);
    }
  }

  const feed = text(url.searchParams.get('feed'), 40);
  if (feed === 'mine') {
    if (user) {
      where.push('p.user_id = ?');
      params.push(user.id);
    } else where.push('1 = 0');
  } else if (feed === 'subscriptions') {
    if (user) {
      where.push('p.user_id IN (SELECT creator_id FROM subscriptions WHERE subscriber_id = ?)');
      params.push(user.id);
    } else where.push('1 = 0');
  } else if (feed === 'history') {
    if (user) {
      where.push('p.id IN (SELECT post_id FROM watch_history WHERE user_id = ?)');
      params.push(user.id);
    } else where.push('1 = 0');
  } else if (feed === 'watch_later') {
    if (user) {
      where.push('p.id IN (SELECT post_id FROM watch_later WHERE user_id = ?)');
      params.push(user.id);
    } else where.push('1 = 0');
  }

  const type = text(url.searchParams.get('type'), 30);
  if (['image', 'short_video', 'long_video', 'live_replay'].includes(type)) {
    where.push('p.media_type = ?');
    params.push(type);
  }
  const category = text(url.searchParams.get('category'), 60);
  if (category && category !== 'All' && category !== 'Live Streams') {
    where.push('p.category = ?');
    params.push(category);
  }
  const creatorId = int(url.searchParams.get('creator_id'));
  if (creatorId > 0) {
    where.push('p.user_id = ?');
    params.push(creatorId);
  }
  const search = text(url.searchParams.get('search'), 200).trim();
  if (search) {
    where.push('(LOWER(p.title) LIKE LOWER(?) OR LOWER(p.description) LIKE LOWER(?) OR LOWER(u.name) LIKE LOWER(?) OR LOWER(p.category) LIKE LOWER(?))');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }

  const sql = `SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON p.user_id = u.id ${
    where.length ? `WHERE ${where.join(' AND ')}` : ''
  } ORDER BY p.id DESC`;
  const rows = cleanRows(await rawQuery<Row[]>(sql, ...params));
  await userFlags({ url, user, request, input: {} }, rows);

  const liveRows = cleanRows(
    await rawQuery<Row[]>(
      `SELECT ${LIVE_COLUMNS} FROM live_streams l JOIN users u ON l.creator_id = u.id
       WHERE l.stream_status = 'live' AND l.moderation_status = 'active' ORDER BY l.id DESC LIMIT 1`,
    ),
  );
  return { posts: rows, active_live_stream: liveRows[0] ?? null };
};

export const getPostDetails: ActionHandler = async ({ url, user }) => {
  const id = int(url.searchParams.get('id'));
  if (id <= 0) throw new ApiError('Invalid post ID.', 400);
  const rows = cleanRows(
    await rawQuery<Row[]>(
      `SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON p.user_id = u.id WHERE p.id = ? LIMIT 1`,
      id,
    ),
  );
  const post = rows[0];
  if (!post) throw new ApiError('Post not found.', 404);
  if (post.visibility === 'draft' && user?.role !== 'admin' && int(post.user_id) !== user?.id) {
    throw new ApiError('Post not found.', 404);
  }
  await userFlags({ url, user, request: new Request('http://local'), input: {} }, [post]);
  post.dislikes_count = await prisma.dislikes.count({ where: { post_id: id } });

  const renditions = serialize(
    await prisma.post_renditions.findMany({
      where: { post_id: id, verified: true },
      orderBy: [{ is_source: 'desc' }, { short_side: 'desc' }, { id: 'asc' }],
    }),
  ) as Row[];
  const sourceRow = renditions.find((r) => bool(r.is_source));
  const qualities: Row[] = [
    {
      profile: 'source',
      label: sourceRow?.label || 'Original file',
      width: int(sourceRow?.width ?? post.width ?? 0),
      height: int(sourceRow?.height ?? post.height ?? 0),
      bitrate_kbps: int(sourceRow?.bitrate_kbps ?? 0),
      filesize_bytes: int(sourceRow?.filesize_bytes ?? 0),
      media_url: post.media_url,
      is_source: 1,
    },
    ...renditions
      .filter((r) => !bool(r.is_source))
      .map((r) => ({
        profile: r.profile,
        label: r.label,
        width: int(r.width),
        height: int(r.height),
        bitrate_kbps: int(r.bitrate_kbps),
        filesize_bytes: Number(r.filesize_bytes),
        media_url: r.media_url,
        rendition_id: int(r.id),
        is_source: 0,
      })),
  ];

  const access = await downloadAccess(user);
  const download = user
    ? { allowed: access.allowed, status: access.status, reason: access.reason }
    : { allowed: false, status: 'none', reason: 'Please sign in to download productions.' };

  const related = cleanRows(
    await rawQuery<Row[]>(
      `SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON p.user_id = u.id
       WHERE p.id != ? AND (p.category = ? OR p.media_type = ?) AND p.visibility = 'published'
       ORDER BY p.views DESC, p.id DESC LIMIT 6`,
      id,
      post.category,
      post.media_type,
    ),
  );

  return {
    post,
    related,
    qualities,
    transcode: { ...(await transcodeState(id)), can_manage: user?.role === 'admin' || int(post.user_id) === user?.id },
    download,
  };
};

export const createPost: ActionHandler = async ({ user, input }) => {
  const member = requireMemberOrAdmin(user);
  const title = text(input.title, 200).trim();
  if (!title) throw new ApiError('Production title is required.', 400);

  const uploadId = sanitizeUploadId(input.chunk_upload_id ?? input.publish_token);
  const markerPath = uploadId ? await publishMarkerPath(member.id, uploadId) : null;
  if (markerPath) {
    try {
      const marker = JSON.parse(await readFile(markerPath, 'utf8')) as { post_id?: number };
      if (marker.post_id) {
        const existing = await prisma.posts.findFirst({ where: { id: marker.post_id, user_id: member.id } });
        if (existing) {
          return {
            success: true,
            post_id: existing.id,
            media_type: existing.media_type,
            duplicate: true,
            message: 'Production published successfully to ASYVMEDIA!',
          };
        }
      }
    } catch {
      // No marker yet.
    }
  }

  let mediaUrl = text(input.media_url, 2000).trim();
  let thumbnailUrl = text(input.thumbnail_url, 2000).trim();
  let mime = '';
  let durationSeconds = Math.max(0, int(input.duration_seconds));
  let declaredName = text(input.chunk_original_name, 200) || 'media';

  const file = input.media_file;
  if (file && typeof File !== 'undefined' && file instanceof File && file.size > 0) {
    declaredName = safeFilename(file.name || declaredName);
    const buffer = Buffer.from(await file.arrayBuffer());
    mime = sniffMime(buffer, file.type);
    if (!mime.startsWith('image/') && !mime.startsWith('video/')) {
      throw new ApiError('Unsupported file format. Please upload an image or video file.', 400);
    }
    const folder = mime.startsWith('image/') ? 'images' : 'videos';
    const name = `media_${Date.now()}_${randomToken(6)}.${extensionFor(mime, declaredName)}`;
    const saved = await writeUploadFile(folder, name, buffer);
    mediaUrl = saved.url;
  } else if (uploadId && /^[a-f0-9]{32}$/.test(uploadId)) {
    const part = await partPath(member.id, uploadId);
    let buffer: Buffer;
    try {
      buffer = await readFile(part);
    } catch {
      throw new ApiError('Uploaded file was not found on the server. Please select it again and retry.', 400);
    }
    const expectedSize = int(input.chunk_total_size);
    if (expectedSize > 0 && buffer.length !== expectedSize) {
      throw new ApiError('Upload incomplete. Please try again.', 409);
    }
    mime = sniffMime(buffer);
    if (!mime.startsWith('image/') && !mime.startsWith('video/')) {
      await unlink(part).catch(() => undefined);
      throw new ApiError('Unsupported file format. Please upload a video or image file.', 400);
    }
    const folder = mime.startsWith('image/') ? 'images' : 'videos';
    const name = `media_${Date.now()}_${randomToken(6)}.${extensionFor(mime, declaredName)}`;
    const saved = await writeUploadFile(folder, name, buffer);
    mediaUrl = saved.url;
    await unlink(part).catch(() => undefined);
  }

  if (!mediaUrl) throw new ApiError('Please provide a media file or valid direct URL.', 400);
  if (/^https?:\/\//i.test(mediaUrl)) {
    const problem = validateRemoteUrl(mediaUrl);
    if (problem) throw new ApiError(problem, 400);
  }

  const explicit = text(input.media_type, 30);
  const mediaType = resolveMediaType(explicit, mime, durationSeconds);
  if (mediaType === 'image') durationSeconds = 0;
  if (mediaType === 'short_video' && durationSeconds === 0) durationSeconds = 15;
  const visibility = text(input.visibility, 20).trim().toLowerCase() === 'draft' ? 'draft' : 'published';
  if (mediaType === 'image') thumbnailUrl = thumbnailUrl || mediaUrl;
  else if (mediaType === 'short_video') {
    thumbnailUrl =
      thumbnailUrl || 'https://images.unsplash.com/photo-1517649763962-0c623266ddc0?w=800';
  } else {
    thumbnailUrl =
      thumbnailUrl || 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=800';
  }

  const created = await prisma.posts.create({
    data: {
      organization_id: 1,
      user_id: member.id,
      title,
      description: text(input.description, 5000) || null,
      category: text(input.category, 60) || 'General',
      media_type: mediaType,
      media_url: mediaUrl,
      thumbnail_url: thumbnailUrl,
      duration_seconds: durationSeconds,
      duration_formatted: mediaType === 'image' ? 'Exhibition' : formatDuration(durationSeconds),
      visibility,
    },
  });

  if (markerPath) {
    await import('node:fs/promises').then((fs) =>
      fs.writeFile(markerPath, JSON.stringify({ post_id: created.id, media_url: mediaUrl }), 'utf8'),
    );
  }

  let transcode: unknown = null;
  if (visibility === 'published' && mediaType !== 'image' && localPathForUrl(mediaUrl)) {
    transcode = await enqueueTranscode(created.id, member.id, mediaUrl).catch(() => null);
  }

  return {
    success: true,
    post_id: created.id,
    media_type: mediaType,
    visibility,
    transcode,
    message:
      visibility === 'draft'
        ? 'Saved as a private draft. It will not appear in the public feed until you publish it.'
        : 'Production published successfully to ASYVMEDIA!',
  };
};

export const deletePost: ActionHandler = async ({ user, input, request }) => {
  const member = requireMemberOrAdmin(user);
  const id = int(input.post_id);
  if (id <= 0) throw new ApiError('Invalid post ID.', 400);
  const post = await prisma.posts.findUnique({ where: { id } });
  if (!post) return { success: true, message: 'Production removed.' };
  if (member.role !== 'admin' && post.user_id !== member.id) throw new ApiError('Authorization required.', 403);

  const renditionDir = path.join(process.cwd(), '..', 'uploads', 'renditions', `p${id}`);
  await rm(renditionDir, { recursive: true, force: true }).catch(() => undefined);
  await prisma.$transaction([
    prisma.likes.deleteMany({ where: { post_id: id } }),
    prisma.dislikes.deleteMany({ where: { post_id: id } }),
    prisma.comments.deleteMany({ where: { post_id: id } }),
    prisma.watch_later.deleteMany({ where: { post_id: id } }),
    prisma.watch_history.deleteMany({ where: { post_id: id } }),
    prisma.flower_gifts.deleteMany({ where: { post_id: id } }),
    prisma.post_renditions.deleteMany({ where: { post_id: id } }),
    prisma.transcode_jobs.deleteMany({ where: { post_id: id } }),
    prisma.download_logs.deleteMany({ where: { post_id: id } }),
    prisma.posts.delete({ where: { id } }),
  ]);
  void clientIp(request);
  return { success: true, message: 'Production removed.' };
};

export const setPostVisibility: ActionHandler = async ({ user, input }) => {
  const member = requireMemberOrAdmin(user);
  const id = int(input.post_id);
  if (id <= 0) throw new ApiError('Invalid post ID.', 400);
  const post = await prisma.posts.findUnique({ where: { id } });
  if (!post) throw new ApiError('Post not found.', 404);
  if (member.role !== 'admin' && post.user_id !== member.id) {
    throw new ApiError('You can only change your own productions.', 403);
  }
  const visibility = text(input.visibility, 20).trim().toLowerCase() === 'draft' ? 'draft' : 'published';
  const updated = await prisma.posts.update({ where: { id }, data: { visibility } });
  if (visibility === 'published' && updated.media_type !== 'image' && localPathForUrl(updated.media_url)) {
    await enqueueTranscode(id, member.id, updated.media_url).catch(() => undefined);
  }
  return {
    success: true,
    visibility,
    message: visibility === 'published' ? 'Production is now public.' : 'Production moved to private drafts.',
  };
};

export const recordView: ActionHandler = async ({ user, input }) => {
  const id = int(input.post_id);
  if (id <= 0) throw new ApiError('Invalid post ID.', 400);
  const seconds = int(input.seconds_watched, 30);
  await rawExecute(
    'UPDATE posts SET views = views + 1, watch_time_seconds = watch_time_seconds + ? WHERE id = ?',
    seconds,
    id,
  );
  if (user) {
    const existing = await prisma.watch_history.findUnique({
      where: { user_id_post_id: { user_id: user.id, post_id: id } },
    });
    if (existing) {
      await prisma.watch_history.update({ where: { id: existing.id }, data: { watched_at: new Date() } });
    } else {
      await prisma.watch_history.create({ data: { user_id: user.id, post_id: id } });
    }
  }
  return { success: true };
};

export const toggleLike: ActionHandler = async ({ user, input }) => {
  const member = requireUser(user);
  const postId = int(input.post_id);
  if (postId <= 0) throw new ApiError('Invalid post ID.', 400);
  const existing = await prisma.likes.findUnique({
    where: { post_id_user_id: { post_id: postId, user_id: member.id } },
  });
  let isLiked: boolean;
  if (existing) {
    await prisma.likes.delete({ where: { id: existing.id } });
    isLiked = false;
  } else {
    await prisma.likes.create({ data: { post_id: postId, user_id: member.id } });
    await prisma.dislikes.deleteMany({ where: { post_id: postId, user_id: member.id } });
    isLiked = true;
    const post = await prisma.posts.findUnique({ where: { id: postId } });
    if (post && post.user_id !== member.id) {
      await prisma.notifications.create({
        data: {
          user_id: post.user_id,
          sender_id: member.id,
          type: 'like',
          title: 'New Like on your Production',
          message: `${member.name} liked your production: ${post.title}`,
          link: `index.php?post=${postId}`,
        },
      });
    }
  }
  return {
    success: true,
    is_liked: isLiked,
    likes_count: await prisma.likes.count({ where: { post_id: postId } }),
    dislikes_count: await prisma.dislikes.count({ where: { post_id: postId } }),
  };
};

export const toggleDislike: ActionHandler = async ({ user, input }) => {
  const member = requireUser(user);
  const postId = int(input.post_id);
  if (postId <= 0) throw new ApiError('Invalid post ID.', 400);
  const existing = await prisma.dislikes.findUnique({
    where: { post_id_user_id: { post_id: postId, user_id: member.id } },
  });
  let isDisliked: boolean;
  if (existing) {
    await prisma.dislikes.delete({ where: { id: existing.id } });
    isDisliked = false;
  } else {
    await prisma.dislikes.create({ data: { post_id: postId, user_id: member.id } });
    await prisma.likes.deleteMany({ where: { post_id: postId, user_id: member.id } });
    isDisliked = true;
  }
  return {
    success: true,
    is_disliked: isDisliked,
    dislikes_count: await prisma.dislikes.count({ where: { post_id: postId } }),
    likes_count: await prisma.likes.count({ where: { post_id: postId } }),
  };
};

export const toggleSubscribe: ActionHandler = async ({ user, input }) => {
  const member = requireUser(user);
  if (member.role !== 'member' && member.role !== 'admin') {
    throw new ApiError('Subscriptions are available to ASYVMEDIA members only.', 403);
  }
  const creatorId = int(input.creator_id);
  if (creatorId <= 0 || creatorId === member.id) throw new ApiError('Invalid channel selected.', 400);
  const existing = await prisma.subscriptions.findUnique({
    where: { subscriber_id_creator_id: { subscriber_id: member.id, creator_id: creatorId } },
  });
  let subscribed = false;
  if (existing) {
    await prisma.subscriptions.delete({ where: { id: existing.id } });
    await rawExecute(
      'UPDATE users SET subscribers_count = GREATEST(0, subscribers_count - 1) WHERE id = ?',
      creatorId,
    );
  } else {
    await prisma.subscriptions.create({ data: { subscriber_id: member.id, creator_id: creatorId } });
    await rawExecute('UPDATE users SET subscribers_count = subscribers_count + 1 WHERE id = ?', creatorId);
    await prisma.notifications.create({
      data: {
        user_id: creatorId,
        sender_id: member.id,
        type: 'subscribe',
        title: 'New Channel Subscriber',
        message: `${member.name} subscribed to your channel!`,
        link: 'index.php',
      },
    });
    subscribed = true;
  }
  const creator = await prisma.users.findUnique({ where: { id: creatorId } });
  return { success: true, is_subscribed: subscribed, subscribers_count: creator?.subscribers_count ?? 0 };
};

export const toggleFollow: ActionHandler = async ({ user, input }) => {
  const member = requireUser(user);
  const target = int(input.following_id ?? input.creator_id);
  if (target <= 0 || target === member.id) throw new ApiError('Invalid creator selected.', 400);
  const creator = await prisma.users.findUnique({ where: { id: target } });
  if (!creator || !['member', 'admin'].includes(creator.role)) throw new ApiError('Creator not found.', 404);
  const existing = await prisma.follows.findUnique({
    where: { follower_id_following_id: { follower_id: member.id, following_id: target } },
  });
  let following = false;
  if (existing) {
    await prisma.follows.delete({ where: { id: existing.id } });
    await rawExecute('UPDATE users SET followers_count = GREATEST(0, followers_count - 1) WHERE id = ?', target);
  } else {
    await prisma.follows.create({ data: { follower_id: member.id, following_id: target } });
    await rawExecute('UPDATE users SET followers_count = followers_count + 1 WHERE id = ?', target);
    await prisma.notifications.create({
      data: {
        user_id: target,
        sender_id: member.id,
        type: 'follow',
        title: 'New Follower',
        message: `${member.name} started following you!`,
        link: 'index.php',
      },
    });
    following = true;
  }
  const fresh = await prisma.users.findUnique({ where: { id: target } });
  return { success: true, is_following: following, followers_count: fresh?.followers_count ?? 0 };
};

export const toggleWatchLater: ActionHandler = async ({ user, input }) => {
  const member = requireUser(user);
  const postId = int(input.post_id);
  if (postId <= 0) throw new ApiError('Invalid post ID.', 400);
  const existing = await prisma.watch_later.findUnique({
    where: { user_id_post_id: { user_id: member.id, post_id: postId } },
  });
  if (existing) await prisma.watch_later.delete({ where: { id: existing.id } });
  else await prisma.watch_later.create({ data: { user_id: member.id, post_id: postId } });
  return { success: true, is_saved: !existing };
};

export const getComments: ActionHandler = async ({ url }) => {
  const postId = int(url.searchParams.get('post_id'));
  if (postId <= 0) throw new ApiError('Invalid post ID.', 400);
  const rows = serialize(
    await rawQuery<Row[]>(
      `SELECT c.*, u.name AS author_name, u.avatar AS author_avatar, u.role AS author_role
       FROM comments c JOIN users u ON c.user_id = u.id WHERE c.post_id = ? ORDER BY c.id DESC`,
      postId,
    ),
  );
  return { comments: rows };
};

export const addComment: ActionHandler = async ({ user, input }) => {
  const member = requireUser(user);
  const postId = int(input.post_id);
  const commentText = text(input.comment_text, 5000).trim();
  if (postId <= 0 || !commentText) throw new ApiError('Comment cannot be empty.', 400);
  const created = await prisma.comments.create({
    data: { post_id: postId, user_id: member.id, comment_text: commentText },
  });
  return {
    success: true,
    comment: {
      ...serialize(created),
      author_name: member.name,
      author_avatar: member.avatar,
      created_at: 'Just now',
    },
  };
};

export { mergeChunks };
