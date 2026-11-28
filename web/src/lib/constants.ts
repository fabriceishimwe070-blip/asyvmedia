// Business constants ported verbatim from the original config.php.
export const ORGANIZATION_ID = 1;
export const APP_NAME = 'ASYVMEDIA STUDIO';
export const APP_TAGLINE =
  'Village Cinema, Vertical Shorts, Live Streaming & Creator Monetization Studio';

export const DEFAULT_CREATOR_SHARE_PERCENTAGE = 70.0;
export const DEFAULT_PLATFORM_SHARE_PERCENTAGE = 30.0;
export const DEFAULT_SHORTS_CREATOR_SHARE_PERCENTAGE = 45.0;
export const DEFAULT_SHORTS_PLATFORM_SHARE_PERCENTAGE = 55.0;
export const DEFAULT_FAN_FUNDING_CREATOR_SHARE = 70.0;
export const DEFAULT_MIN_PAYOUT_THRESHOLD = 50.0;
export const PAYMENT_MODE_TEST = true;

export const LIVE_STREAM_RTMP_INGEST = 'rtmp://live.asyvmedia.org/live';
export const LIVE_STREAM_HLS_PLAYBACK = 'https://live.asyvmedia.org/hls';

export const QUALITY_TIERS = [1080, 720, 480, 360] as const;
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
export const SESSION_COOKIE = 'asyv_session';

export const CATEGORIES = [
  'All',
  'Landscape',
  'Nature',
  'Cinematic Reel',
  'Architectural',
  'Street',
  'Live Streams',
] as const;
