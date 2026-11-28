'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { apiGet, errorMessage } from '../../api';
import { useApp } from '../../AppContext';
import type { Post } from '../../types';
import {
  addLocalSavedShow,
  findSavedShow,
  getSavedShows,
  installGlobals,
  refreshShows,
  registerStudio,
} from '../../slideshow/bridge';
import {
  animationLabel,
  isLocalUrl,
  randomToken,
  secondsLabel,
  toStoredUrl,
} from '../../slideshow/codec';
import { libraryFromPosts } from '../../slideshow/registry';
import { publishShow } from '../../slideshow/publish';
import { nextDwellMs, transitionMs } from '../../slideshow/schedule';
import {
  ANIMATION_CLASSES,
  INTERVAL_CHOICES,
  LS_AUTO,
  LS_TITLE,
  MAX_PHOTOS,
  type AnimationName,
  type LibraryData,
  type LibraryItem,
  type PlaybackStatus,
  type SavedShow,
  type ShowSetup,
  type StudioAudio,
  type StudioHandle,
  type StudioPhoto,
} from '../../slideshow/types';
import {
  ClockIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  LeftIcon,
  NextIcon,
  PauseIcon,
  PhotoIcon,
  PlayIcon,
  PlusIcon,
  PrevIcon,
  ReloadIcon,
  SendIcon,
  SoundIcon,
  SparkIcon,
  StackIcon,
  StopIcon,
  TrashIcon,
  UpIcon,
  WaveIcon,
  ZoomIcon,
} from './Icons';

export interface SlideshowStudioProps {
  open: boolean;
  onClose: () => void;
  initialPhotos?: Array<{ url: string; name: string; by: string; postId: number }>;
}

interface LayerView {
  src: string;
  cls: string;
  z: number;
}

const ANIM_BUTTONS: Array<{ name: AnimationName; label: string; Icon: typeof PlayIcon }> = [
  { name: 'fade', label: 'Fade', Icon: SparkIcon },
  { name: 'wave', label: 'Wave', Icon: WaveIcon },
  { name: 'up', label: 'Slide Up', Icon: UpIcon },
  { name: 'left', label: 'Slide Left', Icon: LeftIcon },
  { name: 'zoom', label: 'Zoom', Icon: ZoomIcon },
];

function prefersReducedMotion(): boolean {
  try {
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function readLocal(key: string, fallback: string): string {
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private browsing: the studio still works without persistence.
  }
}

const EMPTY_LAYER: LayerView = { src: '', cls: 'asyvssl-layer', z: 1 };

/** The complete React port of the Slideshow Studio and its save/play add-on. */
export function SlideshowStudio({ open, onClose, initialPhotos }: SlideshowStudioProps) {
  const { user, toast } = useApp();

  // Controlled by the feed, but legacy globals can also open the studio. A
  // close must win even when the parent keeps its `open` prop at true.
  const [forceOpen, setForceOpen] = useState(false);
  const [suppressed, setSuppressed] = useState(false);
  const isOpen = !suppressed && (open || forceOpen);
  const wasOpenRef = useRef(open);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const photosRef = useRef<StudioPhoto[]>([]);
  const [photos, setPhotosState] = useState<StudioPhoto[]>([]);
  const setPhotos = useCallback((next: StudioPhoto[]) => {
    photosRef.current = next;
    setPhotosState(next);
  }, []);

  const indexRef = useRef(-1);
  const [index, setIndexState] = useState(-1);
  const setIndex = useCallback((next: number) => {
    indexRef.current = next;
    setIndexState(next);
  }, []);

  const playbackRef = useRef<PlaybackStatus>('idle');
  const [playback, setPlaybackState] = useState<PlaybackStatus>('idle');
  const setPlayback = useCallback((next: PlaybackStatus) => {
    playbackRef.current = next;
    setPlaybackState(next);
  }, []);

  const intervalRef = useRef(5000);
  const [intervalMs, setIntervalMsState] = useState(5000);
  const [intervalChoice, setIntervalChoice] = useState('5');
  const [customSec, setCustomSec] = useState('8');
  const animationRef = useRef<AnimationName>('fade');
  const [animation, setAnimationState] = useState<AnimationName>('fade');
  const loopRef = useRef(true);
  const [loopSlides, setLoopSlides] = useState(true);
  const volumeRef = useRef(80);
  const [volume, setVolumeState] = useState(80);
  const loopMusicRef = useRef(true);
  const [loopMusic, setLoopMusicState] = useState(true);
  const audioRef = useRef<StudioAudio | null>(null);
  const [audio, setAudioState] = useState<StudioAudio | null>(null);

  const [statusText, setStatusText] = useState('Choose photos from your ASYVMEDIA library to build the sequence.');
  const [statusKind, setStatusKind] = useState('');
  const [hintText, setHintText] = useState('');
  const [hintVisible, setHintVisible] = useState(false);

  const [libOpen, setLibOpen] = useState(false);
  const libOpenRef = useRef(false);
  const [libMode, setLibMode] = useState<'photo' | 'sound'>('photo');
  const [libSearch, setLibSearch] = useState('');
  const [libScope, setLibScope] = useState('all');
  const [library, setLibrary] = useState<LibraryData>({ photos: [], sounds: [] });
  const [libLoading, setLibLoading] = useState(false);
  const libLoadingRef = useRef(false);
  const [libLoaded, setLibLoaded] = useState(false);
  const [libError, setLibError] = useState('');
  const [picked, setPicked] = useState<Record<number, true>>({});

  const [layerA, setLayerA] = useState<LayerView>({ src: '', cls: 'asyvssl-layer', z: 2 });
  const [layerB, setLayerB] = useState<LayerView>(EMPTY_LAYER);
  const [barHidden, setBarHidden] = useState(false);
  const [theater, setTheater] = useState(false);
  const theaterRef = useRef(false);
  const [isFs, setIsFs] = useState(false);
  const isFsRef = useRef(false);
  const [dragNo, setDragNo] = useState(false);

  // localStorage is unavailable during SSR; adopt the saved values after
  // hydration so the first render matches on both sides.
  const [autoOn, setAutoOnState] = useState(true);
  const autoOnRef = useRef(autoOn);
  autoOnRef.current = autoOn;
  const [titlePlaceholder, setTitlePlaceholder] = useState('My Slideshow Exhibition');
  const [saveTitle, setSaveTitle] = useState('');
  const [videoTitle, setVideoTitle] = useState(
    'Save this slideshow to the feed (this browser cannot record a video, so the editable show is published)',
  );
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const saveTokenRef = useRef<string | null>(null);
  const [currentShowId, setCurrentShowIdState] = useState<number | null>(null);
  const currentShowIdRef = useRef<number | null>(null);
  const loadingShowRef = useRef(false);

  const seqRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const barTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const rollTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const deadlineRef = useRef(0);
  const remainingRef = useRef(0);
  const busyRef = useRef(false);
  const pendingRef = useRef<{ inWhich: 'A' | 'B'; index: number; token: number } | null>(null);
  const curRef = useRef<'A' | 'B'>('A');
  const dragFromRef = useRef<number | null>(null);
  const keyCounterRef = useRef(0);
  const stageHoverRef = useRef(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const audioElRef = useRef<HTMLAudioElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // The PHP page exposed the role globally; the React shell has it in context.
  // Prefer the legacy global when present so existing embeds keep their rights.
  const role = (typeof window !== 'undefined' ? window.ASYV_ROLE || '' : '') || user?.role || '';
  const canSave = role === 'member' || role === 'admin';

  function say(message: string, kind = ''): void {
    setStatusText(message);
    setStatusKind(kind);
  }

  function showHint(message: string, ms = 4200): void {
    setHintText(message);
    setHintVisible(true);
    if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setHintVisible(false), ms);
  }

  function setShowId(id: number | null): void {
    currentShowIdRef.current = id;
    setCurrentShowIdState(id);
  }

  function markEdited(): void {
    if (!loadingShowRef.current) setShowId(null);
  }

  function setIntervalMs(ms: number, announce = true): void {
    intervalRef.current = ms;
    setIntervalMsState(ms);
    if (playbackRef.current === 'playing' && !busyRef.current && photosRef.current.length > 1) {
      remainingRef.current = 0;
      scheduleNext(ms);
    }
    if (announce && photosRef.current.length) {
      say(`Every photo now shows for ${secondsLabel(ms)}.`, playbackRef.current === 'playing' ? 'playing' : 'idle');
    }
  }

  function applyAnimation(name: AnimationName, announce = true): void {
    if (!ANIMATION_CLASSES[name]) return;
    animationRef.current = name;
    setAnimationState(name);
    if (announce && photosRef.current.length) {
      say(`Transition set to ${animationLabel(name)}.`, playbackRef.current === 'playing' ? 'playing' : 'idle');
    }
  }

  function applyFinishMode(mode: 'loop' | 'stop', announce = false): void {
    const loop = mode !== 'stop';
    loopRef.current = loop;
    setLoopSlides(loop);
    if (announce) say(loop ? 'On finish: loop back to the first photo.' : 'On finish: stop on the last photo.', 'idle');
  }

  function stopProgress(): void {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (fillRef.current) fillRef.current.style.width = '0%';
  }

  function startProgress(ms: number): void {
    if (!fillRef.current) return;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const tick = (now: number) => {
      if (playbackRef.current !== 'playing') {
        rafRef.current = null;
        return;
      }
      const left = deadlineRef.current - now;
      const percent = Math.max(0, Math.min(100, (1 - left / ms) * 100));
      if (fillRef.current) fillRef.current.style.width = `${percent.toFixed(1)}%`;
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }

  function scheduleRollAfter(ms: number): void {
    if (rollTimerRef.current !== null) window.clearTimeout(rollTimerRef.current);
    rollTimerRef.current = window.setTimeout(() => rollToNextShow(), ms);
  }

  function finishShow(): void {
    setPlayback('finished');
    deadlineRef.current = 0;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    stopProgress();
    const element = audioElRef.current;
    if (element && loopMusicRef.current === false && !element.paused) {
      try { element.pause(); } catch { /* already paused */ }
    }
    const count = photosRef.current.length;
    say(`Finished — last of ${count} photo${count === 1 ? '' : 's'}. Press Play to start again.`, 'idle');
    if (currentShowIdRef.current !== null && autoOnRef.current) {
      scheduleRollAfter(900);
    }
  }

  function scheduleNext(ms: number): void {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (playbackRef.current !== 'playing' || photosRef.current.length < 2) {
      stopProgress();
      return;
    }
    const duration = Math.max(400, ms || intervalRef.current);
    deadlineRef.current = performance.now() + duration;
    timerRef.current = window.setTimeout(() => advance(), duration);
    startProgress(duration);
  }

  function advance(): void {
    if (playbackRef.current !== 'playing') return;
    const list = photosRef.current;
    if (indexRef.current >= list.length - 1) {
      if (!loopRef.current) {
        finishShow();
        return;
      }
      showPhoto(0, true);
      return;
    }
    showPhoto(indexRef.current + 1, true);
  }

  function setLayer(which: 'A' | 'B', view: LayerView): void {
    if (which === 'A') setLayerA(view);
    else setLayerB(view);
  }

  function settleLayers(which: 'A' | 'B'): void {
    setLayer(which, { ...EMPTY_LAYER, src: getLayerSrc(which), cls: 'asyvssl-layer is-shown is-top', z: 2 });
    const other: 'A' | 'B' = which === 'A' ? 'B' : 'A';
    setLayer(other, { ...EMPTY_LAYER, src: getLayerSrc(other), cls: 'asyvssl-layer', z: 1 });
    curRef.current = which;
    busyRef.current = false;
    pendingRef.current = null;
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = null;
  }

  // Layer src is read from the DOM ref during a hand-off: React state may not
  // have committed the newest frame at the moment a transition is settled.
  function getLayerSrc(which: 'A' | 'B'): string {
    const layer = which === 'A' ? layerARef.current : layerBRef.current;
    return layer?.querySelector('img')?.getAttribute('src') || '';
  }

  const layerARef = useRef<HTMLDivElement>(null);
  const layerBRef = useRef<HTMLDivElement>(null);

  function finishTransition(token: number): void {
    const pending = pendingRef.current;
    if (!pending || token !== seqRef.current) return;
    settleLayers(pending.inWhich);
    if (playbackRef.current === 'playing') scheduleNext(nextDwellMs(intervalRef.current));
  }

  function markBroken(position: number): void {
    setPhotos(photosRef.current.map((photo, i) => (i === position ? { ...photo, broken: true } : photo)));
  }

  function showPhoto(position: number, animate: boolean): void {
    const list = photosRef.current;
    if (!list.length) {
      resetStage();
      return;
    }
    const target = Math.max(0, Math.min(list.length - 1, position));
    const entry = list[target];
    if (entry.broken) {
      showHint(`"${entry.name}" cannot be read by the browser.`, 4000);
      return;
    }

    const token = ++seqRef.current;
    const inWhich: 'A' | 'B' = curRef.current === 'A' ? 'B' : 'A';
    const outWhich: 'A' | 'B' = inWhich === 'A' ? 'B' : 'A';
    const preload = new Image();
    preload.src = entry.url;
    const ready: Promise<'failed' | void> = typeof preload.decode === 'function'
      ? preload.decode().then(() => undefined, () => 'failed' as const)
      : new Promise((resolve) => {
        preload.onload = () => resolve();
        preload.onerror = () => resolve('failed' as const);
      });

    void ready.then((failed) => {
      if (token !== seqRef.current) return;
      if (failed === 'failed') {
        markBroken(target);
        showHint(`"${entry.name}" could not be displayed — skipping it.`, 4500);
        const nextIndex = target + 1;
        if (nextIndex >= list.length) {
          if (playbackRef.current === 'playing') finishShow();
          return;
        }
        showPhoto(nextIndex, false);
        return;
      }

      setIndex(target);
      if (!animate || prefersReducedMotion()) {
        setLayer(inWhich, { src: entry.url, cls: 'asyvssl-layer is-shown is-top', z: 2 });
        setLayer(outWhich, { ...EMPTY_LAYER, cls: 'asyvssl-layer', z: 1 });
        curRef.current = inWhich;
        if (playbackRef.current === 'playing') scheduleNext(remainingRef.current || intervalRef.current);
        return;
      }

      const kind = animationRef.current;
      const duration = transitionMs(intervalRef.current);
      busyRef.current = true;
      pendingRef.current = { inWhich, index: target, token };
      setLayer(outWhich, {
        ...EMPTY_LAYER,
        src: getLayerSrc(outWhich),
        cls: `asyvssl-layer is-top ${ANIMATION_CLASSES[kind].outCls}`,
        z: 3,
      });
      setLayer(inWhich, {
        src: entry.url,
        cls: `asyvssl-layer is-top ${ANIMATION_CLASSES[kind].inCls}`,
        z: 4,
      });
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = window.setTimeout(
        () => finishTransition(token),
        duration + (kind === 'wave' ? 220 : 200),
      );
    });
  }

  function freezeTransition(): void {
    const pending = pendingRef.current;
    if (!busyRef.current || !pending) return;
    seqRef.current += 1;
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = null;
    setIndex(pending.index);
    settleLayers(pending.inWhich);
  }

  function resetStage(): void {
    setLayerA({ ...EMPTY_LAYER, z: 2 });
    setLayerB({ ...EMPTY_LAYER, z: 1 });
    curRef.current = 'A';
    busyRef.current = false;
    pendingRef.current = null;
    seqRef.current += 1;
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = null;
  }

  function ensureAudio(): void {
    const element = audioElRef.current;
    if (!element || !audioRef.current?.url || element.paused === false) return;
    const played = element.play();
    if (played) {
      void played.catch(() => showHint('The browser needs another press of Play before it allows sound.', 4200));
    }
  }

  function pauseAudio(): void {
    try { audioElRef.current?.pause(); } catch { /* already paused */ }
  }

  function stopAudio(): void {
    const element = audioElRef.current;
    if (!element) return;
    try {
      element.pause();
      element.currentTime = 0;
    } catch { /* no loaded track */ }
    say('Music stopped.', playbackRef.current === 'playing' ? 'playing' : 'idle');
  }

  function setLibraryAudio(item: LibraryItem): void {
    const element = audioElRef.current;
    if (!element || !item.url) return;
    const next: StudioAudio = {
      url: item.url,
      name: item.name + (item.by ? `  ·  ${item.by}` : ''),
      loop: loopMusicRef.current,
    };
    audioRef.current = next;
    setAudioState(next);
    // React has not rendered the new `src` attribute yet; set it here so the
    // first Play after a library pick cannot start the previous track.
    element.src = item.url;
    element.loop = loopMusicRef.current;
    element.volume = volumeRef.current / 100;
    try { element.load(); } catch { /* browser will load on play */ }
    if (playbackRef.current === 'playing') {
      const played = element.play();
      if (played) void played.catch(() => showHint('Press Play again to let the browser start the sound.', 4200));
    }
    say(`Sound ready: "${item.name}" from ASYVMEDIA. It follows Play and Pause.`, 'idle');
  }

  function play(): void {
    const list = photosRef.current;
    if (!list.length) {
      showHint('Select photos first.', 2600);
      return;
    }
    if (playbackRef.current === 'finished') {
      setIndex(0);
      remainingRef.current = 0;
      showPhoto(0, false);
    } else if (indexRef.current < 0) {
      setIndex(0);
    }
    const resuming = playbackRef.current === 'paused' && remainingRef.current > 0;
    const resumeMs = remainingRef.current;
    setPlayback('playing');
    ensureAudio();

    if (list.length === 1) {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
      remainingRef.current = 0;
      stopProgress();
      showPhoto(0, false);
      say('Holding the only photo — background music keeps playing.', 'playing');
      return;
    }
    if (resuming) {
      say(`Resumed on photo ${indexRef.current + 1} of ${list.length}.`, 'playing');
      if (!busyRef.current) scheduleNext(resumeMs);
      return;
    }
    remainingRef.current = 0;
    say(`Playing ${list.length} photos, ${secondsLabel(intervalRef.current)} each, ${animationLabel(animationRef.current)} transition.`, 'playing');
    if (!busyRef.current) scheduleNext(intervalRef.current);
  }

  function pause(silent = false): void {
    const deadline = deadlineRef.current;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    freezeTransition();
    remainingRef.current = deadline ? Math.max(0, deadline - performance.now()) : 0;
    deadlineRef.current = 0;
    stopProgress();
    pauseAudio();
    if (playbackRef.current === 'playing') setPlayback('paused');
    if (!silent && playbackRef.current === 'paused' && photosRef.current.length) {
      say(`Paused on photo ${indexRef.current + 1} of ${photosRef.current.length}.`, 'paused');
    }
  }

  function toggle(): void {
    if (playbackRef.current === 'playing') pause();
    else play();
  }

  function next(manual: boolean): void {
    const list = photosRef.current;
    if (!list.length) return;
    remainingRef.current = 0;
    let target = indexRef.current + 1;
    if (target >= list.length) {
      if (loopRef.current) target = 0;
      else {
        finishShow();
        if (manual) showHint('That is the last photo. Switch On finish to "Loop" to keep going.', 4200);
        return;
      }
    }
    showPhoto(target, true);
  }

  function prev(): void {
    const list = photosRef.current;
    if (!list.length) return;
    remainingRef.current = 0;
    let target = indexRef.current - 1;
    if (target < 0) target = loopRef.current ? list.length - 1 : 0;
    showPhoto(target, true);
  }

  function clearAll(silent = false): void {
    pause(true);
    const list = photosRef.current;
    if (list.some((photo) => isLocalUrl(photo.url))) {
      list.forEach((photo) => {
        if (photo.url.startsWith('blob:')) {
          try { URL.revokeObjectURL(photo.url); } catch { /* already released */ }
        }
      });
    }
    setPhotos([]);
    setIndex(-1);
    setPlayback('idle');
    remainingRef.current = 0;
    resetStage();
    markEdited();
    if (!silent) say('Selection cleared.', 'idle');
  }

  function addLibraryPhotos(items: StudioPhoto[], replace: boolean): void {
    const chosen = (items || []).filter((item) => item && item.url);
    if (!chosen.length) {
      showHint('Tick the photos you want first.', 3200);
      return;
    }
    if (replace) clearAll(true);
    const room = MAX_PHOTOS - photosRef.current.length;
    if (room <= 0) {
      showHint(`The list is already at its limit of ${MAX_PHOTOS} photos.`, 5000);
      return;
    }
    const accepted = chosen.slice(0, room).map((photo) => ({
      url: photo.url,
      name: photo.name || 'Photo',
      by: photo.by || '',
      postId: Number(photo.postId) || 0,
      key: `p${(keyCounterRef.current += 1)}`,
      broken: false,
    }));
    setPhotos([...photosRef.current, ...accepted]);
    markEdited();
    if (indexRef.current < 0 && accepted.length) showPhoto(0, false);
    let message = `${accepted.length} app photo${accepted.length === 1 ? '' : 's'} added — ${photosRef.current.length} in the list`;
    if (chosen.length > accepted.length) {
      message += `, ${chosen.length - accepted.length} could not fit (limit ${MAX_PHOTOS})`;
    }
    say(message, 'idle');
  }

  function removePhoto(position: number): void {
    const list = photosRef.current;
    if (position < 0 || position >= list.length) return;
    const wasCurrent = position === indexRef.current;
    const entry = list[position];
    if (entry.url.startsWith('blob:')) {
      try { URL.revokeObjectURL(entry.url); } catch { /* already released */ }
    }
    const remaining = list.filter((_, i) => i !== position);
    setPhotos(remaining);
    markEdited();
    if (!remaining.length) {
      setIndex(-1);
      resetStage();
      pause(true);
      setPlayback('idle');
      say('Selection cleared — nothing to play.', 'idle');
      return;
    }
    if (wasCurrent) {
      const nextIndex = Math.min(position, remaining.length - 1);
      setIndex(nextIndex);
      showPhoto(nextIndex, false);
    } else if (position < indexRef.current) {
      setIndex(indexRef.current - 1);
    }
    say(`Removed "${entry.name}" — ${remaining.length} photo${remaining.length === 1 ? '' : 's'} left.`, 'idle');
  }

  function movePhoto(from: number, to: number): void {
    const list = photosRef.current;
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return;
    const currentUrl = list[indexRef.current]?.url || null;
    const next = list.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setPhotos(next);
    if (currentUrl) {
      const found = next.findIndex((photo) => photo.url === currentUrl);
      if (found >= 0) setIndex(found);
    }
    markEdited();
  }

  function openLibrary(mode: 'photo' | 'sound'): void {
    setLibMode(mode);
    setPicked({});
    libOpenRef.current = true;
    setLibOpen(true);
    void loadLibrary(false);
  }

  function closeLibrary(): void {
    libOpenRef.current = false;
    setLibOpen(false);
  }

  async function loadLibrary(force: boolean): Promise<void> {
    if (libLoaded && !force) return;
    if (libLoadingRef.current) return;
    libLoadingRef.current = true;
    setLibLoading(true);
    setLibError('');
    try {
      const data = await apiGet<{ posts?: Post[] }>('get_posts');
      const posts = data.posts || [];
      const myId = Number(user?.id || 0) || 0;
      setLibrary(libraryFromPosts(posts, myId));
      void refreshShows();
      setLibLoaded(true);
    } catch {
      setLibError('The ASYVMEDIA library could not be read. Check the connection and reload the list.');
    } finally {
      libLoadingRef.current = false;
      setLibLoading(false);
    }
  }

  const sourceItems = libMode === 'sound' ? library.sounds : library.photos;
  const filteredItems = sourceItems.filter((item) => {
    if (libScope === 'mine' && !item.mine) return false;
    const query = libSearch.trim().toLowerCase();
    return !query || `${item.name} ${item.by}`.toLowerCase().includes(query);
  });
  const pickedItems = Object.keys(picked)
    .map((key) => sourceItems[Number(key)])
    .filter((item): item is LibraryItem => Boolean(item));

  function togglePicked(index: number): void {
    if (libMode === 'sound') {
      setPicked({ [index]: true });
      return;
    }
    setPicked((current) => {
      const next = { ...current };
      if (next[index]) delete next[index];
      else next[index] = true;
      return next;
    });
  }

  function applyLibrary(replace: boolean): void {
    if (!pickedItems.length) {
      showHint('Tick something in the library first.', 3200);
      return;
    }
    if (libMode === 'sound') {
      closeLibrary();
      setLibraryAudio(pickedItems[0]);
      return;
    }
    addLibraryPhotos(pickedItems, replace);
    setPicked({});
    closeLibrary();
  }

  function updateFullscreenState(on: boolean): void {
    isFsRef.current = on;
    setIsFs(on);
    if (on) revealBar();
    else setBarHidden(false);
  }

  function updateTheater(on: boolean): void {
    theaterRef.current = on;
    setTheater(on);
    document.body.style.overflow = on ? 'hidden' : '';
    updateFullscreenState(on || document.fullscreenElement === stageRef.current);
    if (on) showHint('Full-screen is not available here, so the studio is enlarged instead.', 5000);
  }

  function revealBar(): void {
    setBarHidden(false);
    scheduleBarHide();
  }

  function scheduleBarHide(): void {
    if (barTimerRef.current !== null) window.clearTimeout(barTimerRef.current);
    if (!isFsRef.current || playbackRef.current !== 'playing') return;
    barTimerRef.current = window.setTimeout(() => {
      const overlay = overlayRef.current;
      const active = document.activeElement;
      const reachable = stageHoverRef.current || Boolean(overlay && active && overlay.contains(active));
      if (isFsRef.current && playbackRef.current === 'playing' && !reachable) setBarHidden(true);
    }, 2200);
  }

  function toggleFullscreen(): void {
    const stage = stageRef.current;
    if (!stage) return;
    if (document.fullscreenElement === stage || theaterRef.current) {
      exitFullscreen();
      return;
    }
    const request = stage.requestFullscreen;
    if (request) {
      try {
        const result = request.call(stage);
        if (result && typeof result.then === 'function') {
          void result.then(() => updateFullscreenState(true), () => updateTheater(true));
        } else {
          window.setTimeout(() => {
            if (document.fullscreenElement !== stage) updateTheater(true);
            else updateFullscreenState(true);
          }, 180);
        }
      } catch {
        updateTheater(true);
      }
    } else {
      updateTheater(true);
    }
    revealBar();
  }

  function exitFullscreen(): void {
    if (theaterRef.current) {
      updateTheater(false);
      return;
    }
    if (document.fullscreenElement) {
      const exit = document.exitFullscreen;
      if (exit) void exit.call(document).catch(() => updateTheater(false));
    }
    updateFullscreenState(false);
  }

  function nextSavedShow(afterId: number | null): SavedShow | undefined {
    const queue = getSavedShows();
    if (!queue.length) return undefined;
    const found = queue.findIndex((show) => show.id === afterId);
    return found === -1 ? queue[0] : queue[(found + 1) % queue.length];
  }

  function rollToNextShow(): void {
    if (rollingRef.current) return;
    const nextShow = nextSavedShow(currentShowIdRef.current);
    if (!nextShow || nextShow.id === currentShowIdRef.current) return;
    rollingRef.current = true;
    say(`Autoplay next - loading "${nextShow.title}"...`, 'playing');
    window.setTimeout(() => {
      try {
        applyShowToStudio(nextShow, true, true);
      } finally {
        rollingRef.current = false;
      }
    }, 900);
  }

  const rollingRef = useRef(false);

  function applyShowToStudio(show: SavedShow, playIt: boolean, autoplayRoll = false): void {
    if (!show) return;
    setSuppressed(false);
    setForceOpen(true);
    loadingShowRef.current = true;
    window.setTimeout(() => { loadingShowRef.current = false; }, 350);

    const items = show.photos.slice(0, MAX_PHOTOS).map((photo) => ({
      url: photo.url,
      name: photo.name || 'Photo',
      by: photo.by || show.creator,
      postId: Number(photo.postId) || 0,
      key: `s${show.id}-${(keyCounterRef.current += 1)}`,
    }));
    setPhotos(items);
    setIndex(-1);
    closeLibrary();

    const setup = show.setup;
    const seconds = Math.max(1, Math.round(setup.intervalMs / 1000));
    if (INTERVAL_CHOICES[String(seconds)] !== undefined) {
      setIntervalChoice(String(seconds));
      setCustomSec(String(seconds));
    } else {
      setIntervalChoice('custom');
      setCustomSec(String(seconds));
    }
    setIntervalMs(setup.intervalMs, false);
    applyAnimation(setup.animation, false);
    volumeRef.current = setup.volume;
    setVolumeState(setup.volume);
    const musicLoop = setup.audio ? setup.audio.loop : setup.loop;
    loopMusicRef.current = musicLoop;
    setLoopMusicState(musicLoop);
    audioRef.current = setup.audio;
    setAudioState(setup.audio);
    applyFinishMode(autoplayRoll ? 'stop' : (setup.loop ? 'loop' : 'stop'));
    setShowId(show.id);
    say(`"${show.title}" is open in the Studio again (${show.photos.length} photos, ${Math.round(setup.intervalMs) / 1000}s each).`, 'idle');

    if (playIt) {
      window.setTimeout(() => {
        play();
        if (autoplayRoll) {
          applyFinishMode(setup.loop ? 'loop' : 'stop');
          if (show.photos.length < 2 && autoOnRef.current) {
            scheduleRollAfter(Math.max(1200, setup.intervalMs));
          }
        }
      }, 80);
    }
  }

  function closeStudio(): void {
    closeLibrary();
    if (document.fullscreenElement === stageRef.current || theaterRef.current) exitFullscreen();
    pause(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    if (rollTimerRef.current !== null) window.clearTimeout(rollTimerRef.current);
    if (barTimerRef.current !== null) window.clearTimeout(barTimerRef.current);
    timerRef.current = null;
    settleTimerRef.current = null;
    rollTimerRef.current = null;
    barTimerRef.current = null;
    stopProgress();
    stopAudio();
    setPhotos([]);
    setIndex(-1);
    setPlayback('idle');
    remainingRef.current = 0;
    audioRef.current = null;
    setAudioState(null);
    resetStage();
    setShowId(null);
    // A parent that ignores onClose must not reopen the studio on the next
    // render; a later real open (prop or legacy global) clears this flag.
    setSuppressed(true);
    setForceOpen(false);
    onCloseRef.current();
  }

  async function publish(): Promise<void> {
    if (savingRef.current) return;
    if (!canSave) {
      say('Saving shows to the feed is for ASYVMEDIA members only.', 'error');
      return;
    }
    // Broken thumbnails are not part of the show, exactly like the legacy
    // currentSequence() read from the studio's DOM.
    const list = photosRef.current.filter((photo) => !photo.broken);
    if (!list.length) {
      say('Add photos to the slideshow first, then save it to the feed.', 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    const token = saveTokenRef.current || randomToken();
    saveTokenRef.current = token;
    const title = saveTitle.trim() || titlePlaceholder || 'My Slideshow Exhibition';
    const setup: ShowSetup = {
      v: 2,
      intervalMs: intervalRef.current,
      animation: animationRef.current,
      loop: loopRef.current,
      volume: volumeRef.current,
      photos: list.map((photo) => ({
        url: photo.url,
        name: photo.name,
        by: photo.by,
        postId: Number(photo.postId) || 0,
      })),
      audio: audioRef.current,
    };
    try {
      const result = await publishShow({ setup, title, token, onStatus: say });
      saveTokenRef.current = null;
      writeLocal(LS_TITLE, title);
      setTitlePlaceholder(title);
      addLocalSavedShow({
        id: result.postId,
        title,
        creator: user?.name || '',
        photos: setup.photos,
        setup,
      });
      if (result.video) {
        say(
          `Exported "${title}" as a real ${result.ext.toUpperCase()} video (${result.seconds}s, ${(result.bytes / 1048576).toFixed(1)} MB, post #${result.postId}): ${list.length} images in order${result.audio ? ' with the song' : (setup.audio ? ' (the browser kept the track silent)' : ' without sound')}. It lives in the long-video section now - press Edit show on its card to work on it again.`,
          'playing',
        );
        toast(`Exported "${title}" as a video (post #${result.postId}).`, 'success');
      } else {
        say(
          `Saved to the feed as "${title}" (post #${result.postId})${setup.audio ? ' with its song' : ''}. It now lives in Photography like any production.`,
          'playing',
        );
        toast(`Saved "${title}" to the feed (post #${result.postId}).`, 'success');
      }
      window.loadFeed?.(true);
    } catch (error) {
      say(errorMessage(error), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function changeInterval(value: string, customValue = customSec): void {
    let ms: number;
    if (value === 'custom') {
      const parsed = Number(customValue);
      if (!parsed || parsed < 1) {
        showHint('Type a custom interval of at least 1 second.', 3200);
        return;
      }
      ms = Math.min(600, Math.max(1, parsed)) * 1000;
    } else {
      ms = INTERVAL_CHOICES[value] || 5000;
    }
    setIntervalChoice(value);
    setIntervalMs(ms);
  }

  function changeVolume(value: number): void {
    volumeRef.current = value;
    setVolumeState(value);
    const element = audioElRef.current;
    if (element) element.volume = value / 100;
  }

  function toggleAuto(): void {
    const next = !autoOn;
    setAutoOnState(next);
    writeLocal(LS_AUTO, next ? '1' : '0');
    say(
      next
        ? 'Autoplay next is on - the show rolls into the next saved slideshow.'
        : 'Autoplay next is off - the show stops where it ends.',
      next ? 'playing' : 'idle',
    );
  }

  // Legacy entry points remain callable from links and inline handlers.
  const handleRef = useRef<StudioHandle>({
    open: () => undefined,
    close: () => undefined,
    openWith: () => undefined,
    applyShow: () => undefined,
    publish: () => undefined,
  });
  handleRef.current = {
    open: () => {
      setSuppressed(false);
      setForceOpen(true);
      if (!photosRef.current.length) say('Choose photos from your ASYVMEDIA library to build the sequence.', 'idle');
    },
    close: () => closeStudio(),
    openWith: (items) => {
      setSuppressed(false);
      setForceOpen(true);
      addLibraryPhotos(items || [], true);
    },
    applyShow: (show, playIt, autoplayRoll) => applyShowToStudio(show, playIt, autoplayRoll),
    publish: () => { void publish(); },
  };

  useEffect(() => {
    setAutoOnState(readLocal(LS_AUTO, '1') !== '0');
    setTitlePlaceholder(readLocal(LS_TITLE, 'My Slideshow Exhibition'));
    setVideoTitle(canRenderVideoTitle());
    installGlobals();
    const unregister = registerStudio({
      open: () => handleRef.current.open(),
      close: () => handleRef.current.close(),
      openWith: (items) => handleRef.current.openWith(items),
      applyShow: (show, playIt, autoplayRoll) => handleRef.current.applyShow(show, playIt, autoplayRoll),
      publish: () => handleRef.current.publish(),
    });
    void refreshShows();
    return unregister;
  }, []);

  // The controlled prop is authoritative, but a close that the parent ignores
  // must stay closed until the prop is really reopened (or a global opens it).
  useEffect(() => {
    if (!open || !wasOpenRef.current) {
      setSuppressed(false);
      if (!open) setForceOpen(false);
    }
    wasOpenRef.current = open;
  }, [open]);

  // initialPhotos lets a feed hand a production straight to the studio.
  const appliedInitialRef = useRef(false);
  useEffect(() => {
    if (!initialPhotos?.length || appliedInitialRef.current) return;
    appliedInitialRef.current = true;
    setSuppressed(false);
    addLibraryPhotos(initialPhotos, true);
  }, [initialPhotos]);

  useEffect(() => {
    const element = audioElRef.current;
    if (!element) return;
    element.volume = volume / 100;
    element.loop = audio ? audio.loop : loopMusic;
  }, [volume, audio, loopMusic]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target && (
        target.tagName === 'INPUT' || target.tagName === 'SELECT'
        || target.tagName === 'TEXTAREA' || target.isContentEditable
      ));
      if (typing && event.key !== 'Escape') return;
      if (event.key === 'Escape') {
        if (libOpenRef.current) {
          event.preventDefault();
          closeLibrary();
        } else if (document.fullscreenElement === stageRef.current || theaterRef.current) {
          event.preventDefault();
          exitFullscreen();
        } else {
          event.preventDefault();
          closeStudio();
        }
        return;
      }
      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault();
        toggle();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        next(true);
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        prev();
        return;
      }
      if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        toggleFullscreen();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen]);

  useEffect(() => {
    const handler = () => {
      if (document.hidden && playbackRef.current === 'playing') pause();
    };
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }, []);

  useEffect(() => {
    const handler = () => {
      if (document.fullscreenElement === stageRef.current) updateFullscreenState(true);
      else if (theaterRef.current) updateTheater(false);
      else updateFullscreenState(false);
    };
    document.addEventListener('fullscreenchange', handler);
    document.addEventListener('webkitfullscreenchange', handler);
    return () => {
      document.removeEventListener('fullscreenchange', handler);
      document.removeEventListener('webkitfullscreenchange', handler);
    };
  }, []);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    if (barTimerRef.current !== null) window.clearTimeout(barTimerRef.current);
    if (rollTimerRef.current !== null) window.clearTimeout(rollTimerRef.current);
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    document.body.style.overflow = '';
  }, []);

  const stageClasses = [
    'asyvssl-stage',
    theater ? 'is-theater' : '',
    isFs ? 'is-fs' : '',
    barHidden ? 'bar-hidden' : '',
    dragNo ? 'is-drag-no' : '',
  ].filter(Boolean).join(' ');

  const stageStyle = { '--asyvssl-dur': `${transitionMs(intervalMs)}ms` } as CSSProperties;

  function onThumbDragStart(event: DragEvent<HTMLDivElement>, position: number): void {
    dragFromRef.current = position;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      try { event.dataTransfer.setData('text/plain', String(position)); } catch { /* private mode */ }
    }
    event.currentTarget.style.opacity = '.5';
  }

  function onThumbDrop(event: DragEvent<HTMLDivElement>, position: number): void {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.classList.remove('is-dragover');
    const transfer = event.dataTransfer;
    if (transfer && transfer.files && transfer.files.length) {
      showHint('Files from this device cannot be added. Choose photos from the ASYVMEDIA library.', 4600);
      return;
    }
    if (dragFromRef.current !== null) movePhoto(dragFromRef.current, position);
  }

  const saveDisabled = saving || photos.length === 0;
  const autoDisabled = photos.length === 0;

  return (
    <div
      className="modal-backdrop"
      id="asyvsslModal"
      style={{ display: isOpen ? 'flex' : 'none', zIndex: 1250 }}
      role="dialog"
      aria-modal="true"
      aria-label="Photo slideshow studio"
      onClick={(event) => {
        if (event.target === event.currentTarget) closeStudio();
      }}
    >
      <div className="modal-dialog asyvssl-dialog">
        <div className="modal-header-bar">
          <span className="asyvssl-title"><StackIcon width="1em" height="1em" /> Slideshow Studio</span>
          <button type="button" className="asyvssl-close" onClick={closeStudio} title="Close the studio (Esc)">&#10005;</button>
        </div>

        <div className="asyvssl-body">
          <div className="asyvssl-stage-col">
            <div
              className={stageClasses}
              id="asyvsslStage"
              ref={stageRef}
              style={stageStyle}
              onMouseMove={revealBar}
              onMouseEnter={() => { stageHoverRef.current = true; revealBar(); }}
              onMouseLeave={() => { stageHoverRef.current = false; scheduleBarHide(); }}
              onFocusCapture={revealBar}
              onDragOver={(event) => {
                if (event.dataTransfer?.types && Array.from(event.dataTransfer.types).includes('Files')) {
                  event.preventDefault();
                  setDragNo(true);
                }
              }}
              onDragLeave={() => setDragNo(false)}
              onDrop={(event) => {
                if (event.dataTransfer?.files?.length) {
                  event.preventDefault();
                  setDragNo(false);
                  showHint('Photos come from the ASYVMEDIA library, not from this device. Use Choose Photos.', 4600);
                }
              }}
            >
              <div
                className={layerA.cls}
                id="asyvsslLayerA"
                ref={layerARef}
                style={{ zIndex: layerA.z }}
                onAnimationEnd={() => { if (pendingRef.current?.inWhich === 'A') finishTransition(pendingRef.current.token); }}
              >
                <img src={layerA.src || undefined} alt="" draggable={false} />
              </div>
              <div
                className={layerB.cls}
                id="asyvsslLayerB"
                ref={layerBRef}
                style={{ zIndex: layerB.z }}
                onAnimationEnd={() => { if (pendingRef.current?.inWhich === 'B') finishTransition(pendingRef.current.token); }}
              >
                <img src={layerB.src || undefined} alt="" draggable={false} />
              </div>

              <div className="asyvssl-empty" id="asyvsslEmpty" style={{ display: photos.length ? 'none' : 'flex' }}>
                <PhotoIcon width="34" height="34" />
                <div style={{ fontWeight: 800, color: 'var(--text-muted)' }}>No photos yet</div>
                <div style={{ maxWidth: 340 }}>
                  Use <strong>Choose Photos</strong> to pick pictures that were uploaded on ASYVMEDIA. Files kept on this computer are never used here.
                </div>
              </div>

              <div className="asyvssl-badge" id="asyvsslCounter">
                {photos.length ? `Photo ${index + 1} of ${photos.length}` : 'No photos yet'}
              </div>
              <div className={`asyvssl-hint${hintVisible ? ' show' : ''}`} id="asyvsslHint">{hintText}</div>

              <div className="asyvssl-overlay" id="asyvsslOverlay" ref={overlayRef}>
                <button type="button" className="asyvssl-ctrl" id="asyvsslPrevBtn" title="Previous photo (Left arrow)" disabled={!photos.length} onClick={() => prev()}>
                  <PrevIcon />
                </button>
                <button
                  type="button"
                  className="asyvssl-ctrl is-main"
                  id="asyvsslPlayBtn"
                  title={playback === 'playing' ? 'Pause the slideshow (Space)' : 'Play the slideshow (Space)'}
                  disabled={!photos.length}
                  onClick={toggle}
                >
                  {playback === 'playing' ? <PauseIcon /> : <PlayIcon />}
                  <span>{playback === 'playing' ? 'Pause' : 'Play'}</span>
                </button>
                <button type="button" className="asyvssl-ctrl" id="asyvsslNextBtn" title="Next photo (Right arrow)" disabled={!photos.length} onClick={() => next(true)}>
                  <NextIcon />
                </button>
                <button
                  type="button"
                  className="asyvssl-ctrl"
                  id="asyvsslFsBtn"
                  title={isFs ? 'Exit full screen (Esc)' : 'Play in full screen (F)'}
                  disabled={!photos.length}
                  onClick={toggleFullscreen}
                >
                  {isFs ? <ExitFullscreenIcon /> : <FullscreenIcon />}
                  <span>{isFs ? 'Exit Fullscreen' : 'Fullscreen'}</span>
                </button>
                <button
                  type="button"
                  className={`asyvsslx-auto${autoOn ? ' is-on' : ''}`}
                  id="asyvsslxAutoBtn"
                  title="When this show ends, roll straight into the next saved slideshow"
                  aria-pressed={autoOn ? 'true' : 'false'}
                  disabled={autoDisabled}
                  onClick={toggleAuto}
                >
                  <PlayIcon />
                  <span className="asyvsslx-auto-txt">Autoplay next</span>
                  <span className="sw" aria-hidden="true"><i /></span>
                </button>
              </div>
            </div>

            <div className="asyvssl-track"><div className="asyvssl-fill" id="asyvsslFill" ref={fillRef} /></div>
            <div className="asyvssl-filename" id="asyvsslFileName">
              {index >= 0 && photos[index] ? photos[index].name : 'No photo selected'}
            </div>
          </div>

          <div className="asyvssl-panel">
            <div className="asyvssl-group">
              <h4><PhotoIcon width="1em" height="1em" /> Photos</h4>
              <div className="asyvssl-row">
                <button type="button" className="asyvssl-btn primary" id="asyvsslSelectBtn" title="Pick photos that were uploaded on ASYVMEDIA" onClick={() => openLibrary('photo')}>
                  <PhotoIcon /> Choose Photos
                </button>
                <button type="button" className="asyvssl-btn" id="asyvsslAddBtn" title="Add more app photos to this list" onClick={() => openLibrary('photo')}>
                  <PlusIcon /> Add Photos
                </button>
                <button type="button" className="asyvssl-btn danger" id="asyvsslClearBtn" disabled={!photos.length} onClick={() => clearAll(false)}>
                  <TrashIcon /> Clear
                </button>
                <span className="asyvssl-label" id="asyvsslCount">{photos.length} photo{photos.length === 1 ? '' : 's'}</span>
              </div>
              <div className="asyvssl-thumbs" id="asyvsslThumbs">
                {photos.map((photo, position) => (
                  <div
                    key={photo.key || `${position}-${photo.url}`}
                    className={`asyvssl-thumb${position === index ? ' is-active' : ''}${photo.broken ? ' is-broken' : ''}`}
                    data-i={position}
                    draggable
                    title={`${photo.name}${photo.by ? ` — ${photo.by}` : ''}`}
                    onClick={() => { remainingRef.current = 0; showPhoto(position, true); }}
                    onDragStart={(event) => onThumbDragStart(event, position)}
                    onDragEnd={(event) => {
                      event.currentTarget.style.opacity = '';
                      dragFromRef.current = null;
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.currentTarget.classList.add('is-dragover');
                    }}
                    onDragLeave={(event) => event.currentTarget.classList.remove('is-dragover')}
                    onDrop={(event) => onThumbDrop(event, position)}
                  >
                    <img src={photo.url} alt="" loading="lazy" draggable={false} onError={() => markBroken(position)} />
                    <span className="t-num">{position + 1}</span>
                    <button type="button" className="t-x" title="Remove this photo" onClick={(event) => { event.stopPropagation(); removePhoto(position); }}>&#10005;</button>
                    <div className="t-move">
                      <button type="button" title="Move earlier" disabled={position === 0} onClick={(event) => { event.stopPropagation(); movePhoto(position, position - 1); }}>&#8249;</button>
                      <button type="button" title="Move later" disabled={position === photos.length - 1} onClick={(event) => { event.stopPropagation(); movePhoto(position, position + 1); }}>&#8250;</button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="asyvssl-note">
                Only media uploaded on ASYVMEDIA can be chosen - this studio never opens your device&apos;s files. Drag a thumbnail to reorder, or use its small arrows. Click one to jump to it. The order here is the order shown.
              </div>
            </div>

            <div className="asyvssl-group">
              <h4><ClockIcon width="1em" height="1em" /> Playback</h4>
              <div className="asyvssl-row">
                <label className="asyvssl-label" htmlFor="asyvsslInterval">Each photo shows for</label>
                <select
                  id="asyvsslInterval"
                  className="asyvssl-select"
                  value={intervalChoice}
                  onChange={(event) => changeInterval(event.target.value)}
                >
                  <option value="2">2 seconds</option>
                  <option value="3">3 seconds</option>
                  <option value="5">5 seconds</option>
                  <option value="10">10 seconds</option>
                  <option value="15">15 seconds</option>
                  <option value="30">30 seconds</option>
                  <option value="custom">Custom&hellip;</option>
                </select>
                <input
                  type="number"
                  id="asyvsslCustomSec"
                  className="asyvssl-num"
                  min={1}
                  max={600}
                  step={1}
                  value={customSec}
                  title="Custom interval in seconds"
                  onChange={(event) => setCustomSec(event.target.value)}
                  onBlur={() => changeInterval('custom', customSec)}
                  onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      changeInterval('custom', customSec);
                    }
                  }}
                />
                <span className="asyvssl-label" id="asyvsslIntervalEcho" title="Time each photo is on screen">{secondsLabel(intervalMs)}</span>
              </div>
              <div className="asyvssl-row" style={{ marginTop: 10 }}>
                <label className="asyvssl-label" htmlFor="asyvsslFinishMode">On finish</label>
                <select
                  id="asyvsslFinishMode"
                  className="asyvssl-select"
                  value={loopSlides ? 'loop' : 'stop'}
                  onChange={(event) => applyFinishMode(event.target.value as 'loop' | 'stop', true)}
                >
                  <option value="loop">Loop back to the first photo</option>
                  <option value="stop">Stop on the last photo</option>
                </select>
              </div>
            </div>

            <div className="asyvssl-group">
              <h4><SparkIcon width="1em" height="1em" /> Transition</h4>
              <div className="asyvssl-anims">
                {ANIM_BUTTONS.map(({ name, label, Icon }) => (
                  <button
                    type="button"
                    key={name}
                    className={`asyvssl-btn asyvssl-anim${animation === name ? ' active' : ''}`}
                    data-anim={name}
                    aria-pressed={animation === name ? 'true' : 'false'}
                    onClick={() => applyAnimation(name)}
                  >
                    <Icon /> {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="asyvssl-group">
              <h4><SoundIcon width="1em" height="1em" /> Background Music</h4>
              <div className="asyvssl-row">
                <button type="button" className="asyvssl-btn" id="asyvsslMusicBtn" title="Choose a sound uploaded on ASYVMEDIA" onClick={() => openLibrary('sound')}>
                  <SoundIcon /> Choose Sound
                </button>
                <button type="button" className="asyvssl-btn" id="asyvsslStopMusicBtn" title="Stop the music" onClick={stopAudio}>
                  <StopIcon /> Stop
                </button>
              </div>
              <div className="asyvssl-audio-name" id="asyvsslAudioName" style={{ marginTop: 8 }}>
                {audio?.name || 'No sound chosen yet'}
              </div>
              <div className="asyvssl-row" style={{ marginTop: 10 }}>
                <label className="asyvssl-label" htmlFor="asyvsslVolume">Volume</label>
                <input
                  type="range"
                  id="asyvsslVolume"
                  className="asyvssl-vol"
                  min={0}
                  max={100}
                  value={volume}
                  onChange={(event) => changeVolume(Number(event.target.value))}
                />
                <span className="asyvssl-label" id="asyvsslVolEcho">{volume}%</span>
              </div>
              <div className="asyvssl-row" style={{ marginTop: 8 }}>
                <label className="asyvssl-check">
                  <input
                    type="checkbox"
                    id="asyvsslLoopMusic"
                    checked={loopMusic}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      loopMusicRef.current = checked;
                      setLoopMusicState(checked);
                      const element = audioElRef.current;
                      if (element) element.loop = checked;
                      if (audioRef.current) {
                        const next = { ...audioRef.current, loop: checked };
                        audioRef.current = next;
                        setAudioState(next);
                      }
                    }}
                  /> Loop the track
                </label>
              </div>
              <div className="asyvssl-note">
                The sound comes from a production uploaded in the app. It follows the slideshow: Pause stops it where it is, Play picks it up again. It never restarts on a photo change.
              </div>
            </div>

            {canSave && (
              <div className="asyvssl-group" id="asyvsslxSaveGroup">
                <h4><StackIcon width="1em" height="1em" /> Save to Feed</h4>
                <div className="asyvsslx-save-row">
                  <input
                    type="text"
                    id="asyvsslxTitle"
                    className="asyvsslx-title"
                    maxLength={100}
                    placeholder={titlePlaceholder}
                    title="The title the slideshow is published with"
                    value={saveTitle}
                    onChange={(event) => setSaveTitle(event.target.value)}
                    onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        void publish();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="asyvsslx-btn primary"
                    id="asyvsslxSave"
                    title={videoTitle}
                    disabled={saveDisabled}
                    onClick={() => { void publish(); }}
                  >
                    <SendIcon /> {saving ? ' Saving...' : ' Save to Feed'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className={`asyvssl-status${statusKind ? ` ${statusKind}` : ''}`} id="asyvsslStatus">
          <span className="dot" />
          <span>{statusText}</span>
        </div>

        <div
          className="asyvssl-lib"
          id="asyvsslLib"
          data-my-id={user?.id || 0}
          data-mode={libMode}
          style={{ display: libOpen ? 'flex' : 'none' }}
        >
          <div className="asyvssl-lib-head">
            <span className="asyvssl-lib-title" id="asyvsslLibTitle">
              {libMode === 'sound' ? <SoundIcon /> : <PhotoIcon />}
              {libMode === 'sound' ? ' Sound uploaded on ASYVMEDIA' : ' Photos uploaded on ASYVMEDIA'}
            </span>
            <button type="button" className="asyvssl-close" id="asyvsslLibClose" title="Back to the studio (Esc)" onClick={closeLibrary}>&#10005;</button>
          </div>
          <div className="asyvssl-lib-bar">
            <input
              type="text"
              id="asyvsslLibSearch"
              className="asyvssl-num"
              style={{ width: 210 }}
              placeholder="Search a title or a creator"
              value={libSearch}
              onChange={(event) => setLibSearch(event.target.value)}
            />
            <select
              id="asyvsslLibScope"
              className="asyvssl-select"
              value={libScope}
              onChange={(event) => setLibScope(event.target.value)}
            >
              <option value="all">Everything uploaded in the app</option>
              <option value="mine">Uploaded by me</option>
            </select>
            <button
              type="button"
              className="asyvssl-btn"
              id="asyvsslLibReload"
              title="Read the library again"
              onClick={() => {
                setPicked({});
                setLibLoaded(false);
                void loadLibrary(true);
              }}
            >
              <ReloadIcon /> Reload
            </button>
            <span className="asyvssl-label" id="asyvsslLibCount">
              {libLoading
                ? 'Loading...'
                : libError
                  ? ''
                  : `${filteredItems.length} ${libMode === 'sound' ? 'sound' : 'photo'}${filteredItems.length === 1 ? '' : 's'} in the app`}
            </span>
          </div>
          <div className="asyvssl-lib-grid" id="asyvsslLibGrid">
            {libLoading && <div className="asyvssl-lib-msg">Reading the ASYVMEDIA library...</div>}
            {!libLoading && libError && <div className="asyvssl-lib-msg">{libError}</div>}
            {!libLoading && !libError && !filteredItems.length && (
              <div className="asyvssl-lib-msg">
                {libMode === 'sound'
                  ? 'No production with sound has been uploaded on the app yet.'
                  : 'No photo has been uploaded on the app yet. Use Create in the top bar to add one.'}
              </div>
            )}
            {!libLoading && !libError && filteredItems.map((item) => {
              const sourceIndex = sourceItems.indexOf(item);
              const isPicked = Boolean(picked[sourceIndex]);
              return (
                <button
                  type="button"
                  key={`${item.postId || 'x'}-${sourceIndex}`}
                  className={`asyvssl-lib-item${isPicked ? ' is-picked' : ''}`}
                  title={`${item.name} — ${item.by}`}
                  onClick={() => togglePicked(sourceIndex)}
                >
                  {libMode === 'sound' ? (
                    <div className="asyvssl-lib-sound">
                      <SoundIcon />
                      <span className="sl-kind">
                        {item.type === 'live_replay' ? 'Live replay' : item.type === 'short_video' ? 'Short' : 'Production'}
                      </span>
                    </div>
                  ) : (
                    <img src={item.url} alt="" loading="lazy" onError={(event) => event.currentTarget.parentElement?.classList.add('is-broken')} />
                  )}
                  <span className="asyvssl-lib-cap">{item.name}</span>
                  <span className="asyvssl-lib-who">{item.by}</span>
                  <span className="asyvssl-lib-check">&#10003;</span>
                </button>
              );
            })}
          </div>
          <div className="asyvssl-lib-foot">
            <span className="asyvssl-label" id="asyvsslLibSel">
              {libMode === 'sound'
                ? (pickedItems.length === 1 ? `Selected: ${pickedItems[0].name}` : 'Pick one production to play its sound')
                : `${pickedItems.length} photo${pickedItems.length === 1 ? '' : 's'} selected`}
            </span>
            <div className="asyvssl-row">
              <button type="button" className="asyvssl-btn" id="asyvsslLibAdd" disabled={libMode === 'sound' ? pickedItems.length !== 1 : pickedItems.length === 0} onClick={() => applyLibrary(false)}>
                {libMode === 'sound' ? 'Use this sound' : 'Add to the slideshow'}
              </button>
              <button
                type="button"
                className="asyvssl-btn primary"
                id="asyvsslLibReplace"
                style={{ display: libMode === 'sound' ? 'none' : '' }}
                disabled={pickedItems.length === 0}
                onClick={() => applyLibrary(true)}
              >
                Replace with selected
              </button>
            </div>
          </div>
        </div>

        <audio
          id="asyvsslAudio"
          ref={audioElRef}
          preload="metadata"
          src={audio?.url || undefined}
          loop={audio ? audio.loop : loopMusic}
          onError={() => {
            if (!audioElRef.current?.getAttribute('src')) return;
            showHint('This browser cannot play that audio file — the slideshow keeps running.', 5200);
            say('Background music could not be played; the slideshow is unaffected.', 'error');
          }}
          onEnded={() => {
            if (!audioElRef.current?.loop) showHint('The track finished — the slideshow keeps running.', 4000);
          }}
        />
      </div>
    </div>
  );
}

/** Mirrors the add-on's Save-button hint without importing a DOM capability check twice. */
function canRenderVideoTitle(): string {
  try {
    const canvas = document.createElement('canvas');
    if (typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function') {
      return 'Export this show as a real MP4 video (images, transitions, timing and music) and publish it as a long production - the project stays editable';
    }
  } catch {
    // Fall through to the classic hint.
  }
  return 'Save this slideshow to the feed (this browser cannot record a video, so the editable show is published)';
}

export default SlideshowStudio;
