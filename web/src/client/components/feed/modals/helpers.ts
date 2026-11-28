import { ApiCallError } from '../../../api';

export const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200';

/** Use the server's own error text when it supplied one, otherwise the legacy fallback. */
export function serverError(error: unknown, fallback: string): string {
  if (error instanceof ApiCallError) {
    const payloadError = error.payload.error;
    if (typeof payloadError === 'string' && payloadError) return payloadError;
  }
  return fallback;
}

export function formatTimer(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes < 10 ? '0' : ''}${minutes}:${remainder < 10 ? '0' : ''}${remainder}`;
}

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
