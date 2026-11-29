import { ApiError } from './http';
import { safeFilename } from './utils';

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

/**
 * Uploads finalized user media to a public Supabase Storage bucket.
 * Credentials are server-only. Configure SUPABASE_URL,
 * SUPABASE_STORAGE_BUCKET, and SUPABASE_SERVICE_ROLE_KEY in the deployment.
 * Local filesystem storage remains available for development only.
 */
export async function writePersistentUploadFile(
  folder: string,
  filename: string,
  data: Buffer,
): Promise<{ url: string; size: number }> {
  const baseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!baseUrl || !bucket || !serviceKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new ApiError(
        'Persistent media storage is not configured. Set the server-only Supabase Storage environment variables.',
        503,
      );
    }
    const { writeUploadFile } = await import('./storage');
    const saved = await writeUploadFile(folder, filename, data);
    return { url: saved.url, size: saved.size };
  }

  let normalizedBase: string;
  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== 'https:' && process.env.NODE_ENV === 'production') {
      throw new Error('Production Supabase Storage must use HTTPS.');
    }
    normalizedBase = parsed.toString().replace(/\/$/, '');
  } catch {
    throw new ApiError('Supabase Storage URL is invalid.', 500);
  }

  const folderName = pathSegment(folder);
  const objectName = pathSegment(safeFilename(filename));
  const objectKey = `${folderName}/${objectName}`;
  const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
  const endpoint = `${normalizedBase}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedKey}`;
  const contentType = MIME[path.extname(objectName).toLowerCase()] || 'application/octet-stream';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      'content-type': contentType,
      'x-upsert': 'true',
      'cache-control': '3600',
    },
    body: new Uint8Array(data),
  });
  if (!response.ok) {
    // Do not include response bodies: provider errors may echo request metadata.
    throw new ApiError(`Persistent media upload failed (HTTP ${response.status}).`, 502);
  }

  return {
    url: `${normalizedBase}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodedKey}`,
    size: data.length,
  };
}

function pathSegment(value: string): string {
  const safe = value.replace(/\\/g, '/').split('/').filter(Boolean);
  if (safe.length !== 1 || safe[0] === '.' || safe[0] === '..') {
    throw new ApiError('Invalid media storage path.', 400);
  }
  return safe[0];
}
