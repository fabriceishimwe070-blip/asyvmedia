export interface AppUser {
  id: number;
  name: string;
  username?: string | null;
  email?: string | null;
  role: 'admin' | 'member' | 'public';
  avatar?: string | null;
  banner_url?: string | null;
  bio?: string | null;
  specialty?: string | null;
  gear?: string | null;
  theme_mode?: string | null;
  theme_accent?: string | null;
  subscribers_count?: number;
  followers_count?: number;
  [key: string]: unknown;
}

export interface Post {
  id: number;
  user_id: number;
  title: string;
  description?: string | null;
  category?: string | null;
  media_type: 'short_video' | 'long_video' | 'image' | string;
  media_url: string;
  thumbnail_url?: string | null;
  visibility?: 'published' | 'draft' | string;
  duration_seconds?: number;
  duration_formatted?: string;
  views?: number;
  likes_count?: number;
  dislikes_count?: number;
  comments_count?: number;
  creator_name?: string;
  creator_username?: string;
  creator_avatar?: string;
  creator_specialty?: string;
  user_has_liked?: boolean;
  user_has_disliked?: boolean;
  is_subscribed?: boolean;
  is_following?: boolean;
  in_watch_later?: boolean;
  created_at?: string;
  [key: string]: unknown;
}

export interface Comment {
  id: number;
  post_id: number;
  user_id: number;
  comment_text: string;
  created_at: string;
  user_name?: string;
  user_avatar?: string;
  [key: string]: unknown;
}

export interface LiveStream {
  id: number;
  title: string;
  description?: string | null;
  creator_id: number;
  creator_name?: string;
  creator_avatar?: string;
  stream_status?: string;
  playback_url?: string | null;
  thumbnail_url?: string | null;
  viewer_count?: number;
  category?: string | null;
  [key: string]: unknown;
}

export type ToastKind = 'success' | 'error' | 'info';
