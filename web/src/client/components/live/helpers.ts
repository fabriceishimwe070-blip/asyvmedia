import { apiForm } from '@/client/api';
import type { DeviceSelection } from './types';

/** Stable per-tab token so the backend counts real, distinct viewers. */
export function getViewerSessionToken(): string {
  const fresh = () => 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  try {
    let token = sessionStorage.getItem('asyv_viewer_session_token');
    if (!token) {
      token = fresh();
      sessionStorage.setItem('asyv_viewer_session_token', token);
    }
    return token;
  } catch {
    return fresh();
  }
}

export function readStoredDevices(): DeviceSelection {
  try {
    const raw = sessionStorage.getItem('asyv_bc_devices');
    if (!raw) return { cam: '', mic: '' };
    const parsed = JSON.parse(raw) as { cam?: unknown; mic?: unknown };
    return { cam: typeof parsed.cam === 'string' ? parsed.cam : '', mic: typeof parsed.mic === 'string' ? parsed.mic : '' };
  } catch {
    return { cam: '', mic: '' };
  }
}

export function storeDevices(devices: DeviceSelection): void {
  try {
    sessionStorage.setItem('asyv_bc_devices', JSON.stringify(devices));
  } catch {
    // Storage may be disabled; capture still works with the picked constraints.
  }
}

/** Legacy uploads are stored as relative "uploads/..." paths. */
export function mediaUrl(url?: string | null): string {
  if (!url) return '';
  const value = String(url).trim();
  if (!value) return '';
  if (/^(https?:|data:|blob:|\/\/|\/)/i.test(value)) return value;
  return '/' + value.replace(/^\.\//, '');
}

export function formatCount(value: number | string | null | undefined): string {
  const number = Number(value ?? 0) || 0;
  try {
    return number.toLocaleString();
  } catch {
    return String(number);
  }
}

export function formatElapsed(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes < 10 ? '0' : ''}${minutes}:${rest < 10 ? '0' : ''}${rest}`;
}

export function describeCaptureError(error: unknown): string {
  const err = error as { name?: string; message?: string } | null;
  const name = err?.name ?? '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Permission denied: Please allow camera and microphone access in your browser to broadcast live.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Device not found: No camera or microphone was detected on this device.';
  }
  if (name === 'NotReadableError') {
    return 'Device in use: Your camera or microphone is already in use by another application.';
  }
  return 'Could not access camera or microphone: ' + (err?.message ?? 'unknown error');
}

function cameraConstraints(deviceId?: string): MediaTrackConstraints {
  const video: MediaTrackConstraints = {
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 30, max: 60 },
    aspectRatio: { ideal: 16 / 9 },
  };
  if (deviceId) video.deviceId = { exact: deviceId };
  return video;
}

function audioConstraints(deviceId?: string): MediaTrackConstraints {
  // Stable audio over maximum video resolution: firm voice-processing flags.
  const audio: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
  };
  if (deviceId) audio.deviceId = { exact: deviceId };
  return audio;
}

type EnhancedCapabilities = MediaTrackCapabilities & { focusMode?: string[] };
type EnhancedConstraintSet = MediaTrackConstraintSet & { focusMode?: string };

async function enhanceCameraTrack(track: MediaStreamTrack): Promise<void> {
  try {
    if (typeof track.getCapabilities !== 'function') return;
    const capabilities = (track.getCapabilities() ?? {}) as EnhancedCapabilities;
    const advanced: EnhancedConstraintSet[] = [];
    const settings: EnhancedConstraintSet = {};
    if (capabilities.frameRate && typeof capabilities.frameRate.max === 'number' && capabilities.frameRate.max >= 60) {
      settings.frameRate = { ideal: 60, max: 60 };
    }
    if (Array.isArray(capabilities.focusMode) && capabilities.focusMode.includes('continuous')) {
      settings.focusMode = 'continuous';
    }
    if (Object.keys(settings).length) advanced.push(settings);
    if (advanced.length) await track.applyConstraints({ advanced } as MediaTrackConstraints);
  } catch {
    // Enhancement is best-effort; never discard a working track.
  }
}

export async function acquireBroadcasterMedia(devices: DeviceSelection): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera capture is not available in this browser.');
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: cameraConstraints(devices.cam || undefined),
      audio: audioConstraints(devices.mic || undefined),
    });
  } catch {
    // Safe fallback: drop exact/advanced constraints and retry with plain defaults.
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  }
  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack) await enhanceCameraTrack(videoTrack);
  return stream;
}

export interface LiveRecorderHandle {
  mimeType: string;
  stop: () => Promise<void>;
}

function pickLiveMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  const candidates = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
  const playable = typeof MediaSource !== 'undefined' && typeof MediaSource.isTypeSupported === 'function'
    ? candidates.filter((mime) => MediaSource.isTypeSupported(mime))
    : candidates;
  return playable.find((mime) => MediaRecorder.isTypeSupported(mime))
    || candidates.find((mime) => MediaRecorder.isTypeSupported(mime))
    || '';
}

/**
 * Records the broadcaster's camera/microphone and uploads sequential WebM
 * chunks that viewers poll and append. This is the live transport; it needs no
 * external realtime service.
 */
export function createLiveBroadcastRecorder(stream: MediaStream, streamId: number): LiveRecorderHandle | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const mime = pickLiveMime();
  let recorder: MediaRecorder;
  try {
    recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  } catch {
    try {
      recorder = new MediaRecorder(stream);
    } catch {
      return null;
    }
  }
  const effectiveMime = recorder.mimeType || mime || 'video/webm';
  let queue: Promise<void> = Promise.resolve();
  let first = true;
  recorder.ondataavailable = (event) => {
    if (!event.data || event.data.size === 0) return;
    const form = new FormData();
    form.append('stream_id', String(streamId));
    form.append('video_chunk', event.data, 'chunk.webm');
    form.append('is_append', first ? '0' : '1');
    form.append('mime_type', effectiveMime);
    first = false;
    queue = queue.then(() => apiForm('upload_live_chunk', form)).then(() => undefined).catch(() => undefined);
  };
  try {
    recorder.start(4000);
  } catch {
    return null;
  }
  return {
    mimeType: effectiveMime,
    stop: () => new Promise<void>((resolve) => {
      if (recorder.state === 'inactive') {
        void queue.finally(resolve);
        return;
      }
      recorder.onstop = () => { void queue.finally(resolve); };
      try { recorder.stop(); } catch { void queue.finally(resolve); }
    }),
  };
}

/** Occasional still frame used only as the replay poster/thumbnail. */
export async function uploadPosterFrame(video: HTMLVideoElement | null, streamId: number): Promise<void> {
  if (!video || video.readyState < 2 || !video.videoWidth) return;
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const form = new FormData();
    form.append('stream_id', String(streamId));
    form.append('frame_data', canvas.toDataURL('image/jpeg', 0.7));
    await apiForm('upload_live_frame', form);
  } catch {
    // Poster uploads are non-critical and must never interrupt the broadcast.
  }
}
