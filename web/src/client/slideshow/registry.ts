import type { Post } from '../types';
import { decodeDescription } from './codec';
import type { LibraryData, LibraryItem, SavedShow, ShowSetup, StudioPhoto } from './types';

function asPosts(value: unknown): Post[] {
  return Array.isArray(value) ? (value as Post[]) : [];
}

function postUrl(post: Post): string {
  return String(post.media_url || post.thumbnail_url || '');
}

function isLibraryPhoto(post: Post): boolean {
  return post.media_type === 'image' && postUrl(post) !== '';
}

function isLibrarySound(post: Post): boolean {
  return ['long_video', 'short_video', 'live_replay'].includes(post.media_type) && postUrl(post) !== '';
}

function libraryItem(post: Post, myId: number): LibraryItem {
  return {
    postId: Number(post.id) || 0,
    url: postUrl(post),
    name: String(post.title || 'Untitled production'),
    by: String(post.creator_name || 'ASYVMEDIA creator'),
    type: String(post.media_type || ''),
    mine: Boolean(myId) && Number(post.user_id) === Number(myId),
  };
}

/** Photos and sounds offered by the one library picker, read from get_posts. */
export function libraryFromPosts(posts: unknown, myId = 0): LibraryData {
  const list = asPosts(posts);
  return {
    photos: list.filter(isLibraryPhoto).map((post) => libraryItem(post, myId)),
    sounds: list.filter(isLibrarySound).map((post) => libraryItem(post, myId)),
  };
}

function showFromPost(post: Post): SavedShow | null {
  const setup = decodeDescription(post.description);
  if (!setup) return null;
  return {
    id: Number(post.id) || 0,
    title: String(post.title || 'Untitled show'),
    creator: String(post.creator_name || ''),
    photos: setup.photos.map((photo: StudioPhoto) => ({
      url: photo.url,
      name: photo.name || 'Photo',
      by: photo.by || '',
      postId: photo.postId || 0,
    })),
    setup,
  };
}

/** Saved shows in ascending post id, oldest first, like the original queue. */
export function savedShowsFromPosts(posts: unknown): SavedShow[] {
  return asPosts(posts)
    .map(showFromPost)
    .filter((show): show is SavedShow => show !== null && show.id > 0)
    .sort((a, b) => a.id - b.id);
}

export function mergeSavedShow(shows: SavedShow[], show: SavedShow): SavedShow[] {
  const next = shows.filter((entry) => entry.id !== show.id);
  next.push(show);
  return next.sort((a, b) => a.id - b.id);
}

export function setupFromShow(show: SavedShow): ShowSetup {
  return show.setup;
}
