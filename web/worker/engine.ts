import { spawn } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../src/lib/db';
import { QUALITY_TIERS } from '../src/lib/constants';
import { binaryPath, probeMedia } from '../src/server/transcode';
import { publicUrlForRelative, UPLOAD_ROOT } from '../src/lib/storage';

function runBinary(bin: string, args: string[], timeoutMs = 120_000): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stderr: stderr.slice(-4000) });
    });
    child.on('error', () => {
      clearTimeout(timer);
      resolve({ code: -1, stderr: 'Unable to start binary' });
    });
  });
}

export async function runTranscodeJob(jobId: number) {
  const job = await prisma.transcode_jobs.findUnique({ where: { id: jobId } });
  if (!job) return { ok: false, error: 'Job not found.' };
  if (job.status === 'running' && job.started_at && Date.now() - job.started_at.getTime() < 90_000) {
    return { ok: true, busy: true, job: { id: Number(job.id), status: job.status }, note: 'Job is already running.' };
  }
  const ffmpeg = binaryPath('ffmpeg');
  const ffprobe = binaryPath('ffprobe');
  if (!ffmpeg || !ffprobe) {
    await prisma.transcode_jobs.update({
      where: { id: job.id },
      data: { status: 'awaiting_ffmpeg', error_message: 'FFmpeg is not installed.', updated_at: new Date() },
    });
    return { ok: false, awaiting_ffmpeg: true, error: 'FFmpeg is not installed.', engine: 'node-ffmpeg-worker' };
  }

  const sourcePath = path.resolve(UPLOAD_ROOT, job.source_path.replace(/^uploads\//, ''));
  const probe = await probeMedia(job.source_path);
  const shortSide = probe?.short_side || job.source_short_side || 0;
  await prisma.transcode_jobs.update({
    where: { id: job.id },
    data: {
      status: 'running',
      started_at: new Date(),
      attempts: job.attempts + 1,
      engine: 'node-ffmpeg-worker',
      progress_percent: 5,
      step_label: 'Probing source',
      updated_at: new Date(),
    },
  });

  const wanted = String(job.wanted_profiles || '')
    .split(',')
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n) && n > 0 && n < shortSide);
  const profiles = wanted.length ? wanted : QUALITY_TIERS.filter((tier) => tier < shortSide);
  const targetDir = path.join(UPLOAD_ROOT, 'renditions', `p${job.post_id}`);
  await mkdir(targetDir, { recursive: true });

  const generated: number[] = [];
  const failures: Record<string, string> = {};
  let doneProfiles = String(job.done_profiles || '')
    .split(',')
    .filter(Boolean);

  for (let i = 0; i < profiles.length; i += 1) {
    const tier = profiles[i];
    const label = `${tier}p`;
    if (doneProfiles.includes(label)) continue;
    const output = path.join(targetDir, `${label}.mp4`);
    await prisma.transcode_jobs.update({
      where: { id: job.id },
      data: {
        progress_percent: 10 + Math.round((i / Math.max(1, profiles.length)) * 80),
        step_label: `Encoding ${label}`,
        updated_at: new Date(),
      },
    });
    const result = await runBinary(ffmpeg, [
      '-y',
      '-i',
      sourcePath,
      '-vf',
      `scale=-2:${tier}`,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      output,
    ]);
    if (result.code !== 0) {
      failures[label] = result.stderr || `FFmpeg exited with ${result.code}`;
      continue;
    }
    const verify = spawn(ffprobe, [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height,codec_name,duration,bit_rate',
      '-of',
      'json',
      output,
    ]);
    let outputText = '';
    verify.stdout?.on('data', (chunk: Buffer) => {
      outputText += chunk.toString();
    });
    const verifyCode = await new Promise<number>((resolve) => verify.on('close', (code) => resolve(code ?? -1)));
    if (verifyCode !== 0) {
      failures[label] = 'Output failed ffprobe verification';
      continue;
    }
    try {
      const stream = (JSON.parse(outputText) as { streams?: Array<Record<string, unknown>> }).streams?.[0];
      if (!stream) throw new Error('No video stream');
      const info = await stat(output);
      await prisma.post_renditions.upsert({
        where: { post_id_profile: { post_id: job.post_id, profile: label } },
        update: {
          job_id: job.id,
          label: `${tier}p`,
          width: Number(stream.width) || 0,
          height: Number(stream.height) || 0,
          short_side: Math.min(Number(stream.width) || 0, Number(stream.height) || 0),
          bitrate_kbps: Math.round(Number(stream.bit_rate || 0) / 1000),
          duration_seconds: Number(stream.duration) || 0,
          filesize_bytes: BigInt(info.size),
          media_url: publicUrlForRelative(output),
          codec: String(stream.codec_name || 'h264'),
          is_source: false,
          verified: true,
        },
        create: {
          post_id: job.post_id,
          job_id: job.id,
          profile: label,
          label: `${tier}p`,
          width: Number(stream.width) || 0,
          height: Number(stream.height) || 0,
          short_side: Math.min(Number(stream.width) || 0, Number(stream.height) || 0),
          bitrate_kbps: Math.round(Number(stream.bit_rate || 0) / 1000),
          duration_seconds: Number(stream.duration) || 0,
          filesize_bytes: BigInt(info.size),
          media_url: publicUrlForRelative(output),
          codec: String(stream.codec_name || 'h264'),
          is_source: false,
          verified: true,
        },
      });
      generated.push(tier);
      doneProfiles.push(label);
    } catch (error) {
      failures[label] = error instanceof Error ? error.message : String(error);
    }
  }

  const finalStatus = generated.length === profiles.length ? 'completed' : generated.length ? 'partial' : 'failed';
  await prisma.transcode_jobs.update({
    where: { id: job.id },
    data: {
      status: finalStatus,
      done_profiles: [...new Set(doneProfiles)].join(','),
      progress_percent: 100,
      step_label: finalStatus === 'completed' ? 'All qualities verified' : 'Finished with gaps',
      error_message: Object.keys(failures).length ? JSON.stringify(failures) : null,
      finished_at: new Date(),
      updated_at: new Date(),
    },
  });
  return { ok: true, generated, failures, elapsed_seconds: 0, renditions: generated };
}

export async function runTranscodeOnce() {
  const job = await prisma.transcode_jobs.findFirst({
    where: { status: { in: ['queued', 'partial', 'awaiting_ffmpeg', 'failed'] } },
    orderBy: { id: 'asc' },
  });
  if (!job) return { handled: 0 };
  const result = await runTranscodeJob(Number(job.id));
  return { handled: 1, result };
}
