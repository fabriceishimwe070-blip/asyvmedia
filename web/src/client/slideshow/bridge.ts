import { apiGet } from '../api';
import { savedShowsFromPosts } from './registry';
import type {
  AddonGlobal,
  SavedShow,
  StudioGlobal,
  StudioHandle,
  StudioPhoto,
} from './types';

declare global {
  interface Window {
    AsyvSlideshow?: StudioGlobal;
    AsyvSlideshowAddon?: AddonGlobal;
    loadFeed?: (force?: boolean) => void;
  }
}

let studio: StudioHandle | null = null;
const waiting: Array<(handle: StudioHandle) => void> = [];
let shows: SavedShow[] = [];
const subscribers = new Set<() => void>();

function withStudio(action: (handle: StudioHandle) => void): void {
  if (studio) {
    action(studio);
    return;
  }
  waiting.push(action);
}

/** Called by the mounted React component; flushes commands issued too early. */
export function registerStudio(handle: StudioHandle): () => void {
  studio = handle;
  while (waiting.length) {
    const action = waiting.shift();
    if (action) action(handle);
  }
  return () => {
    if (studio === handle) studio = null;
  };
}

export function getSavedShows(): SavedShow[] {
  return shows.slice();
}

export function findSavedShow(id: number): SavedShow | undefined {
  const numericId = Number(id);
  return shows.find((show) => show.id === numericId);
}

export function setSavedShows(next: SavedShow[]): void {
  shows = next.slice();
  subscribers.forEach((listener) => listener());
}

export function subscribeSavedShows(listener: () => void): () => void {
  subscribers.add(listener);
  return () => subscribers.delete(listener);
}

export function addLocalSavedShow(show: SavedShow): void {
  if (!show.id) return;
  setSavedShows([...shows.filter((entry) => entry.id !== show.id), show].sort((a, b) => a.id - b.id));
}

/** Reads the feed once and remembers every saved show carried in a description. */
export async function refreshShows(): Promise<SavedShow[]> {
  try {
    const data = await apiGet<{ posts?: unknown }>('get_posts');
    setSavedShows(savedShowsFromPosts(data.posts));
  } catch {
    // Keep the last known queue: the studio itself must still work offline.
  }
  return getSavedShows();
}

export function playShow(id: number): boolean {
  const show = findSavedShow(id);
  if (!show) return false;
  withStudio((handle) => handle.applyShow(show, true, true));
  return true;
}

export function editShow(id: number): boolean {
  const show = findSavedShow(id);
  if (!show) return false;
  withStudio((handle) => handle.applyShow(show, false, false));
  return true;
}

function installGlobalsOnce(): void {
  if (typeof window === 'undefined') return;
  const studioGlobal: StudioGlobal = {
    open: () => withStudio((handle) => handle.open()),
    close: () => withStudio((handle) => handle.close()),
    openWith: (items: StudioPhoto[]) => withStudio((handle) => handle.openWith(items || [])),
  };
  const addonGlobal: AddonGlobal = {
    publish: () => withStudio((handle) => handle.publish()),
    shows: () => getSavedShows(),
    play: (id: number) => playShow(id),
    edit: (id: number) => editShow(id),
  };
  window.AsyvSlideshow = studioGlobal;
  window.AsyvSlideshowAddon = addonGlobal;
}

/** Safe to call repeatedly from the component mount effect. */
export function installGlobals(): void {
  installGlobalsOnce();
}

installGlobalsOnce();
