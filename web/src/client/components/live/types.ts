import type { LiveStream } from '@/client/types';

/** Server row from get_live_stream_details (the legacy page uses these aliases). */
export interface LiveStreamDetails extends LiveStream {
  stream_key?: string | null;
  camera_device_name?: string | null;
  stream_source_type?: string | null;
  creator_username?: string | null;
  creator_subscribers_count?: number | null;
  has_live_frame?: boolean;
  live_frame_url?: string | null;
  has_live_chunk?: boolean;
  live_chunk_url?: string | null;
  live_chunk_bytes?: number;
  live_chunk_version?: number;
  live_mime_type?: string | null;
  is_subscribed?: boolean;
  recorded_video_url?: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  peak_viewers?: number;
}

export interface LiveChatMessage {
  id?: number;
  stream_id?: number;
  user_id?: number;
  author_name?: string;
  author_avatar?: string | null;
  author_role?: string;
  message_text?: string;
  message_type?: string;
  super_chat_amount?: number;
  currency?: string;
  color_tier?: string;
  is_pinned?: boolean | number | string | null;
  created_at?: string;
  [key: string]: unknown;
}

export interface DeviceSelection {
  cam: string;
  mic: string;
}

export interface DeviceOption {
  value: string;
  label: string;
}

export interface StreamListResult {
  streams?: LiveStreamDetails[];
}

export interface DetailsResult {
  stream: LiveStreamDetails;
  transport?: 'local_chunk';
}

export interface JoinResult {
  success?: boolean;
  stream_id?: number;
  stream_status?: string;
  transport?: 'local_chunk';
  message?: string;
  error?: string;
}

export interface CreateStreamResult {
  success?: boolean;
  stream_id?: number;
  stream_key?: string;
  playback_url?: string;
  rtmp_ingest_url?: string;
  camera_device_name?: string;
  transport?: 'local_chunk';
  message?: string;
  error?: string;
}

export interface ChatResult {
  chat?: LiveChatMessage[];
}

export interface ActionResult {
  success?: boolean;
  message?: string;
  error?: string;
  viewer_count?: number;
  post_id?: number;
}
