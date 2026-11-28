/** Shared, framework-free types for the React slideshow studio. */

export type AnimationName = 'fade' | 'wave' | 'up' | 'left' | 'zoom';

export type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'finished';

export interface StudioPhoto {
  url: string;
  name: string;
  by: string;
  postId: number;
  /** Browser-local key used for React lists and ordering. */
  key?: string;
  /** Set when the browser could not display the picture. */
  broken?: boolean;
}

export interface StudioAudio {
  url: string;
  name: string;
  loop: boolean;
}

/** Version 2 of the save codec stored in a post description. */
export interface ShowSetup {
  v: 2;
  intervalMs: number;
  animation: AnimationName;
  loop: boolean;
  volume: number;
  photos: StudioPhoto[];
  audio: StudioAudio | null;
}

export interface LibraryItem extends StudioPhoto {
  type: string;
  mine: boolean;
}

export interface LibraryData {
  photos: LibraryItem[];
  sounds: LibraryItem[];
}

export interface SavedShow {
  id: number;
  title: string;
  creator: string;
  photos: StudioPhoto[];
  setup: ShowSetup;
}

export interface StudioGlobal {
  open: () => void;
  close: () => void;
  openWith: (items: StudioPhoto[]) => void;
}

export interface AddonGlobal {
  publish: () => void;
  shows: () => SavedShow[];
  play: (id: number) => boolean;
  edit: (id: number) => boolean;
}

/** Handle a mounted studio registers so legacy globals keep working. */
export interface StudioHandle {
  open: () => void;
  close: () => void;
  openWith: (items: StudioPhoto[]) => void;
  applyShow: (show: SavedShow, playIt: boolean, autoplayRoll?: boolean) => void;
  publish: () => void;
}

export const ANIMATIONS: AnimationName[] = ['fade', 'wave', 'up', 'left', 'zoom'];

export const ANIMATION_CLASSES: Record<AnimationName, { inCls: string; outCls: string }> = {
  fade: { inCls: 'a-fade-in', outCls: 'a-fade-out' },
  wave: { inCls: 'a-wave-in', outCls: 'a-wave-out' },
  up: { inCls: 'a-up-in', outCls: 'a-up-out' },
  left: { inCls: 'a-left-in', outCls: 'a-left-out' },
  zoom: { inCls: 'a-zoom-in', outCls: 'a-zoom-out' },
};

export const INTERVAL_CHOICES: Record<string, number> = {
  '2': 2000,
  '3': 3000,
  '5': 5000,
  '10': 10000,
  '15': 15000,
  '30': 30000,
};

export const MAX_PHOTOS = 200;
export const SAVE_MARK = 'ASYVSSL_SAVE_V1';
export const SAVE_VERSION = 2;
export const LS_AUTO = 'asyvsslx_autoplay_next';
export const LS_TITLE = 'asyvsslx_last_title';
