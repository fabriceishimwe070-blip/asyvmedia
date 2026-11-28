import { prisma } from '@/lib/db';
import { rawQuery } from '@/lib/raw';
import { ApiError } from '@/lib/http';
import { requireAdmin, requireUser } from '@/lib/auth';
import { QUALITY_TIERS } from '@/lib/constants';
import { auditLog, clientIp, int, randomToken, text } from '@/lib/utils';
import { serialize } from '@/lib/serialize';
import { binaryPath, enqueueTranscode, engineAvailable, engineRequirement, transcodeState } from '../transcode';
import { runTranscodeJob } from '../../../worker/engine';
import type { ActionHandler } from '../types';

function engineInfo(admin: boolean) {
  const ffmpeg = binaryPath('ffmpeg');
  const ffprobe = binaryPath('ffprobe');
  const info: Record<string, unknown> = {
    available: Boolean(ffmpeg && ffprobe),
    tiers: QUALITY_TIERS,
    exec_enabled: true,
  };
  if (ffmpeg && ffprobe) {
    info.ffmpeg_found = true;
    info.ffprobe_found = true;
  } else {
    info.requirement = engineRequirement();
    info.ffmpeg_found = Boolean(ffmpeg);
    info.ffprobe_found = Boolean(ffprobe);
  }
  if (admin) {
    info.ffmpeg_path = ffmpeg;
    info.ffprobe_path = ffprobe;
    info.rendition_dir = 'uploads/renditions';
  }
  return info;
}

export const mediaEngineStatus: ActionHandler = async ({ user, url }) => {
  const isAdmin = user?.role === 'admin';
  return { engine: engineInfo(isAdmin) };
};

export const transcodeStatus: ActionHandler = async ({ url }) => {
  const id = int(url.searchParams.get('post_id'));
  if (id <= 0) throw new ApiError('Invalid post ID.', 400);
  const post = await prisma.posts.findUnique({ where: { id } });
  if (!post) throw new ApiError('Post not found.', 404);
  const renditions = serialize(
    await prisma.post_renditions.findMany({ where: { post_id: id, verified: true }, orderBy: { id: 'asc' } }),
  );
  return {
    renditions,
    transcode: await transcodeState(id),
    engine_available: engineAvailable(),
  };
};

export const transcodeRun: ActionHandler = async ({ user, url, input, request }) => {
  const jobId = int(input.job_id ?? url.searchParams.get('job_id'));
  if (jobId <= 0) throw new ApiError('Invalid job.', 400);
  const job = await prisma.transcode_jobs.findUnique({ where: { id: jobId } });
  if (!job) throw new ApiError('Job not found.', 404);
  const spawnKey = text(input.spawn ?? url.searchParams.get('spawn'), 64);
  const authorizedByKey = spawnKey.length === 32 && spawnKey === job.spawn_key;
  if (!authorizedByKey) {
    const me = requireUser(user);
    if (me.role !== 'admin' && job.user_id !== me.id) {
      throw new ApiError('You can only process your own productions.', 403);
    }
    void request;
  }
  const result = await runTranscodeJob(jobId);
  return { ...result, post_id: job.post_id, transcode: await transcodeState(job.post_id) };
};

export const transcodeRetry: ActionHandler = async ({ user, input }) => {
  const me = requireUser(user);
  const postId = int(input.post_id);
  if (postId <= 0) throw new ApiError('Invalid post ID.', 400);
  const post = await prisma.posts.findUnique({ where: { id: postId } });
  if (!post) throw new ApiError('Production not found.', 404);
  if (me.role !== 'admin' && post.user_id !== me.id) {
    throw new ApiError('You can only requeue your own productions.', 403);
  }
  if (post.media_type === 'image') throw new ApiError('Quality renditions apply to videos only.', 400);
  await prisma.transcode_jobs.deleteMany({
    where: { post_id: postId, status: { in: ['queued', 'running'] } },
  });
  const queued = await prisma.transcode_jobs.create({
    data: {
      post_id: postId,
      user_id: me.id,
      source_path: post.media_url,
      wanted_profiles: QUALITY_TIERS.join(','),
      status: engineAvailable() ? 'queued' : 'awaiting_ffmpeg',
      engine: engineAvailable() ? 'node-ffmpeg-worker' : null,
      spawn_key: randomToken(16).slice(0, 32),
      step_label: 'Queued',
    },
  });
  if (engineAvailable()) void runTranscodeJob(Number(queued.id)).catch(() => undefined);
  return {
    success: true,
    job_id: Number(queued.id),
    status: queued.status,
    queued: queued.status === 'queued',
    message: queued.status === 'queued'
      ? 'Requeued - the qualities that are still missing will be generated.'
      : 'Still waiting for FFmpeg on this server.',
  };
};

export const adminGetTranscodeQueue: ActionHandler = async ({ user }) => {
  const me = requireAdmin(user);
  void me;
  const jobs = serialize(
    await rawQuery<Record<string, unknown>[]>(
      `SELECT tj.*, p.title, p.media_type, p.media_url, u.name AS creator_name,
              (SELECT COUNT(*) FROM post_renditions pr WHERE pr.post_id = tj.post_id AND pr.verified = TRUE) AS renditions_ready
       FROM transcode_jobs tj JOIN posts p ON tj.post_id = p.id JOIN users u ON p.user_id = u.id
       ORDER BY CASE tj.status
         WHEN 'running' THEN 0 WHEN 'queued' THEN 1 WHEN 'partial' THEN 2
         WHEN 'awaiting_ffmpeg' THEN 3 WHEN 'failed' THEN 4 ELSE 5 END, tj.id DESC LIMIT 120`,
    ),
  );
  return { jobs, engine: engineInfo(true), tiers: QUALITY_TIERS };
};

export const adminProcessTranscodeQueue: ActionHandler = async ({ user, request }) => {
  const me = requireAdmin(user);
  void clientIp(request);
  const jobs = await prisma.transcode_jobs.findMany({
    where: { status: { in: ['queued', 'partial', 'awaiting_ffmpeg', 'failed'] } },
    orderBy: { id: 'asc' },
    take: 8,
  });
  const handled = [];
  for (const job of jobs) {
    const result = await runTranscodeJob(Number(job.id));
    handled.push({
      job_id: Number(job.id),
      busy: Boolean(result.busy),
      generated: 'generated' in result ? result.generated : [],
      error: 'error' in result ? result.error : null,
    });
  }
  await auditLog({
    adminId: me.id,
    action: 'admin_process_transcode_queue',
    targetType: 'transcode_jobs',
    targetId: handled.map((h) => h.job_id).join(','),
  });
  return { success: true, handled, engine: engineInfo(true) };
};

export const adminTranscodeBackfill: ActionHandler = async ({ user, input, request }) => {
  const me = requireAdmin(user);
  void clientIp(request);
  const limit = Math.min(50, Math.max(1, int(input.limit, 12)));
  const videos = await prisma.posts.findMany({
    where: { media_type: { in: ['short_video', 'long_video', 'live_replay'] } },
    orderBy: { id: 'desc' },
    take: limit * 2,
  });
  let queuedNow = 0;
  let awaiting = 0;
  const notes: Record<string, string> = {};
  for (const post of videos) {
    const existing = await prisma.transcode_jobs.findFirst({ where: { post_id: post.id } });
    if (existing) continue;
    const result = await enqueueTranscode(post.id, post.user_id, post.media_url);
    if (result) {
      if ((result as { status?: string }).status === 'awaiting_ffmpeg') awaiting += 1;
      else queuedNow += 1;
    } else notes[String(post.id)] = 'Not a local file';
    if (queuedNow + awaiting >= limit) break;
  }
  const stillUnscanned = Math.max(0, videos.length - queuedNow - awaiting);
  const message =
    queuedNow + awaiting === 0
      ? 'Nothing new to scan.'
      : !engineAvailable()
        ? `FFmpeg is not installed, so the ${queuedNow + awaiting} scanned production(s) are parked as "awaiting FFmpeg" - no renditions were invented.`
        : `Queued ${queuedNow} production(s) for transcoding. ${stillUnscanned} still unscanned.`;
  await auditLog({ adminId: me.id, action: 'admin_transcode_backfill', targetType: 'transcode_jobs', targetId: 0 });
  return {
    success: true,
    engine_available: engineAvailable(),
    requirement: engineRequirement(),
    queued_now: queuedNow,
    awaiting_ffmpeg: awaiting,
    still_unscanned: stillUnscanned,
    notes,
    message,
  };
};

void text;
