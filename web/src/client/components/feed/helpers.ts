import type { SyntheticEvent } from 'react';
import { apiGet, apiUrl, errorMessage } from '../../api';
import type { DownloadAccess, FeedPost } from './types';

export const FALLBACK_AVATAR = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200';
export const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800';

export function num(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function fmt(value: unknown): string {
  return num(value).toLocaleString();
}

export function timeAgoLabel(value: unknown): string {
  if (!value) return '';
  let stamp: number;
  if (typeof value === 'number') stamp = value;
  else {
    const text = String(value);
    stamp = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(text)
      ? Date.parse(`${text.replace(' ', 'T')}${text.endsWith('Z') ? '' : 'Z'}`)
      : Date.parse(text);
  }
  if (!stamp || Number.isNaN(stamp)) return String(value).slice(0, 10);
  const diff = Math.max(0, Date.now() - stamp);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(stamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function onImageError(event: SyntheticEvent<HTMLImageElement>, fallback = FALLBACK_IMAGE): void {
  const image = event.currentTarget;
  image.onerror = null;
  if (image.src !== fallback) image.src = fallback;
}

export function patchPost(list: FeedPost[], id: number, patch: Partial<FeedPost>): FeedPost[] {
  return list.map((post) => (Number(post.id) === Number(id) ? { ...post, ...patch } : post));
}

export async function downloadProduction(
  postId: number,
  report: (message: string, kind?: 'success' | 'error' | 'info') => void,
  onDenied: (access: DownloadAccess) => void,
  knownAccess?: DownloadAccess | null,
): Promise<void> {
  try {
    let access = knownAccess ?? null;
    if (!access) access = await apiGet<DownloadAccess>('get_download_access');
    if (!access?.allowed) {
      onDenied(access ?? { allowed: false, status: 'none', reason: 'Please sign in to download productions.' });
      return;
    }
    const fresh = await apiGet<DownloadAccess>('get_download_access', { check: Date.now() });
    if (!fresh.allowed) {
      onDenied(fresh);
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = apiUrl('download_post', { post_id: postId });
    anchor.download = '';
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } catch (error) {
    report(errorMessage(error), 'error');
  }
}

export function shareUrl(url: string, title: string, fallbackMessage: string, report: (message: string) => void): void {
  if (typeof navigator !== 'undefined' && navigator.share) {
    void navigator.share({ title, text: `Check out "${title}" on ASYVMEDIA!`, url }).catch(() => undefined);
  } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
    void navigator.clipboard.writeText(url).then(() => report(fallbackMessage)).catch(() => undefined);
  }
}
