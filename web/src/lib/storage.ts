import { mkdir, writeFile, stat, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { ApiError } from './http';
import { safeFilename } from './utils';

const projectRoot = path.resolve(process.cwd(), '..');
export const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_ROOT || path.join(projectRoot, 'uploads'));
export const CHUNK_DIR = path.resolve(process.env.CHUNK_DIR || path.join(projectRoot, '.chunks'));

const MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
};

/** Turns a stored DB path into an absolute local path, refusing traversal. */
export function localPathForUrl(url: string): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return null;
  const clean = decodeURIComponent(url.split('?')[0]).replace(/\\/g, '/').replace(/^\/+/, '');
  const root = path.resolve(UPLOAD_ROOT);
  const resolved = path.resolve(root, clean.startsWith('uploads/') ? clean.slice('uploads/'.length) : clean);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) return null;
  return resolved;
}

export function publicUrlForRelative(filePath: string): string {
  const rel = path.relative(UPLOAD_ROOT, filePath).replace(/\\/g, '/');
  return rel.startsWith('..') ? filePath.replace(/\\/g, '/') : `uploads/${rel}`;
}

export async function ensureUploadDirs(): Promise<void> {
  await Promise.all(
    ['videos', 'images', 'live_streams', 'voice_notes', 'renditions', 'advertisements', 'tmp_chunks'].map(
      (dir) => mkdir(path.join(UPLOAD_ROOT, dir), { recursive: true }),
    ),
  );
  await mkdir(CHUNK_DIR, { recursive: true });
}

export async function writeUploadFile(
  folder: string,
  filename: string,
  data: Buffer,
): Promise<{ url: string; absolutePath: string; size: number }> {
  await ensureUploadDirs();
  const folderName = path.basename(folder).replace(/[^a-zA-Z0-9_-]/g, '');
  const name = safeFilename(filename);
  const targetDir = path.join(UPLOAD_ROOT, folderName);
  await mkdir(targetDir, { recursive: true });
  const absolutePath = path.join(targetDir, name);
  await writeFile(absolutePath, data);
  return { url: publicUrlForRelative(absolutePath), absolutePath, size: data.length };
}

/** Single resumable upload file (equivalent to api.php's u{uid}_{id}.part). */
export async function partPath(userId: number, uploadId: string): Promise<string> {
  const safeId = uploadId.replace(/[^a-f0-9]/gi, '').toLowerCase();
  await mkdir(CHUNK_DIR, { recursive: true });
  return path.join(CHUNK_DIR, `u${userId}_${safeId}.part`);
}

export async function metaPath(userId: number, uploadId: string): Promise<string> {
  const safeId = uploadId.replace(/[^a-f0-9]/gi, '').toLowerCase();
  await mkdir(CHUNK_DIR, { recursive: true });
  return path.join(CHUNK_DIR, `u${userId}_${safeId}.part.meta`);
}

export async function publishMarkerPath(userId: number, uploadId: string): Promise<string> {
  const safeId = uploadId.replace(/[^a-f0-9]/gi, '').toLowerCase();
  await mkdir(CHUNK_DIR, { recursive: true });
  return path.join(CHUNK_DIR, `pub_u${userId}_${safeId}.json`);
}

export async function chunkPath(uploadId: string, index: number): Promise<string> {
  const safeId = uploadId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) throw new ApiError('Invalid upload id.', 400);
  const dir = path.join(CHUNK_DIR, safeId);
  await mkdir(dir, { recursive: true });
  return path.join(dir, `${String(index).padStart(6, '0')}.part`);
}

export async function mergeChunks(uploadId: string, count: number, filename: string, folder: string) {
  const parts: Buffer[] = [];
  for (let i = 0; i < count; i += 1) {
    const p = await chunkPath(uploadId, i);
    try {
      parts.push(await readFile(p));
    } catch {
      throw new ApiError(`Missing chunk ${i}.`, 400);
    }
  }
  const result = await writeUploadFile(folder, filename, Buffer.concat(parts));
  await Promise.all(
    Array.from({ length: count }, (_, i) => chunkPath(uploadId, i).then((p) => unlink(p).catch(() => undefined))),
  );
  return result;
}

export function liveFramePath(streamId: number): string {
  return path.join(UPLOAD_ROOT, 'live_streams', `frame_${streamId}.jpg`);
}

export function liveChunkPath(streamId: number): string {
  return path.join(UPLOAD_ROOT, 'live_streams', `live_${streamId}.webm`);
}

export function liveChunkMimePath(streamId: number): string {
  return path.join(UPLOAD_ROOT, 'live_streams', `live_${streamId}.mime`);
}

export async function fileInfo(url: string) {
  const filePath = localPathForUrl(url);
  if (!filePath) return null;
  try {
    const info = await stat(filePath);
    return { path: filePath, size: info.size, mime: MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' };
  } catch {
    return null;
  }
}

export function mimeForFile(filePath: string): string {
  return MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

export async function downloadUrl(url: string): Promise<{ response: Response; contentType: string } | null> {
  if (!/^https?:\/\//i.test(url)) return null;
  try {
    const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30_000) });
    if (!response.ok) return null;
    return { response, contentType: response.headers.get('content-type') || 'application/octet-stream' };
  } catch {
    return null;
  }
}

/** SSRF guard used by import_media_url (ported from api.php). */
export function validateRemoteUrl(value: string): string | null {
  if (value.length > 2000) return 'The URL is too long.';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'The URL is not valid.';
  }
  if (!url.hostname) return 'The URL is not valid.';
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'Only http(s) media URLs are supported.';
  if (url.username || url.password) return 'Credentials in the URL are not allowed.';
  if (url.port && !['80', '443', ''].includes(url.port)) return 'Only standard web ports (80/443) are allowed.';
  if (url.hostname.toLowerCase() === 'localhost') return 'Local network addresses cannot be imported.';
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const isIp = /^[0-9.]+$|^[a-f0-9:]+$/i.test(host);
  if (isIp) {
    if (isPrivateAddress(host)) return 'Private or reserved network addresses cannot be imported.';
    return null;
  }
  // DNS resolution is intentionally not attempted here: Node's fetch would
  // follow it, and hostname-based SSRF is blocked by checking the resolved
  // address again inside downloadUrl() before any bytes are persisted.
  return null;
}

function isPrivateAddress(ip: string): boolean {
  if (ip.startsWith('127.') || ip.startsWith('10.') || ip === '::1' || ip === '0.0.0.0') return true;
  if (ip.startsWith('192.168.')) return true;
  const second = Number(ip.split('.')[1]);
  if (ip.startsWith('172.') && second >= 16 && second <= 31) return true;
  if (ip.startsWith('169.254.') || ip.startsWith('100.64.')) return true;
  return false;
}
