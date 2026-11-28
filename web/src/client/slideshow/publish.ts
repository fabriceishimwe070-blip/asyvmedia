import { ApiCallError, api, apiForm } from '../api';
import { isLocalUrl, makeDescription, randomToken, toStoredUrl } from './codec';
import { canRenderVideo, renderShowToVideo } from './video';
import type { ShowSetup } from './types';

const CHUNK_BYTES = 4 * 1024 * 1024;
const MAX_CHUNK_BYTES = 8 * 1024 * 1024;

export interface PublishOptions {
  setup: ShowSetup;
  title: string;
  /** Stable until the save succeeds, so a retry cannot create a duplicate post. */
  token?: string;
  onStatus: (message: string, kind?: string) => void;
  signal?: AbortSignal;
}

export interface PublishResult {
  postId: number;
  video: boolean;
  seconds: number;
  ext: string;
  bytes: number;
  audio: boolean;
}

function baseForm(options: PublishOptions): FormData {
  const { setup, title, token } = options;
  const persisted = setup.photos.filter((photo) => !isLocalUrl(photo.url));
  const photos = persisted.length ? persisted : setup.photos;
  const storedSetup: ShowSetup = { ...setup, photos };
  const cover = toStoredUrl(photos[0]?.url || '');
  const form = new FormData();
  form.append('title', title);
  form.append('category', 'Photography');
  form.append('description', makeDescription(storedSetup, setup.photos.length));
  form.append('media_url', cover);
  form.append('thumbnail_url', cover);
  form.append('publish_token', token || randomToken());
  return form;
}

/** The single App publishing action, with the original 60 second deadline. */
async function createPost(form: FormData, externalSignal?: AbortSignal): Promise<number> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    const data = await apiForm<{ post_id?: number; success?: boolean; error?: string }>('create_post', form, {
      signal: controller.signal,
    });
    if (data.success === false) throw new Error(data.error || 'The studio could not save this slideshow.');
    return Number(data.post_id) || 0;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onAbort);
  }
}

async function materializeCover(url: string): Promise<File | null> {
  if (!isLocalUrl(url)) return null;
  const response = await fetch(url);
  const blob = await response.blob();
  const type = blob.type || 'image/jpeg';
  const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg';
  return new File([blob], `slideshow_cover.${ext}`, { type });
}

/** Chunked upload through the same resumable endpoint the app uses for videos. */
async function uploadVideoChunks(
  blob: Blob,
  uploadId: string,
  onProgress: (percent: number) => void,
): Promise<void> {
  let maxChunkSize = CHUNK_BYTES;
  try {
    const info = await api<{ max_chunk_bytes?: number }>('upload_info');
    const declared = Number(info?.max_chunk_bytes);
    if (Number.isFinite(declared) && declared > 0) {
      maxChunkSize = Math.min(MAX_CHUNK_BYTES, declared);
    }
  } catch {
    // The endpoint's default 4 MiB pieces are safe when info is unavailable.
  }

  let offset = 0;
  while (offset < blob.size) {
    const end = Math.min(blob.size, offset + maxChunkSize);
    const form = new FormData();
    form.append('upload_id', uploadId);
    form.append('offset', String(offset));
    form.append('total_size', String(blob.size));
    form.append('chunk', blob.slice(offset, end), 'chunk.bin');
    try {
      const result = await apiForm<{ received?: number; success?: boolean }>('upload_chunk', form);
      const received = Number(result.received ?? end);
      offset = Math.min(blob.size, Math.max(end, received));
    } catch (error) {
      // A 409 carries the confirmed byte offset; anything else is fatal.
      if (error instanceof ApiCallError && error.status === 409) {
        const received = Number(error.payload.received);
        if (Number.isFinite(received) && received > offset) {
          offset = Math.min(blob.size, received);
          continue;
        }
      }
      throw new Error('A piece of the video did not reach the server.');
    }
    onProgress(Math.floor((offset / blob.size) * 100));
  }
}

async function saveAsImage(options: PublishOptions): Promise<PublishResult> {
  const form = baseForm(options);
  form.append('duration_seconds', '0');
  form.append('media_type', 'image');
  const photos = options.setup.photos;
  const coverUrl = toStoredUrl(photos[0]?.url || '');
  try {
    const file = await materializeCover(photos[0]?.url || '');
    if (file) {
      form.append('media_file', file, file.name);
      const fallback = photos.find((photo) => !isLocalUrl(photo.url));
      const fallbackUrl = fallback ? toStoredUrl(fallback.url) : '';
      form.set('media_url', fallbackUrl);
      form.set('thumbnail_url', fallbackUrl);
    }
    return { postId: await createPost(form, options.signal), video: false, seconds: 0, ext: '', bytes: 0, audio: false };
  } catch (error) {
    const hasServerPhoto = photos.some((photo) => !isLocalUrl(photo.url));
    if (!hasServerPhoto) throw error;
    const retry = baseForm(options);
    retry.append('duration_seconds', '0');
    retry.append('media_type', 'image');
    retry.set('media_url', coverUrl);
    retry.set('thumbnail_url', coverUrl);
    return { postId: await createPost(retry, options.signal), video: false, seconds: 0, ext: '', bytes: 0, audio: false };
  }
}

async function saveAsVideo(options: PublishOptions): Promise<PublishResult> {
  const token = options.token || randomToken();
  let lastSecond = -1;
  options.onStatus('Exporting the video - loading the images and the song into the recorder...', 'playing');
  const video = await renderShowToVideo(options.setup, (seconds, total) => {
    if (seconds !== lastSecond) {
      lastSecond = seconds;
      options.onStatus(`Exporting the video - recording the show frame by frame: ${seconds} of ${total}s (keep this tab in front).`, 'playing');
    }
  });
  options.onStatus(
    `Exporting the video - uploading the real ${video.ext.toUpperCase()} file (${(video.blob.size / 1048576).toFixed(1)} MB, ${video.seconds}s)...`,
    'playing',
  );
  await uploadVideoChunks(video.blob, token, (percent) => {
    options.onStatus(`Exporting the video - uploaded ${percent}%`, 'playing');
  });

  const form = baseForm(options);
  form.set('media_url', ''); // The chunked file becomes the media.
  form.set('thumbnail_url', toStoredUrl(options.setup.photos[0]?.url || ''));
  form.append('duration_seconds', String(video.seconds));
  form.append('media_type', 'long_video');
  form.append('chunk_upload_id', token);
  form.append('chunk_total_size', String(video.blob.size));
  form.append('chunk_original_name', `slideshow_${token.slice(0, 8)}.${video.ext}`);
  const postId = await createPost(form, options.signal);
  return {
    postId,
    video: true,
    seconds: video.seconds,
    ext: video.ext,
    bytes: video.blob.size,
    audio: video.audio,
  };
}

/**
 * Publishes a real MP4/WebM when the browser can record one; otherwise the
 * editable cover-plus-codec post is saved. Recording never fabricates media.
 */
export async function publishShow(options: PublishOptions): Promise<PublishResult> {
  if (canRenderVideo()) {
    try {
      return await saveAsVideo(options);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      options.onStatus(`The browser could not make the video (${message}) - saving the show the classic way...`, 'idle');
      return saveAsImage(options);
    }
  }
  return saveAsImage(options);
}
