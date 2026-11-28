import { spawnSync } from 'node:child_process';
import { prisma } from '@/lib/db';
import { localPathForUrl } from '@/lib/storage';
import { QUALITY_TIERS } from '@/lib/constants';
import { serialize } from '@/lib/serialize';

export function binaryPath(kind: 'ffmpeg' | 'ffprobe'): string | null {
  const configured = kind === 'ffmpeg' ? process.env.FFMPEG_BIN : process.env.FFPROBE_BIN;
  const candidates = [configured, kind, `C:\\ffmpeg\\bin\\${kind}.exe`, `C:\\xampp\\ffmpeg\\bin\\${kind}.exe`].filter(
    Boolean,
  ) as string[];
  for (const candidate of candidates) {
    const result = spawnSync(candidate, ['-version'], { encoding: 'utf8', timeout: 4000 });
    if (!result.error && result.status === 0) return candidate;
  }
  return null;
}

export function engineAvailable(): boolean {
  return Boolean(binaryPath('ffmpeg') && binaryPath('ffprobe'));
}

export function engineRequirement(): string {
  return engineAvailable()
    ? 'FFmpeg is available on this server.'
    : 'FFmpeg is not installed. Set FFMPEG_BIN and FFPROBE_BIN in web/.env to enable quality renditions.';
}

export async function probeMedia(mediaUrl: string) {
  const local = localPathForUrl(mediaUrl);
  const ffprobe = binaryPath('ffprobe');
  if (!local || !ffprobe) return null;
  const result = spawnSync(
    ffprobe,
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,duration,bit_rate,codec_name', '-of', 'json', local],
    { encoding: 'utf8', timeout: 30_000 },
  );
  if (result.error || result.status !== 0) return null;
  try {
    const parsed = JSON.parse(result.stdout) as { streams?: Array<Record<string, unknown>> };
    const stream = parsed.streams?.[0];
    if (!stream) return null;
    const width = Number(stream.width) || 0;
    const height = Number(stream.height) || 0;
    return {
      width,
      height,
      short_side: Math.min(width, height),
      duration_seconds: Number(stream.duration) || 0,
      bitrate_kbps: Math.round(Number(stream.bit_rate || 0) / 1000),
      codec: String(stream.codec_name || ''),
    };
  } catch {
    return null;
  }
}

export async function enqueueTranscode(postId: number, userId: number | null, mediaUrl: string) {
  if (!/\.(mp4|mov|m4v|webm|mkv|avi|ogv|3gp|mpg|mpeg)(\?|$)/i.test(mediaUrl)) {
    return null;
  }
  const existing = await prisma.transcode_jobs.findFirst({ where: { post_id: postId } });
  if (existing) return serialize(existing);
  const probe = await probeMedia(mediaUrl);
  const wanted = QUALITY_TIERS.filter((tier) => probe && probe.short_side > tier);
  const job = await prisma.transcode_jobs.create({
    data: {
      post_id: postId,
      user_id: userId,
      source_path: mediaUrl,
      source_width: probe?.width ?? 0,
      source_height: probe?.height ?? 0,
      source_short_side: probe?.short_side ?? 0,
      source_duration_seconds: probe?.duration_seconds ?? 0,
      source_bitrate_kbps: probe?.bitrate_kbps ?? 0,
      wanted_profiles: wanted.join(','),
      status: engineAvailable() ? 'queued' : 'awaiting_ffmpeg',
      engine: engineAvailable() ? 'node-ffmpeg-worker' : null,
      step_label: engineAvailable() ? 'Queued' : 'Waiting for FFmpeg',
    },
  });
  return serialize(job);
}

export async function transcodeState(postId: number) {
  const job = await prisma.transcode_jobs.findFirst({ where: { post_id: postId }, orderBy: { id: 'desc' } });
  return {
    has_job: Boolean(job),
    job: job ? serialize(job) : null,
    engine_available: engineAvailable(),
    requirement: engineRequirement(),
  };
}
