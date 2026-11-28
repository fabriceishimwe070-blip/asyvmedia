import {
  ANIMATIONS,
  SAVE_MARK,
  SAVE_VERSION,
  type AnimationName,
  type ShowSetup,
  type StudioAudio,
  type StudioPhoto,
} from './types';

/** UTF-8 safe base64, equivalent to the legacy `btoa(unescape(encodeURIComponent(s)))`. */
export function base64EncodeUtf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export function base64DecodeUtf8(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Exact legacy codec: marker + stripped base64 JSON + version. */
export function encodeSetup(setup: ShowSetup): string {
  return `${SAVE_MARK}:${base64EncodeUtf8(JSON.stringify(setup)).replace(/=+$/, '')}:${SAVE_VERSION}`;
}

function asAnimation(value: unknown): AnimationName {
  return ANIMATIONS.includes(value as AnimationName) ? (value as AnimationName) : 'fade';
}

function asPhoto(value: unknown): StudioPhoto | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const url = typeof raw.url === 'string' ? raw.url : '';
  if (!url) return null;
  return {
    url,
    name: typeof raw.name === 'string' ? raw.name : 'Photo',
    by: typeof raw.by === 'string' ? raw.by : '',
    postId: Number(raw.postId) || 0,
  };
}

function asAudio(value: unknown): StudioAudio | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const url = typeof raw.url === 'string' ? raw.url : '';
  if (!url || isLocalUrl(url)) return null;
  return {
    url,
    name: typeof raw.name === 'string' ? raw.name : '',
    loop: raw.loop !== false,
  };
}

/**
 * Reads the save codec from a feed description. The regex is the same one the
 * original add-on used, so old posts remain readable.
 */
export function decodeDescription(description: unknown): ShowSetup | null {
  const match = /ASYVSSL_SAVE_V1:([A-Za-z0-9+/_-]+):(\d+)/.exec(String(description ?? ''));
  if (!match) return null;
  try {
    const parsed = JSON.parse(base64DecodeUtf8(match[1])) as Record<string, unknown>;
    if (!parsed || !Array.isArray(parsed.photos)) return null;
    const photos = parsed.photos.map(asPhoto).filter((photo): photo is StudioPhoto => photo !== null);
    if (!photos.length) return null;
    const interval = Number(parsed.intervalMs);
    return {
      v: SAVE_VERSION,
      intervalMs: Number.isFinite(interval) && interval > 0 ? interval : 5000,
      animation: asAnimation(parsed.animation),
      loop: parsed.loop !== false,
      volume: Number.isFinite(Number(parsed.volume)) ? Number(parsed.volume) : 80,
      photos,
      audio: asAudio(parsed.audio),
    };
  } catch {
    return null;
  }
}

/** Human-readable prefix followed by the encoded setup, exactly as before. */
export function makeDescription(setup: ShowSetup, photoCount = setup.photos.length): string {
  const seconds = Math.round(setup.intervalMs / 100) / 10;
  const prefix = `Saved from the Slideshow Studio - ${photoCount} photos, ${seconds}s each, ${setup.animation} transition. `;
  return prefix + encodeSetup(setup);
}

/** A fresh 32-hex id, shaped like the app's own publisher retry token. */
export function randomToken(): string {
  try {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => `0${byte.toString(16)}`.slice(-2)).join('');
  } catch {
    let token = '';
    for (let i = 0; i < 32; i += 1) token += Math.floor(Math.random() * 16).toString(16);
    return token;
  }
}

export function isLocalUrl(url: string): boolean {
  return /^(blob:|data:)/i.test(String(url || ''));
}

/** Turn a fully resolved same-origin URL back into the stored app-relative path. */
export function toStoredUrl(url: string): string {
  const value = String(url || '');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  if (origin && value.startsWith(`${origin}/`)) return value.slice(origin.length + 1);
  return value;
}

export function resolveAppUrl(url: string): string {
  const value = String(url || '');
  if (/^(https?:|blob:|data:)/i.test(value)) return value;
  try {
    return new URL(value, document.baseURI).href;
  } catch {
    return value;
  }
}

export function secondsLabel(ms: number): string {
  return ms % 1000 === 0 ? `${ms / 1000}s` : `${(ms / 1000).toFixed(1)}s`;
}

export function animationLabel(name: AnimationName): string {
  return { fade: 'Fade', wave: 'Wave', up: 'Slide Up', left: 'Slide Left', zoom: 'Zoom' }[name] || name;
}
