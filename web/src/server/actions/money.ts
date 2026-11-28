import { prisma } from '@/lib/db';
import { rawQuery } from '@/lib/raw';
import { ApiError } from '@/lib/http';
import { requireMemberOrAdmin, requireUser } from '@/lib/auth';
import { auditLog, clientIp, int, safeFilename, text } from '@/lib/utils';
import { fileInfo, validateRemoteUrl, writeUploadFile } from '@/lib/storage';
import { serialize } from '@/lib/serialize';
import type { ActionHandler } from '../types';

const MAX_PROFILE_PHOTO_BYTES = 8 * 1024 * 1024;

function imageExtension(bytes: Buffer): string {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(png)) return 'png';
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpg';
  if (bytes.length >= 4 && bytes.subarray(0, 4).toString('latin1') === 'GIF8') return 'gif';
  if (
    bytes.length >= 12
    && bytes.subarray(0, 4).toString('latin1') === 'RIFF'
    && bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  ) return 'webp';
  throw new ApiError('Unsupported photo format. Use JPG, PNG, WEBP or GIF.', 415);
}

async function resolveProfilePhoto(input: Record<string, unknown>, userId: number): Promise<string | undefined> {
  const file = input.avatar_file;
  const rawUrl = text(input.avatar_url, 2000).trim();
  const hasFile = Boolean(file && typeof File !== 'undefined' && file instanceof File && file.size > 0);
  if (hasFile && rawUrl) {
    throw new ApiError('Choose either a photo from your computer or a photo URL, not both.', 400);
  }

  if (hasFile) {
    const upload = file as File;
    if (upload.size > MAX_PROFILE_PHOTO_BYTES) {
      throw new ApiError('Profile photo must be 8 MB or smaller.', 413);
    }
    const bytes = Buffer.from(await upload.arrayBuffer());
    const extension = imageExtension(bytes);
    const filename = `avatar_${userId}_${Date.now()}.${extension}`;
    const saved = await writeUploadFile('images', safeFilename(filename), bytes);
    return saved.url;
  }

  if (!rawUrl) return undefined;

  // Same-app media paths are safe to reuse without an outbound fetch.
  if (/^\/(uploads|media)\//i.test(rawUrl)) {
    const storedUrl = rawUrl.replace(/^\/media\//i, 'uploads/').replace(/^\/uploads\//i, 'uploads/');
    const info = await fileInfo(storedUrl);
    if (!info || !info.mime.startsWith('image/')) {
      throw new ApiError('That app image could not be found. Use a direct image link.', 422);
    }
    return rawUrl;
  }

  const problem = validateRemoteUrl(rawUrl);
  if (problem) throw new ApiError(problem, 400);
  try {
    const response = await fetch(rawUrl, {
      headers: { Range: 'bytes=0-64' },
      redirect: 'follow',
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status !== 200 && response.status !== 206) {
      throw new ApiError(`Photo URL returned HTTP ${response.status}. Use a direct image link.`, 422);
    }
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/') || contentType.includes('html') || contentType.includes('text/')) {
      throw new ApiError('That URL does not serve an image. Use a direct image link.', 422);
    }
    const length = Number(response.headers.get('content-length'));
    if (Number.isFinite(length) && length > MAX_PROFILE_PHOTO_BYTES) {
      throw new ApiError('Profile photo must be 8 MB or smaller.', 413);
    }
    await response.body?.cancel?.();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('Could not verify that photo URL. Use a direct image link.', 422);
  }
  return rawUrl;
}

export const getCreatorMonetizationOverview: ActionHandler = async ({ user, request }) => {
  if (!user) throw new ApiError('Authentication required.', 401);
  const row = await prisma.creator_monetization.findUnique({ where: { creator_id: user.id } });
  const ledger = serialize(
    await prisma.creator_revenue_events.findMany({
      where: { creator_id: user.id },
      orderBy: { id: 'desc' },
      take: 20,
    }),
  );
  const revenueByStream: Record<string, number> = {
    long_video: 0,
    short_video: 0,
    super_chat: 0,
    super_thanks: 0,
    channel_membership: 0,
    advertisement: 0,
  };
  ledger.forEach((event) => {
    const key = String(event.content_type ?? 'advertisement');
    revenueByStream[key] = Number(revenueByStream[key] ?? 0) + Number(event.creator_share_amount ?? 0);
  });
  const monetization = row
    ? serialize(row)
    : {
        status: 'not_applied',
        confirmed_earnings: 0,
        available_payout: 0,
        pending_earnings: 0,
        total_estimated_earnings: 0,
        total_paid_out: 0,
        currency: 'USD',
      };
  void clientIp(request);
  return {
    success: true,
    monetization,
    requirements: { min_subscribers: 500, min_watch_hours: 3000, min_shorts_views: 3000000 },
    metrics: {
      current_subscribers: user.subscribers_count,
      current_watch_hours: Number(user.watch_hours_total),
      current_shorts_views: Number(user.shorts_views_total),
    },
    revenue_by_stream: revenueByStream,
    ledger_events: ledger,
    payout_history: serialize(
      await prisma.payout_requests.findMany({ where: { creator_id: user.id }, orderBy: { id: 'desc' } }),
    ),
  };
};

export const applyForMonetization: ActionHandler = async ({ user }) => {
  const me = requireMemberOrAdmin(user);
  const qualifies = Number(me.subscribers_count ?? 0) >= 500
    && Number(me.watch_hours_total ?? 0) >= 3000
    && Number(me.shorts_views_total ?? 0) >= 3000000;
  const status = qualifies ? 'approved' : 'pending_review';
  const existing = await prisma.creator_monetization.findUnique({ where: { creator_id: me.id } });
  if (existing) await prisma.creator_monetization.update({ where: { id: existing.id }, data: { status } });
  else await prisma.creator_monetization.create({ data: { creator_id: me.id, organization_id: 1, status } });
  return {
    success: true,
    status,
    message: qualifies
      ? 'Partner program requirements met. Monetization status approved.'
      : 'Application received. Requirements are still pending review.',
  };
};

export const requestCreatorPayout: ActionHandler = async ({ user, input, request }) => {
  const me = requireUser(user);
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount < 50) {
    throw new ApiError('Minimum payout request is $50.00 USD.', 400);
  }
  const monetization = await prisma.creator_monetization.findUnique({ where: { creator_id: me.id } });
  const available = Number(monetization?.available_payout ?? 0);
  if (amount > available) {
    throw new ApiError(`You can request up to $${available.toFixed(2)} USD.`, 400);
  }
  const ref = `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(Math.random() * 10000)}`;
  await prisma.payout_requests.create({
    data: {
      request_ref: ref,
      creator_id: me.id,
      amount,
      currency: 'USD',
      status: 'requested',
      admin_notes: text(input.payout_account_details, 2000) || null,
    },
  });
  await auditLog({
    adminId: me.id,
    action: 'creator_payout_requested',
    targetType: 'payout_request',
    targetId: ref,
    newState: { amount, account: text(input.payout_account_details, 2000) },
    ipAddress: clientIp(request),
  });
  return {
    success: true,
    request_ref: ref,
    message: `Payout request #${ref} recorded. An administrator will complete payment outside this app and update the request status.`,
  };
};

export const sendSuperThanks: ActionHandler = async ({ user, input }) => {
  if (!user) throw new ApiError('Please sign in to send appreciation.', 401);
  const postId = int(input.post_id);
  const message = text(input.message, 500).trim();
  if (postId <= 0) throw new ApiError('Invalid post.', 400);
  const post = await prisma.posts.findUnique({ where: { id: postId } });
  if (!post) throw new ApiError('Post not found.', 404);
  await prisma.notifications.create({
    data: {
      user_id: post.user_id,
      sender_id: user.id,
      type: 'like',
      title: 'Appreciation on your production',
      message: message || `${user.name} appreciated: ${post.title}`,
      link: `index.php?post=${postId}`,
    },
  });
  return {
    success: true,
    message: 'Your appreciation message was sent to the creator.',
  };
};

export const sendFlowers: ActionHandler = async ({ user, input }) => {
  const me = requireUser(user);
  const postId = int(input.post_id);
  if (postId <= 0) throw new ApiError('Invalid post ID.', 400);
  const post = await prisma.posts.findUnique({ where: { id: postId } });
  if (!post) throw new ApiError('Post not found.', 404);
  const quantity = Math.min(999, Math.max(1, int(input.quantity, 1)));
  const message = text(input.message, 255) || null;
  await prisma.flower_gifts.create({
    data: { post_id: postId, creator_id: post.user_id, sender_id: me.id, quantity, message },
  });
  if (post.user_id !== me.id) {
    await prisma.notifications.create({
      data: {
        user_id: post.user_id,
        sender_id: me.id,
        type: 'like',
        title: '🌸 New Flowers on your Production',
        message: `${me.name} sent ${quantity} flower(s) to: ${post.title}`,
        link: `index.php?post=${postId}`,
      },
    });
  }
  const total = await prisma.flower_gifts.aggregate({ where: { post_id: postId }, _sum: { quantity: true } });
  return {
    success: true,
    flowers_count: total._sum.quantity ?? 0,
    message: `🌸 ${quantity} flower(s) sent to the creator!`,
  };
};

export const getMemberDashboardData: ActionHandler = async ({ user }) => {
  const me = requireUser(user);
  const posts = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT p.*, (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS likes_count,
              (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments_count
       FROM posts p WHERE p.user_id = ? ORDER BY p.id DESC`,
      me.id,
    ),
  ) as Record<string, unknown>[];
  const totals = posts.reduce<{ views: number; likes: number; published: number; draft: number }>(
    (acc, post) => {
      acc.views += Number(post.views ?? 0);
      acc.likes += Number(post.likes_count ?? 0);
      if (post.visibility === 'published') acc.published += 1;
      else acc.draft += 1;
      return acc;
    },
    { views: 0, likes: 0, published: 0, draft: 0 },
  );
  const recentComments = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT c.*, u.name AS commenter_name, p.title AS post_title FROM comments c
       JOIN users u ON c.user_id = u.id JOIN posts p ON c.post_id = p.id
       WHERE p.user_id = ? ORDER BY c.id DESC LIMIT 10`,
      me.id,
    ),
  );
  const subscribers = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT u.id, u.name, u.avatar FROM subscriptions s JOIN users u ON s.subscriber_id = u.id
       WHERE s.creator_id = ? ORDER BY s.id DESC LIMIT 20`,
      me.id,
    ),
  );
  return {
    success: true,
    stats: {
      total_posts: posts.length,
      published_posts: totals.published,
      draft_posts: totals.draft,
      total_views: totals.views,
      total_likes: totals.likes,
      subscribers_count: me.subscribers_count,
    },
    posts,
    recent_comments: recentComments,
    subscribers,
  };
};

export const updateMemberProfile: ActionHandler = async ({ user, input }) => {
  const me = requireUser(user);
  const avatar = await resolveProfilePhoto(input, me.id);
  const updated = await prisma.users.update({
    where: { id: me.id },
    data: {
      name: text(input.name, 100) || me.name,
      specialty: text(input.specialty, 100) || me.specialty || '',
      gear: text(input.gear, 250) || me.gear || '',
      bio: text(input.bio, 5000) || me.bio || '',
      ...(avatar !== undefined ? { avatar } : {}),
    },
  });
  return { success: true, message: 'Profile updated successfully.', user: serialize(updated) };
};
