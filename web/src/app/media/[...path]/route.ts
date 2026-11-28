import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { localPathForUrl, mimeForFile } from '@/lib/storage';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: parts } = await params;
  const urlPath = `uploads/${parts.join('/')}`;
  const filePath = localPathForUrl(urlPath);
  if (!filePath) return new Response('Forbidden', { status: 403 });
  const info = await stat(filePath).catch(() => null);
  if (!info?.isFile()) return new Response('Not found', { status: 404 });

  const mime = mimeForFile(filePath);
  const range = request.headers.get('range');
  // Live chunk files are appended while a broadcast is running. Caching them
  // would make viewers replay stale bytes, so only those paths are no-store.
  const cacheControl = parts[0] === 'live_streams'
    ? 'no-store, max-age=0'
    : 'public, max-age=3600';
  const baseHeaders: Record<string, string> = {
    'Content-Type': mime,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  };

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Number(match[2]) : info.size - 1;
      if (start >= 0 && end >= start && start < info.size) {
        const safeEnd = Math.min(end, info.size - 1);
        const stream = Readable.toWeb(createReadStream(filePath, { start, end: safeEnd })) as ReadableStream;
        return new Response(stream, {
          status: 206,
          headers: {
            ...baseHeaders,
            'Content-Range': `bytes ${start}-${safeEnd}/${info.size}`,
            'Content-Length': String(safeEnd - start + 1),
          },
        });
      }
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } });
    }
  }

  const stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream;
  return new Response(stream, { headers: { ...baseHeaders, 'Content-Length': String(info.size) } });
}
