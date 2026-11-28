export interface FeedPost {
  id: number;
  user_id: number;
  title: string;
  description?: string | null;
  category?: string | null;
  media_type: string;
  media_url: string;
  thumbnail_url?: string | null;
  duration_seconds?: number;
  duration_formatted?: string;
  views?: number;
  likes_count?: number;
  dislikes_count?: number;
  comments_count?: number;
  flowers_count?: number;
  visibility?: string;
  created_at?: string;
  live_stream_id?: number | null;
  creator_name?: string;
  creator_username?: string;
  creator_avatar?: string;
  creator_specialty?: string;
  creator_gear?: string;
  creator_subscribers_count?: number;
  creator_followers_count?: number;
  is_liked?: boolean;
  is_disliked?: boolean;
  is_watch_later?: boolean;
  is_subscribed?: boolean;
  is_following?: boolean;
  download?: DownloadAccess | null;
  [key: string]: unknown;
}

export interface FeedComment {
  id: number;
  post_id: number;
  comment_text: string;
  created_at: string;
  author_name?: string;
  author_avatar?: string;
  author_role?: string;
  user_name?: string;
  user_avatar?: string;
  [key: string]: unknown;
}

export interface DownloadAccess {
  allowed?: boolean;
  status?: string;
  reason?: string;
  request?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface FlowerTarget {
  type: 'theater' | 'shorts' | 'lightbox' | 'live';
  postId: number;
}

export interface PostDetails {
  post: FeedPost;
  related: FeedPost[];
  qualities?: Array<Record<string, unknown>>;
  transcode?: Record<string, unknown>;
  download?: DownloadAccess;
}
