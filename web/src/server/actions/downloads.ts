import { prisma } from '@/lib/db';
import { rawQuery } from '@/lib/raw';
import { ApiError } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { auditLog, clientIp, int, text } from '@/lib/utils';
import { localPathForUrl, mimeForFile } from '@/lib/storage';
import { serialize } from '@/lib/serialize';
import { downloadAccess, downloadAccessPayload } from '../download';
import type { ActionHandler } from '../types';

export const getDownloadAccess: ActionHandler = async ({ user }) => downloadAccessPayload(user);

export const downloadPost: ActionHandler = async ({ user, url, input, request }) => {
  const member = requireUser(user);
  const postId = int(input.post_id ?? url.searchParams.get('post_id'));
  if (postId <= 0) throw new ApiError('Invalid production.', 400);
  const access = await downloadAccess(member);
  if (!access.allowed) {
    await auditLog({
      adminId: null,
      action: 'download_denied',
      targetType: 'post',
      targetId: postId,
      metadata: { user_id: member.id, status: access.status },
      ipAddress: clientIp(request),
    });
    throw new ApiError(access.reason, 403, { download_status: access.status, needs_subscription: true });
  }
  const post = await prisma.posts.findUnique({ where: { id: postId } });
  if (!post) throw new ApiError('Production not found.', 404);
  if (post.visibility === 'draft' && member.role !== 'admin' && post.user_id !== member.id) {
    throw new ApiError('Production not found.', 404);
  }

  let mediaUrl = post.media_url;
  let label = 'Original';
  let renditionId: number | null = null;
  const requestedRendition = int(input.rendition_id ?? url.searchParams.get('rendition_id'));
  if (requestedRendition > 0) {
    const rendition = await prisma.post_renditions.findFirst({
      where: { id: requestedRendition, post_id: postId, verified: true, is_source: false },
    });
    if (!rendition) throw new ApiError('That quality is not available for this production.', 404);
    mediaUrl = rendition.media_url;
    label = rendition.label;
    renditionId = rendition.id;
  }

  const filePath = localPathForUrl(mediaUrl);
  let size: number;
  let contentType: string;
  let stream: ReadableStream<Uint8Array>;
  if (filePath) {
    const info = await stat(filePath).catch(() => null);
    if (!info?.isFile()) throw new ApiError('The media file is missing from server storage.', 404);
    size = info.size;
    contentType = mimeForFile(filePath);
    stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream<Uint8Array>;
  } else if (/^https:\/\//i.test(mediaUrl)) {
    let remote: Response;
    try {
      remote = await fetch(mediaUrl, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
    } catch {
      throw new ApiError('The media file could not be reached in persistent storage.', 502);
    }
    if (!remote.ok || !remote.body) throw new ApiError('The media file could not be reached in persistent storage.', 404);
    size = Number(remote.headers.get('content-length')) || 0;
    contentType = remote.headers.get('content-type') || 'application/octet-stream';
    stream = remote.body as ReadableStream<Uint8Array>;
  } else {
    throw new ApiError('The media file is missing from server storage.', 404);
  }

  const title = text(post.title, 200)
    .replace(/[^A-Za-z0-9 _.-]/g, '')
    .replace(/[ .]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'asyvmedia-production';
  const suffix = renditionId ? `-${label.replace(/[^A-Za-z0-9_-]/g, '_')}` : '-original';
  const ext = (mediaUrl.split('?')[0].split('.').pop() || 'bin').replace(/[^A-Za-z0-9]/g, '').slice(0, 5) || 'bin';
  const fileName = `${title}${suffix}.${ext}`;

  try {
    await prisma.download_logs.create({
      data: {
        user_id: member.id,
        post_id: postId,
        rendition_id: renditionId,
        quality_label: label,
        file_name: fileName,
        filesize_bytes: BigInt(size),
        ip_address: clientIp(request),
        user_agent: (request.headers.get('user-agent') || '').slice(0, 255),
      },
    });
  } catch {
    throw new ApiError('Download could not be recorded, so it was blocked.', 500);
  }
  await auditLog({
    adminId: null,
    action: 'production_downloaded',
    targetType: 'post',
    targetId: postId,
    metadata: { quality: label, file_name: fileName },
    ipAddress: clientIp(request),
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Description': 'File Transfer',
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${fileName}"`,
      ...(size ? { 'Content-Length': String(size) } : {}),
      'X-Content-Type-Options': 'nosniff',
      'X-ASYV-Download-Quality': label,
      'Cache-Control': 'private, no-store, must-revalidate',
    },
  });
};

export function downloadUser(payload: unknown) {
  return serialize(payload);
}

