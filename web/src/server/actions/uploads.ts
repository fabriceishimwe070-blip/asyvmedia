import { readdir, stat, unlink, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '@/lib/db';
import { ApiError, sameOrigin } from '@/lib/http';
import { requireMemberOrAdmin } from '@/lib/auth';
import { int, safeFilename, text } from '@/lib/utils';
import {
  CHUNK_DIR,
  metaPath,
  partPath,
  publishMarkerPath,
  validateRemoteUrl,
  writeUploadFile,
} from '@/lib/storage';
import type { ActionHandler } from '../types';

const MAX_IMPORT_BYTES = 24 * 1024 * 1024;
const retryStatuses = new Set<string>();

function sanitizeId(value: unknown): string {
  return text(value, 64).replace(/[^a-f0-9]/gi, '').toLowerCase();
}

export const uploadInfo: ActionHandler = async ({ user }) => {
  requireMemberOrAdmin(user);
  // PHP derived the chunk size from php.ini. Node has no such limit, so the
  // same 8 MiB ceiling is used while keeping the 256 KiB floor.
  const limitBytes = 64 * 1024 * 1024;
  const chunkBytes = Math.min(8 * 1024 * 1024, Math.max(256 * 1024, Math.floor(limitBytes * 0.75)));
  const now = Date.now();
  try {
    for (const entry of await readdir(CHUNK_DIR)) {
      const file = path.join(CHUNK_DIR, entry);
      const info = await stat(file).catch(() => null);
      if (!info) continue;
      const age = now - info.mtimeMs;
      const isPart = entry.endsWith('.part') || entry.endsWith('.lock') || entry.endsWith('.part.meta');
      const isMarker = entry.startsWith('pub_') && entry.endsWith('.json');
      if ((isPart && age > 172_800_000) || (isMarker && age > 2_592_000_000)) {
        await unlink(file).catch(() => undefined);
      }
    }
  } catch {
    // Directory may not exist on first request.
  }
  return { max_chunk_bytes: chunkBytes, max_import_bytes_per_request: MAX_IMPORT_BYTES };
};

export const uploadChunk: ActionHandler = async ({ request, user, input }) => {
  const me = requireMemberOrAdmin(user);
  if (!sameOrigin(request)) throw new ApiError('Cross-origin upload requests are blocked.', 403);
  const uploadId = sanitizeId(input.upload_id);
  const offset = int(input.offset, -1);
  if (uploadId.length !== 32 || offset < 0) throw new ApiError('Invalid upload request.', 400);
  const file = input.chunk;
  if (!file || typeof File === 'undefined' || !(file instanceof File) || file.size === 0) {
    throw new ApiError('Upload piece missing or interrupted.', 400);
  }
  const part = await partPath(me.id, uploadId);
  const lock = `${part}.lock`;
  while (retryStatuses.has(lock)) {
    throw new ApiError('Upload busy, please retry.', 503);
  }
  retryStatuses.add(lock);
  try {
    let received = 0;
    try {
      received = (await stat(part)).size;
    } catch {
      await writeFile(part, Buffer.alloc(0));
    }
    const chunkBuffer = Buffer.from(await file.arrayBuffer());
    if (offset + chunkBuffer.length <= received) return { success: true, received };
    if (offset !== received) throw new ApiError('Upload piece out of order.', 409);
    const { open } = await import('node:fs/promises');
    const handle = await open(part, 'a');
    try {
      await handle.write(chunkBuffer);
    } finally {
      await handle.close();
    }
    received = (await stat(part)).size;
    return { success: true, received };
  } finally {
    retryStatuses.delete(lock);
  }
};

export const uploadStatus: ActionHandler = async ({ request, user, input, url }) => {
  const me = requireMemberOrAdmin(user);
  if (!sameOrigin(request)) throw new ApiError('Cross-origin upload requests are blocked.', 403);
  const uploadId = sanitizeId(input.upload_id ?? url.searchParams.get('upload_id'));
  if (uploadId.length !== 32) throw new ApiError('Invalid upload request.', 400);
  const part = await partPath(me.id, uploadId);
  const received = (await stat(part).catch(() => null))?.size ?? 0;
  const markerPath = await publishMarkerPath(me.id, uploadId);
  let marker: { post_id?: number; media_url?: string } | null = null;
  try {
    marker = JSON.parse(await readFile(markerPath, 'utf8')) as { post_id?: number; media_url?: string };
  } catch {
    marker = null;
  }
  return {
    success: true,
    received,
    post_id: marker?.post_id ?? null,
    file_saved: Boolean(marker?.media_url),
  };
};

export const importMediaUrl: ActionHandler = async ({ request, user, input }) => {
  const me = requireMemberOrAdmin(user);
  if (!sameOrigin(request)) throw new ApiError('Cross-origin import requests are blocked.', 403);
  const uploadId = sanitizeId(input.upload_id);
  if (uploadId.length !== 32) throw new ApiError('Invalid import request.', 400);
  const mediaUrl = text(input.media_url, 2000).trim();
  const problem = validateRemoteUrl(mediaUrl);
  if (problem) throw new ApiError(problem, 400);

  const part = await partPath(me.id, uploadId);
  const meta = await metaPath(me.id, uploadId);
  let received = (await stat(part).catch(() => null))?.size ?? 0;
  let previousUrl = '';
  try {
    previousUrl = (JSON.parse(await readFile(meta, 'utf8')) as { url?: string }).url || '';
  } catch {
    previousUrl = '';
  }
  if (previousUrl && previousUrl !== mediaUrl) {
    throw new ApiError('This upload session is already bound to a different URL. Start a new import.', 409);
  }
  await writeFile(meta, JSON.stringify({ url: mediaUrl, total: null, started: new Date().toISOString() }), 'utf8');

  const headers: Record<string, string> = {};
  if (received > 0) headers.Range = `bytes=${received}-`;
  let response: Response;
  try {
    response = await fetch(mediaUrl, { headers, redirect: 'follow', signal: AbortSignal.timeout(45_000) });
  } catch {
    throw new ApiError('Could not connect to that URL. Check the link and retry.', 502);
  }
  if (response.status === 416 && received > 0) {
    received = 0;
    response = await fetch(mediaUrl, { redirect: 'follow', signal: AbortSignal.timeout(45_000) });
  }
  if (response.status !== 200 && response.status !== 206) {
    throw new ApiError(
      `The URL returned HTTP ${response.status} - it is not a directly downloadable media file.`,
      422,
    );
  }
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.startsWith('text/') || contentType.includes('html')) {
    throw new ApiError('That URL serves a web page, not a media file. Use a direct link to the video/image.', 422);
  }
  const totalHeader = Number(response.headers.get('content-length'));
  const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader + received : null;
  if (!response.body) throw new ApiError('Could not connect to that URL. Check the link and retry.', 502);

  const { open } = await import('node:fs/promises');
  const handle = await open(part, received > 0 && response.status === 206 ? 'a' : 'w');
  let wrote = 0;
  try {
    const reader = response.body.getReader();
    while (wrote < MAX_IMPORT_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      let bytes = Buffer.from(value);
      const allowed = MAX_IMPORT_BYTES - wrote;
      if (bytes.length > allowed) bytes = bytes.subarray(0, allowed);
      if (total && received + wrote + bytes.length > total) {
        bytes = bytes.subarray(0, Math.max(0, total - received - wrote));
      }
      if (bytes.length === 0) break;
      await handle.write(bytes);
      wrote += bytes.length;
    }
  } finally {
    await handle.close();
  }
  received += wrote;
  await writeFile(meta, JSON.stringify({ url: mediaUrl, total, started: new Date().toISOString() }), 'utf8');
  if (total && received < total) {
    throw new ApiError(
      `Connection to the URL dropped. Retrying will continue from byte ${received}.`,
      502,
    );
  }

  const head = await readFile(part).then((b) => b.subarray(0, 16).toString('latin1'));
  const isVideo = head.slice(4, 8) === 'ftyp' || head.startsWith('\u001aE\u00df\u00a3') || contentType.startsWith('video/');
  const isImage = head.startsWith('\u0089PNG') || head.startsWith('\u00ff\u00d8') || contentType.startsWith('image/');
  if (!isVideo && !isImage) {
    await unlink(part).catch(() => undefined);
    await unlink(meta).catch(() => undefined);
    throw new ApiError(`The downloaded file is not a supported video or image (${contentType || 'unknown type'}).`, 422);
  }
  const rawName = safeFilename(decodeURIComponent(new URL(mediaUrl).pathname.split('/').pop() || '')) || 'media_import.bin';
  const filename = /^[A-Za-z0-9._-]+$/.test(rawName) ? rawName : 'media_import.bin';
  return {
    success: true,
    received,
    total: total ?? received,
    complete: Boolean(total ? received >= total : wrote < MAX_IMPORT_BYTES),
    filename,
  };
};

export const saveImportedMedia: ActionHandler = async ({ user, input }) => {
  const me = requireMemberOrAdmin(user);
  const uploadId = sanitizeId(input.upload_id);
  const part = await partPath(me.id, uploadId);
  const filename = safeFilename(text(input.filename, 200) || 'media_import.bin');
  const data = await readFile(part);
  const saved = await writeUploadFile(filename.match(/\.(png|jpe?g|gif|webp)$/i) ? 'images' : 'videos', filename, data);
  return { success: true, media_url: saved.url, size: saved.size };
};

export const pruneUploads = async (): Promise<void> => {
  void prisma;
};
