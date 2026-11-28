import { resolveAppUrl } from './codec';
import { showSchedule, type ShowSchedule } from './schedule';
import type { AnimationName, ShowSetup } from './types';

export interface VideoExport {
  blob: Blob;
  ext: string;
  container: string;
  brand: string;
  seconds: number;
  audio: boolean;
  codec: string;
  ms: number;
}

export interface LoadedImage {
  ok: boolean;
  img: HTMLImageElement | null;
  name: string;
}

function audioContextClass(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  const webkit = (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return window.AudioContext || webkit;
}

export function canRenderVideo(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      typeof MediaRecorder !== 'undefined'
      && typeof canvas.captureStream === 'function'
      && typeof canvas.getContext === 'function',
    );
  } catch {
    return false;
  }
}

/** Canonical codecs first, browser default MP4 next, WebM as the last resort. */
export function pickRecMime(): string {
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.640028,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const candidate of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) return candidate;
    } catch {
      // Unsupported browser: try the next candidate.
    }
  }
  return '';
}

/** The file is named after the bytes actually written, never after the request. */
export function sniffContainer(head: Uint8Array): { container: string; ext: string; brand: string } {
  const ascii = (offset: number, text: string): boolean => {
    if (head.length < offset + text.length) return false;
    for (let i = 0; i < text.length; i += 1) {
      if (head[offset + i] !== text.charCodeAt(i)) return false;
    }
    return true;
  };
  if (head.length >= 12 && ascii(4, 'ftyp')) {
    return {
      container: 'mp4',
      ext: 'mp4',
      brand: String.fromCharCode(head[8], head[9], head[10], head[11]),
    };
  }
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
    return { container: 'webm', ext: 'webm', brand: 'ebml' };
  }
  return { container: '', ext: '', brand: '' };
}

export async function sniffBlob(blob: Blob): Promise<{ container: string; ext: string; brand: string }> {
  try {
    const head = blob.slice(0, 16);
    const buffer = await head.arrayBuffer();
    return sniffContainer(new Uint8Array(buffer));
  } catch {
    return sniffContainer(new Uint8Array(0));
  }
}

export function loadImageForShow(photo: { url: string; name: string }): Promise<LoadedImage> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve({ ok: true, img: image, name: photo.name });
    image.onerror = () => resolve({ ok: false, img: null, name: photo.name });
    image.src = resolveAppUrl(photo.url);
  });
}

type EasingKey = 'ease' | 'wave' | 'slide' | 'easeOut' | 'easeIn';
const BEZIER: Record<EasingKey, [number, number, number, number]> = {
  ease: [0.25, 0.1, 0.25, 1],
  wave: [0.45, 0.05, 0.35, 1],
  slide: [0.22, 0.61, 0.36, 1],
  easeOut: [0, 0, 0.58, 1],
  easeIn: [0.42, 0, 1, 1],
};
const easingCache = new Map<EasingKey, (progress: number) => number>();

/** Newton/bisection solver for the original CSS cubic-bezier timing functions. */
function easing(name: EasingKey): (progress: number) => number {
  const cached = easingCache.get(name);
  if (cached) return cached;
  const b = BEZIER[name] || BEZIER.ease;
  const cx = 3 * b[0];
  const bx = 3 * (b[2] - b[0]) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * b[1];
  const by = 3 * (b[3] - b[1]) - cy;
  const ay = 1 - cy - by;
  const fx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const fy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  const solve = (progress: number): number => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    let t = progress;
    for (let i = 0; i < 8; i += 1) {
      const error = fx(t) - progress;
      if (Math.abs(error) < 1e-5) return fy(t);
      const slope = dx(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }
    let low = 0;
    let high = 1;
    for (let i = 0; i < 24; i += 1) {
      t = (low + high) / 2;
      if (fx(t) < progress) low = t;
      else high = t;
    }
    return fy((low + high) / 2);
  };
  easingCache.set(name, solve);
  return solve;
}

interface LayerOptions {
  alpha?: number;
  scale?: number;
  dx?: number;
  dy?: number;
  waveAt?: number;
  waveAmp?: number;
}

function drawShowLayer(
  ctx: CanvasRenderingContext2D,
  item: LoadedImage | null | undefined,
  width: number,
  height: number,
  options: LayerOptions = {},
): void {
  const alpha = options.alpha == null ? 1 : Math.max(0, Math.min(1, options.alpha));
  ctx.save();
  if (alpha <= 0) {
    ctx.restore();
    return;
  }
  ctx.globalAlpha = alpha;
  if (!item || !item.ok || !item.img) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#131520';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(item?.name || 'Photo').slice(0, 44), width / 2, height / 2);
    ctx.restore();
    return;
  }
  if (options.waveAt != null) {
    const amplitude = (options.waveAmp || 0) * width;
    const edge = (y: number) => options.waveAt! * width + amplitude * Math.sin((2 * Math.PI * y) / (0.6 * height));
    ctx.beginPath();
    ctx.moveTo(edge(0), -2);
    const segments = 24;
    for (let i = 1; i <= segments; i += 1) {
      ctx.lineTo(edge((i / segments) * height), (i / segments) * height);
    }
    ctx.lineTo(-2 * width, height + 2);
    ctx.lineTo(-2 * width, -2);
    ctx.closePath();
    ctx.clip();
  }
  const image = item.img;
  const iw = image.naturalWidth || 16;
  const ih = image.naturalHeight || 9;
  const fit = Math.max(width / iw, height / ih) * (options.scale || 1);
  const w = iw * fit;
  const h = ih * fit;
  ctx.drawImage(image, (width - w) / 2 + (options.dx || 0) * width, (height - h) / 2 + (options.dy || 0) * height, w, h);
  ctx.restore();
}

function drawHandoff(
  ctx: CanvasRenderingContext2D,
  from: LoadedImage,
  to: LoadedImage,
  progress: number,
  width: number,
  height: number,
  animation: AnimationName | 'none',
): void {
  if (animation === 'none' || progress >= 1) {
    drawShowLayer(ctx, to, width, height);
    return;
  }
  if (animation === 'fade') {
    const eased = easing('ease')(progress);
    drawShowLayer(ctx, from, width, height, { alpha: 1 - eased });
    drawShowLayer(ctx, to, width, height, { alpha: eased });
    return;
  }
  if (animation === 'wave') {
    drawShowLayer(ctx, from, width, height);
    const ramp = Math.min(1, Math.min(progress, 1 - progress) / 0.25);
    drawShowLayer(ctx, to, width, height, {
      waveAt: easing('wave')(progress) * 1.1,
      waveAmp: 0.1 * ramp,
    });
    return;
  }
  if (animation === 'up') {
    const eased = easing('slide')(progress);
    drawShowLayer(ctx, from, width, height, { dy: -0.14 * eased, alpha: 1 - 0.75 * eased });
    drawShowLayer(ctx, to, width, height, { dy: 1 - eased });
    return;
  }
  if (animation === 'left') {
    const eased = easing('slide')(progress);
    drawShowLayer(ctx, from, width, height, { dx: -eased });
    drawShowLayer(ctx, to, width, height, { dx: 1 - eased });
    return;
  }
  const zoomIn = easing('easeOut')(progress);
  const zoomOut = easing('easeIn')(progress);
  drawShowLayer(ctx, from, width, height, { scale: 1 - 0.18 * zoomOut, alpha: 1 - zoomOut });
  drawShowLayer(ctx, to, width, height, {
    scale: 1.32 - 0.32 * zoomIn,
    alpha: progress <= 0.6 ? easing('easeOut')(progress / 0.6) : 1,
  });
}

/**
 * Records the show on a 1280x720 canvas at 30 fps using the studio's own
 * schedule. Music is decoded to a buffer first so picture and sound share the
 * recorder clock; a live element graph is the fallback for undecodable tracks.
 */
export function renderShowToVideo(
  setup: ShowSetup,
  onStep: (seconds: number, total: number) => void,
): Promise<VideoExport> {
  return new Promise((resolve, reject) => {
    const width = 1280;
    const height = 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('This browser cannot draw the show.'));
      return;
    }
    const schedule: ShowSchedule = showSchedule(setup);
    const photos = setup.photos;
    const animation: AnimationName | 'none' = photos.length > 1 ? schedule.animation : 'none';
    const totalMs = schedule.total;

    Promise.all(photos.map(loadImageForShow)).then((images) => {
      let audioElement: HTMLAudioElement | null = null;
      let audioContext: AudioContext | null = null;
      let sourceNode: AudioBufferSourceNode | null = null;
      let rafId = 0;
      let armTimer = 0;
      let started = false;
      let settled = false;
      let audioLive = false;
      let clockStart = 0;
      let stream: MediaStream;

      const cleanup = () => {
        cancelAnimationFrame(rafId);
        try { sourceNode?.stop(); } catch { /* already stopped */ }
        try { audioElement?.pause(); } catch { /* already paused */ }
        try { void audioContext?.close(); } catch { /* already closed */ }
      };
      const stopTracks = () => {
        try { stream.getTracks().forEach((track) => track.stop()); } catch { /* no tracks */ }
      };
      try {
        stream = canvas.captureStream(30);
      } catch (error) {
        reject(error);
        return;
      }

      const buildBufferAudio = async (): Promise<void> => {
        const AudioCtor = audioContextClass();
        if (!AudioCtor || !setup.audio?.url) throw new Error('no sound path');
        audioContext = new AudioCtor();
        const response = await fetch(resolveAppUrl(setup.audio.url));
        if (!response.ok) throw new Error('the song could not be read');
        const blob = await response.blob();
        if (blob.size > 120 * 1024 * 1024) throw new Error('that track is too heavy to hold in memory');
        const data = await blob.arrayBuffer();
        const buffer = await new Promise<AudioBuffer>((ok, bad) => {
          const decoded = audioContext!.decodeAudioData(data, ok, bad);
          if (decoded && typeof decoded.then === 'function') decoded.then(ok, bad);
        });
        const gain = audioContext.createGain();
        gain.gain.value = Math.max(0, Math.min(1, (Number(setup.volume) || 80) / 100));
        const destination = audioContext.createMediaStreamDestination();
        gain.connect(destination);
        gain.connect(audioContext.destination);
        destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
        sourceNode = audioContext.createBufferSource();
        sourceNode.buffer = buffer;
        if (setup.audio.loop !== false && buffer.duration > 0.2) {
          sourceNode.loop = true;
          sourceNode.loopStart = 0;
          sourceNode.loopEnd = buffer.duration;
        }
        sourceNode.connect(gain);
      };

      const buildElementAudio = (): boolean => {
        try {
          audioElement = new Audio();
          audioElement.src = resolveAppUrl(setup.audio!.url);
          audioElement.loop = setup.audio!.loop !== false;
          audioElement.preload = 'auto';
          audioElement.crossOrigin = 'anonymous';
          const AudioCtor = audioContextClass();
          if (AudioCtor) {
            audioContext = new AudioCtor();
            if (audioContext.state === 'suspended') void audioContext.resume();
            const node = audioContext.createMediaElementSource(audioElement);
            const gain = audioContext.createGain();
            gain.gain.value = Math.max(0, Math.min(1, (Number(setup.volume) || 80) / 100));
            const destination = audioContext.createMediaStreamDestination();
            node.connect(gain);
            gain.connect(destination);
            gain.connect(audioContext.destination);
            destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
          }
        } catch {
          audioElement = null;
        }
        return Boolean(audioElement);
      };

      const mime = pickRecMime();
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(
          stream,
          mime ? { mimeType: mime, videoBitsPerSecond: 3_500_000 } : undefined,
        );
      } catch (error) {
        cleanup();
        stopTracks();
        reject(error);
        return;
      }

      const parts: Blob[] = [];
      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size) parts.push(event.data);
      };
      recorder.onerror = (event: Event) => {
        if (settled) return;
        settled = true;
        cleanup();
        stopTracks();
        const errorEvent = event as ErrorEvent;
        reject(errorEvent.error || new Error('Recording failed.'));
      };
      recorder.onstop = () => {
        if (settled) return;
        settled = true;
        cleanup();
        stopTracks();
        const asked = String(recorder.mimeType || mime || 'video/webm').split(';')[0];
        const guess = asked.includes('mp4') ? 'mp4' : 'webm';
        void sniffBlob(new Blob(parts, { type: `video/${guess}` })).then((sniffed) => {
          resolve({
            blob: new Blob(parts, { type: `video/${sniffed.ext || guess}` }),
            ext: sniffed.ext || guess,
            container: sniffed.container || guess,
            brand: sniffed.brand || '',
            seconds: Math.round(totalMs / 1000),
            audio: audioLive,
            codec: asked,
            ms: totalMs,
          });
        });
      };

      const paint = (time: number) => {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, height);
        let index = 0;
        for (let i = schedule.slots.length - 1; i >= 0; i -= 1) {
          if (time >= schedule.slots[i]) {
            index = i;
            break;
          }
        }
        const since = time - schedule.slots[index];
        if (index === 0 || animation === 'none' || since >= schedule.wipe) {
          drawShowLayer(ctx, images[index], width, height);
        } else {
          drawHandoff(ctx, images[index - 1], images[index], since / schedule.wipe, width, height, animation);
        }
      };

      const begin = () => {
        if (started) return;
        started = true;
        window.clearTimeout(armTimer);
        clockStart = performance.now();
        if (sourceNode && audioContext) {
          try { sourceNode.start(audioContext.currentTime + 0.005); } catch { /* already started */ }
        }
        const draw = (now: number) => {
          const elapsed = now - clockStart;
          paint(elapsed);
          onStep(Math.min(Math.round(elapsed / 1000), Math.round(totalMs / 1000)), Math.round(totalMs / 1000));
          if (elapsed >= totalMs) {
            try {
              recorder.stop();
            } catch (error) {
              if (!settled) {
                settled = true;
                cleanup();
                stopTracks();
                reject(error);
              }
            }
            return;
          }
          rafId = requestAnimationFrame(draw);
        };
        try {
          recorder.start(250);
        } catch (error) {
          if (!settled) {
            settled = true;
            cleanup();
            stopTracks();
            reject(error);
          }
          return;
        }
        rafId = requestAnimationFrame(draw);
      };

      if (!setup.audio?.url) {
        begin();
        return;
      }
      buildBufferAudio().then(() => {
        audioLive = true;
        if (audioContext && audioContext.state !== 'running' && audioContext.resume) {
          void audioContext.resume().then(begin, begin);
          window.setTimeout(begin, 1500);
          return;
        }
        begin();
      }, () => {
        try { void audioContext?.close(); } catch { /* already closed */ }
        audioContext = null;
        sourceNode = null;
        if (!buildElementAudio()) {
          begin();
          return;
        }
        const onFlow = () => {
          audioLive = true;
          if (!started) {
            begin();
            return;
          }
          const lag = (performance.now() - clockStart) / 1000;
          const duration = Number(audioElement?.duration);
          if (lag > 0.35 && Number.isFinite(duration) && duration > 0) {
            try {
              if (audioElement) {
                audioElement.currentTime = audioElement.loop ? lag % duration : Math.min(lag, duration);
              }
            } catch { /* browser refused the seek */ }
          }
        };
        audioElement?.addEventListener('playing', onFlow);
        audioElement?.addEventListener('error', () => { if (!audioLive) begin(); });
        armTimer = window.setTimeout(() => { if (!audioLive) begin(); }, 12_000);
        try {
          const played = audioElement?.play();
          if (played) void played.catch(() => { /* a silent show is still a show */ });
        } catch { /* browser refused playback */ }
      });
    }, reject);
  });
}
