'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, apiForm, apiGet, errorMessage } from '@/client/api';
import { useApp } from '@/client/AppContext';
import { ThemeSelector } from '@/client/components/ThemeSelector';
import { ChatPanel } from './ChatPanel';
import { BroadcasterModal, EndStreamModal, SuperChatModal } from './LiveModals';
import {
  acquireBroadcasterMedia,
  createLiveBroadcastRecorder,
  describeCaptureError,
  formatCount,
  formatElapsed,
  getViewerSessionToken,
  mediaUrl,
  readStoredDevices,
  type LiveRecorderHandle,
  storeDevices,
  uploadPosterFrame,
} from './helpers';
import {
  EyeIcon,
  FullscreenIcon,
  HeartIcon,
  PauseIcon,
  PlayIcon,
  PowerIcon,
  RadioIcon,
  RecordIcon,
  RefreshIcon,
  VolumeOffIcon,
  VolumeOnIcon,
  WarnIcon,
} from './icons';
import type {
  ActionResult,
  ChatResult,
  CreateStreamResult,
  DetailsResult,
  DeviceOption,
  JoinResult,
  LiveChatMessage,
  LiveStreamDetails,
  StreamListResult,
} from './types';

function clearTimer(ref: { current: number | null }): void {
  if (ref.current === null) return;
  window.clearInterval(ref.current);
  window.clearTimeout(ref.current);
  ref.current = null;
}

function connectionIcon(text: string) {
  const value = text.toLowerCase();
  if (value.startsWith('connecting') || value.startsWith('requesting')) return RefreshIcon;
  if (value.startsWith('stream ended') || value.startsWith('disconnected')) return PowerIcon;
  if (
    value.startsWith('waiting') ||
    value.startsWith('unable') ||
    value.startsWith('broadcast failed') ||
    value.startsWith('connection failed') ||
    value.startsWith('capture failed') ||
    value.startsWith('weak')
  ) return WarnIcon;
  return RadioIcon;
}

function pinnedKey(message: LiveChatMessage): string {
  return `${message.author_name ?? ''}|${message.message_text ?? ''}`;
}

/** Both /live and /live/[id] render this exact component. */
export function LivePage({ streamId }: { streamId?: string | number | null }) {
  const router = useRouter();
  const { user, toast } = useApp();

  const requestedId = streamId === undefined || streamId === null || streamId === '' ? 0 : Number(streamId);

  const [stream, setStream] = useState<LiveStreamDetails | null>(null);
  const [streams, setStreams] = useState<LiveStreamDetails[]>([]);
  const [viewerCount, setViewerCount] = useState(0);
  const [connection, setConnection] = useState({ text: 'LIVE STREAMING', color: '#38bdf8' });
  const [elapsed, setElapsed] = useState(0);
  const [ended, setEnded] = useState(false);
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [localPins, setLocalPins] = useState<LiveChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [muted, setMuted] = useState(true);
  const [audioStatus, setAudioStatus] = useState('Audio Active');
  const [playing, setPlaying] = useState(true);
  const [volume, setVolume] = useState(1);
  const [fallbackSrc, setFallbackSrc] = useState('');
  const [broadcastActive, setBroadcastActive] = useState(false);

  const [broadcasterOpen, setBroadcasterOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [superOpen, setSuperOpen] = useState(false);
  const [pendingEndId, setPendingEndId] = useState<number | null>(null);
  const [ending, setEnding] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [sendingSuper, setSendingSuper] = useState(false);
  const [deviceError, setDeviceError] = useState('');
  const [cameraOptions, setCameraOptions] = useState<DeviceOption[]>([]);
  const [micOptions, setMicOptions] = useState<DeviceOption[]>([]);
  const [form, setForm] = useState({ title: 'WATCH LIVE', category: 'Live Streams', cam: '', mic: '' });
  const [superTier, setSuperTier] = useState('gold');
  const [superMessage, setSuperMessage] = useState('');
  const [broadcastNonce, setBroadcastNonce] = useState(0);
  const [subscribed, setSubscribed] = useState(false);
  const [subscriberCount, setSubscriberCount] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingLocalStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<LiveRecorderHandle | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);
  const countTimerRef = useRef<number | null>(null);
  const chatTimerRef = useRef<number | null>(null);
  const heartbeatTimerRef = useRef<number | null>(null);
  const posterTimerRef = useRef<number | null>(null);
  const firstPosterTimerRef = useRef<number | null>(null);
  const playbackTimerRef = useRef<number | null>(null);
  const mediaSourceRef = useRef<MediaSource | null>(null);
  const sourceBufferRef = useRef<SourceBuffer | null>(null);
  const appendQueueRef = useRef<Promise<void>>(Promise.resolve());
  const appendBytesRef = useRef(0);
  const fallbackModeRef = useRef(false);
  const lastFallbackVersionRef = useRef(0);

  const currentId = Number(stream?.id ?? 0) || 0;
  const canBroadcast = user?.role === 'member' || user?.role === 'admin';
  const isCreator = Boolean(user && stream && user.id === Number(stream.creator_id));
  const canEnd = Boolean(user && stream && (user.id === Number(stream.creator_id) || user.role === 'admin'));
  const streamIsLive = stream?.stream_status === 'live';
  const frameUrl = mediaUrl(stream?.live_frame_url ?? null) || mediaUrl(stream?.thumbnail_url ?? null);
  const playbackUrl = mediaUrl(stream?.live_chunk_url ?? stream?.playback_url ?? null);

  const sortedStreams = useMemo(
    () => [...streams].sort((a, b) => {
      const liveA = a.stream_status === 'live' ? 1 : 0;
      const liveB = b.stream_status === 'live' ? 1 : 0;
      return liveB - liveA || Number(b.id) - Number(a.id);
    }),
    [streams],
  );

  const pinnedChats = useMemo(() => {
    const serverPins = messages.filter((message) => (
      message.message_type === 'super_chat' || Boolean(message.is_pinned)
    ));
    const seen = new Set(serverPins.map(pinnedKey));
    return [...serverPins, ...localPins.filter((message) => !seen.has(pinnedKey(message)))];
  }, [messages, localPins]);

  const markEnded = useCallback(() => {
    setEnded(true);
    setConnection({ text: 'STREAM ENDED', color: '#94a3b8' });
  }, []);

  const clearPlayback = useCallback(() => {
    clearTimer(playbackTimerRef);
    const mediaSource = mediaSourceRef.current;
    if (mediaSource && mediaSource.readyState === 'open') {
      try { mediaSource.endOfStream(); } catch { /* already closed */ }
    }
    mediaSourceRef.current = null;
    sourceBufferRef.current = null;
    appendQueueRef.current = Promise.resolve();
    appendBytesRef.current = 0;
    fallbackModeRef.current = false;
    lastFallbackVersionRef.current = 0;
    const video = videoRef.current;
    if (video) {
      try { video.srcObject = null; } catch { /* ignore */ }
    }
  }, []);

  const stopAllMedia = useCallback(() => {
    clearTimer(elapsedTimerRef);
    clearTimer(countTimerRef);
    clearTimer(heartbeatTimerRef);
    clearTimer(posterTimerRef);
    clearTimer(firstPosterTimerRef);
    clearPlayback();

    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder) void recorder.stop().catch(() => undefined);

    const local = localStreamRef.current;
    if (local) {
      local.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    const pending = pendingLocalStreamRef.current;
    if (pending) {
      pending.getTracks().forEach((track) => track.stop());
      pendingLocalStreamRef.current = null;
    }
  }, [clearPlayback]);

  // ------------------------------------------------------------------
  // Stream selection: ?stream_id=<id>, /live/[id], or the latest live stream.
  // ------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    setEnded(false);
    setFallbackSrc('');
    setElapsed(0);
    clearPlayback();

    const load = async () => {
      let list: LiveStreamDetails[] = [];
      try {
        const result = await apiGet<StreamListResult>('get_live_streams');
        list = Array.isArray(result.streams) ? result.streams : [];
        if (!cancelled) setStreams(list);
      } catch (error) {
        if (!cancelled) toast(errorMessage(error), 'error');
      }

      try {
        const id = Number.isFinite(requestedId) && requestedId > 0 ? requestedId : Number(list[0]?.id ?? 0) || 0;
        if (!id) {
          if (!cancelled) setStream(null);
          return;
        }
        const result = await apiGet<DetailsResult>('get_live_stream_details', { stream_id: id });
        if (cancelled) return;
        setStream(result.stream);
        setSubscribed(Boolean(result.stream.is_subscribed));
        setSubscriberCount(Number(result.stream.creator_subscribers_count ?? 0));
        setViewerCount(Number(result.stream.viewer_count ?? 0));
        setEnded(result.stream.stream_status !== 'live');
        setConnection(result.stream.stream_status === 'live'
          ? { text: 'LIVE STREAMING', color: '#38bdf8' }
          : { text: 'STREAM ENDED', color: '#94a3b8' });
      } catch (error) {
        if (cancelled) return;
        if (list.length === 0 && !requestedId) {
          setStream(null);
          return;
        }
        toast(errorMessage(error), 'error');
      }
    };

    void load();
    return () => { cancelled = true; };
  }, [clearPlayback, requestedId, toast]);

  // ------------------------------------------------------------------
  // Live chat polling (3s) — rendered as React text, never innerHTML.
  // ------------------------------------------------------------------
  const loadChat = useCallback(async (id: number) => {
    if (!id) return;
    try {
      const result = await apiGet<ChatResult>('get_live_chat', { stream_id: id });
      setMessages(Array.isArray(result.chat) ? result.chat : []);
    } catch {
      // Keep the last known messages when a poll fails.
    }
  }, []);

  useEffect(() => {
    if (!currentId) return;
    void loadChat(currentId);
    chatTimerRef.current = window.setInterval(() => void loadChat(currentId), 3000);
    return () => clearTimer(chatTimerRef);
  }, [currentId, loadChat]);

  // ------------------------------------------------------------------
  // Viewer: poll appended WebM bytes and feed them to MediaSource. If the
  // browser cannot use MediaSource, reload the growing file as a fallback.
  // ------------------------------------------------------------------
  useEffect(() => {
    if (!currentId || !streamIsLive || isCreator) return;
    let cancelled = false;
    let currentUrl = '';
    let currentVersion = 0;
    setConnection({ text: 'Connecting to live stream…', color: '#fbbf24' });

    const waitForUpdateEnd = (buffer: SourceBuffer) => new Promise<void>((resolve) => {
      if (!buffer.updating) {
        resolve();
        return;
      }
      buffer.addEventListener('updateend', () => resolve(), { once: true });
    });

    const fallbackToBuffered = (url: string, version: number) => {
      clearPlayback();
      fallbackModeRef.current = true;
      lastFallbackVersionRef.current = version;
      const separator = url.includes('?') ? '&' : '?';
      setFallbackSrc(`${url}${separator}v=${version}`);
      setConnection({ text: 'LIVE • buffered playback', color: '#fbbf24' });
    };

    const ensureMediaSource = (mime: string): boolean => {
      if (mediaSourceRef.current) return true;
      if (typeof MediaSource === 'undefined') return false;
      const mediaSource = new MediaSource();
      mediaSourceRef.current = mediaSource;
      mediaSource.addEventListener('sourceopen', () => {
        if (cancelled || mediaSourceRef.current !== mediaSource) return;
        const candidates = [mime, 'video/webm;codecs="vp8,opus"', 'video/webm'];
        let buffer: SourceBuffer | null = null;
        for (const candidate of candidates) {
          try {
            buffer = mediaSource.addSourceBuffer(candidate);
            break;
          } catch {
            // Try the next supported MIME variant.
          }
        }
        if (!buffer) {
          fallbackToBuffered(currentUrl, currentVersion);
          return;
        }
        buffer.mode = 'sequence';
        buffer.addEventListener('error', () => fallbackToBuffered(currentUrl, currentVersion));
        sourceBufferRef.current = buffer;
        const video = videoRef.current;
        if (video) {
          video.srcObject = mediaSource;
          const attempt = video.play();
          if (attempt && typeof attempt.catch === 'function') {
            attempt.catch(() => {
              video.muted = true;
              setMuted(true);
              setAudioStatus('Sound: MUTED');
              void video.play().catch(() => undefined);
            });
          }
        }
      }, { once: true });
      const video = videoRef.current;
      if (video) {
        video.removeAttribute('src');
        video.srcObject = mediaSource;
      }
      return true;
    };

    const appendChunk = (bytes: ArrayBuffer) => {
      appendQueueRef.current = appendQueueRef.current.then(async () => {
        const buffer = sourceBufferRef.current;
        if (cancelled || !buffer) return;
        while (buffer.updating) await waitForUpdateEnd(buffer);
        if (cancelled || sourceBufferRef.current !== buffer) return;
        try {
          buffer.appendBuffer(bytes);
        } catch {
          fallbackToBuffered(currentUrl, currentVersion);
        }
      }).catch(() => undefined);
    };

    const pollPlayback = async () => {
      if (cancelled) return;
      try {
        const details = await apiGet<DetailsResult>('get_live_stream_details', { stream_id: currentId });
        if (cancelled) return;
        setViewerCount(Number(details.stream.viewer_count ?? 0));
        if (details.stream.stream_status !== 'live') {
          markEnded();
          return;
        }
        const bytes = Number(details.stream.live_chunk_bytes ?? 0);
        const version = Number(details.stream.live_chunk_version ?? 0);
        const url = mediaUrl(details.stream.live_chunk_url ?? details.stream.playback_url ?? null);
        if (!url || bytes <= 0) {
          setConnection({ text: 'Waiting for broadcaster video…', color: '#fbbf24' });
          return;
        }
        currentUrl = url;
        currentVersion = version;

        if (fallbackModeRef.current) {
          if (lastFallbackVersionRef.current !== version) {
            lastFallbackVersionRef.current = version;
            const separator = url.includes('?') ? '&' : '?';
            setFallbackSrc(`${url}${separator}v=${version}`);
            const video = videoRef.current;
            if (video) void video.play().catch(() => undefined);
          }
          setConnection({ text: 'LIVE • buffered playback', color: '#fbbf24' });
          return;
        }

        if (bytes < appendBytesRef.current) {
          clearPlayback();
          setFallbackSrc('');
        }

        if (bytes <= appendBytesRef.current) {
          setConnection({ text: 'LIVE • waiting for next chunk…', color: '#38bdf8' });
          return;
        }
        const start = appendBytesRef.current;
        const separator = url.includes('?') ? '&' : '?';
        const response = await fetch(`${url}${separator}range=${start}`, {
          headers: { Range: `bytes=${start}-`, 'Cache-Control': 'no-cache' },
          cache: 'no-store',
        });
        if (response.status === 416) {
          // The file can be truncated by a new broadcast between the details
          // poll and this request. Wait for the next poll instead of showing an
          // error to viewers.
          setConnection({ text: 'LIVE • waiting for next chunk…', color: '#38bdf8' });
          return;
        }
        if (!response.ok && response.status !== 206) {
          throw new Error(`Chunk request failed (${response.status})`);
        }
        const chunk = await response.arrayBuffer();
        if (!chunk.byteLength) return;
        if (!ensureMediaSource(details.stream.live_mime_type || 'video/webm')) {
          fallbackToBuffered(url, version);
          return;
        }
        appendBytesRef.current = start + chunk.byteLength;
        appendChunk(chunk);
        setConnection({ text: 'LIVE • local stream', color: '#38bdf8' });
      } catch (error) {
        if (cancelled) return;
        setConnection({ text: `Waiting for broadcaster video — ${errorMessage(error)}`, color: '#f87171' });
      }
    };

    const connectViewer = async () => {
      try {
        const joined = await apiGet<JoinResult>('join_live_stream', {
          stream_id: currentId,
          viewer_session_token: getViewerSessionToken(),
        });
        if (cancelled) return;
        if (joined.stream_status && joined.stream_status !== 'live') {
          markEnded();
          return;
        }
        await pollPlayback();
        if (!cancelled) playbackTimerRef.current = window.setInterval(() => void pollPlayback(), 4000);
      } catch (error) {
        if (cancelled) return;
        toast(errorMessage(error), 'error');
        setFallbackSrc(playbackUrl);
      }
    };

    void connectViewer();
    return () => {
      cancelled = true;
      clearPlayback();
      const video = videoRef.current;
      if (video) {
        try { video.srcObject = null; } catch { /* ignore */ }
      }
    };
  }, [clearPlayback, currentId, isCreator, markEnded, playbackUrl, streamIsLive, toast]);

  // Presence registration runs for every viewer, even while the player is
  // still waiting for the first uploaded chunk.
  useEffect(() => {
    if (!currentId || !streamIsLive || isCreator) return;
    const heartbeat = () => {
      void api<ActionResult>('heartbeat_live_viewer', {
        stream_id: currentId,
        viewer_session_token: getViewerSessionToken(),
      }).then((result) => {
        if (typeof result.viewer_count === 'number') setViewerCount(result.viewer_count);
      }).catch(() => undefined);
    };
    heartbeat();
    heartbeatTimerRef.current = window.setInterval(heartbeat, 8000);
    return () => clearTimer(heartbeatTimerRef);
  }, [currentId, streamIsLive, isCreator]);

  // ------------------------------------------------------------------
  // Broadcaster: capture → local preview → upload chunks + poster frames.
  // ------------------------------------------------------------------
  useEffect(() => {
    if (!currentId || !streamIsLive || !isCreator) return;
    let cancelled = false;
    setBroadcastActive(false);
    setConnection({ text: 'Requesting camera & microphone…', color: '#fbbf24' });

    const startBroadcast = async () => {
      try {
        const stored = readStoredDevices();
        const pending = pendingLocalStreamRef.current;
        pendingLocalStreamRef.current = null;
        let local = pending;
        if (!local || local.getTracks().every((track) => track.readyState !== 'live')) {
          local = await acquireBroadcasterMedia(stored);
        }
        if (cancelled) {
          local.getTracks().forEach((track) => track.stop());
          return;
        }
        localStreamRef.current = local;

        const video = videoRef.current;
        if (video) {
          video.srcObject = local;
          video.muted = true;
          setMuted(true);
          void video.play().catch(() => undefined);
        }

        setBroadcastActive(true);
        setElapsed(0);
        setConnection({ text: 'ON AIR • local upload', color: '#ef4444' });
        recorderRef.current = createLiveBroadcastRecorder(local, currentId);
        if (!recorderRef.current) {
          setConnection({ text: 'Recording unavailable — poster only', color: '#f87171' });
          toast('This browser cannot record WebM video. Viewers will only see the poster frame.', 'error');
        }
        elapsedTimerRef.current = window.setInterval(() => setElapsed((value) => value + 1), 1000);
        firstPosterTimerRef.current = window.setTimeout(() => {
          void uploadPosterFrame(videoRef.current, currentId);
        }, 2500);
        posterTimerRef.current = window.setInterval(() => {
          void uploadPosterFrame(videoRef.current, currentId);
        }, 30000);
        countTimerRef.current = window.setInterval(() => {
          void apiGet<DetailsResult>('get_live_stream_details', { stream_id: currentId }).then((result) => {
            if (cancelled) return;
            setViewerCount(Number(result.stream.viewer_count ?? 0));
            setSubscriberCount(Number(result.stream.creator_subscribers_count ?? 0));
            if (result.stream.stream_status !== 'live') markEnded();
          }).catch(() => undefined);
        }, 6000);
      } catch (error) {
        if (cancelled) return;
        const message = describeCaptureError(error);
        setDeviceError(message);
        setConnection({ text: `Capture failed — ${errorMessage(error)}`, color: '#f87171' });
        toast(message, 'error');
      }
    };

    void startBroadcast();
    return () => {
      cancelled = true;
      stopAllMedia();
    };
  }, [currentId, streamIsLive, isCreator, broadcastNonce, markEnded, stopAllMedia, toast]);

  // Clean disconnect on tab close so presence drops and hardware lights turn off.
  useEffect(() => {
    const handler = () => stopAllMedia();
    window.addEventListener('beforeunload', handler);
    return () => {
      window.removeEventListener('beforeunload', handler);
      stopAllMedia();
    };
  }, [stopAllMedia]);

  // ------------------------------------------------------------------
  // Player controls.
  // ------------------------------------------------------------------
  const togglePlayPause = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      video.pause();
      setPlaying(false);
    }
  };

  const toggleAudioMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    setAudioStatus(nextMuted ? 'Sound: MUTED' : 'Sound: ON');
    if (!nextMuted) {
      void video.play().catch(() => undefined);
    }
  };

  const changeVolume = (value: string) => {
    const next = Number(value);
    const video = videoRef.current;
    setVolume(next);
    if (video) {
      video.volume = next;
      if (next > 0 && video.muted) {
        video.muted = false;
        setMuted(false);
        setAudioStatus('Sound: ON');
      }
    }
  };

  const toggleFullscreen = () => {
    const container = containerRef.current;
    if (!container) return;
    if (!document.fullscreenElement) {
      void container.requestFullscreen().catch(() => undefined);
    } else {
      void document.exitFullscreen().catch(() => undefined);
    }
  };

  // ------------------------------------------------------------------
  // Broadcaster studio + ending.
  // ------------------------------------------------------------------
  const openBroadcasterModal = () => {
    setDeviceError('');
    const stored = readStoredDevices();
    setForm((current) => ({ ...current, cam: stored.cam, mic: stored.mic }));
    setBroadcasterOpen(true);
    if (navigator.mediaDevices?.enumerateDevices) {
      void navigator.mediaDevices.enumerateDevices().then((devices) => {
        const cameras: DeviceOption[] = [];
        const microphones: DeviceOption[] = [];
        devices.forEach((device) => {
          const option = {
            value: device.deviceId,
            label: device.label || `${device.kind} (${device.deviceId.slice(0, 8)})`,
          };
          if (device.kind === 'videoinput') cameras.push(option);
          if (device.kind === 'audioinput') microphones.push(option);
        });
        setCameraOptions(cameras);
        setMicOptions(microphones);
      }).catch((error: unknown) => {
        console.warn('Device enumeration error:', error);
      });
    }
  };

  const startLiveBroadcast = async () => {
    const title = form.title.trim() || 'Live Broadcast';
    const category = form.category || 'Live Streams';
    const camId = form.cam;
    const micId = form.mic;
    setDeviceError('');
    setLaunching(true);

    try {
      const devices = { cam: camId || readStoredDevices().cam, mic: micId || readStoredDevices().mic };
      const local = await acquireBroadcasterMedia(devices);
      pendingLocalStreamRef.current = local;
      const video = videoRef.current;
      if (video) {
        video.srcObject = local;
        video.muted = true;
        setMuted(true);
        void video.play().catch(() => undefined);
      }
      storeDevices(devices);
      setForm((current) => ({ ...current, cam: devices.cam, mic: devices.mic }));

      const data = new FormData();
      data.append('title', title);
      data.append('category', category);
      data.append('camera_device_name', camId ? 'Hardware Camera & Mic Ingest' : 'System Camera & Microphone');
      data.append('stream_source_type', 'webcam');
      const result = await apiForm<CreateStreamResult>('create_live_stream', data);
      if (!result.stream_id) throw new Error(result.error || 'Failed to start live stream.');

      const created: LiveStreamDetails = {
        id: result.stream_id,
        title,
        category,
        creator_id: user?.id ?? 0,
        creator_name: user?.name,
        creator_avatar: user?.avatar ?? undefined,
        stream_status: 'live',
        playback_url: result.playback_url ?? null,
        live_chunk_url: result.playback_url ?? null,
        camera_device_name: String(result.camera_device_name ?? data.get('camera_device_name') ?? ''),
        viewer_count: 0,
        is_subscribed: false,
      };
      setStream(created);
      setSubscribed(false);
      setSubscriberCount(Number(user?.subscribers_count ?? 0));
      setEnded(false);
      setFallbackSrc('');
      setStreams((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setBroadcastNonce((value) => value + 1);
      setBroadcasterOpen(false);
      toast(result.message || 'Live broadcast started!', 'success');
    } catch (error) {
      const message = errorMessage(error);
      setDeviceError(message);
      toast(message, 'error');
      if (pendingLocalStreamRef.current) {
        pendingLocalStreamRef.current.getTracks().forEach((track) => track.stop());
        pendingLocalStreamRef.current = null;
      }
    } finally {
      setLaunching(false);
    }
  };

  const promptEndBroadcast = (id: number) => {
    setPendingEndId(id);
    setEndOpen(true);
  };

  const confirmEndBroadcast = async (savePublicly: number) => {
    const id = pendingEndId ?? currentId;
    if (!id || ending) return;
    setEnding(true);
    stopAllMedia();

    try {
      // Small delay lets the final recorder chunk flush/upload before publish.
      await new Promise<void>((resolve) => window.setTimeout(resolve, 600));
      const data = new FormData();
      data.append('stream_id', String(id));
      data.append('save_publicly', String(savePublicly));
      let result: ActionResult;
      try {
        result = await apiForm<ActionResult>('save_ended_live_stream', data);
      } catch (error) {
        toast(errorMessage(error), 'error');
        // Still close the live room server-side if publication failed.
        const fallback = new FormData();
        fallback.append('stream_id', String(id));
        result = await api<ActionResult>('end_live_stream', fallback).catch(() => ({ success: false }));
      }
      toast(result.message || (savePublicly === 1
        ? 'Live stream saved and published.'
        : 'Live stream ended without public publication.'), result.success === false ? 'error' : 'success');
      setEndOpen(false);
      router.push(savePublicly === 1 ? '/' : '/live');
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setEnding(false);
    }
  };

  // ------------------------------------------------------------------
  // Chat + Super Chat.
  // ------------------------------------------------------------------
  const sendLiveChat = async () => {
    const message = chatInput.trim();
    if (!currentId || !message) return;
    try {
      const data = new FormData();
      data.append('stream_id', String(currentId));
      data.append('message', message);
      const result = await apiForm<ActionResult>('send_live_chat', data);
      if (result.success === false) throw new Error(result.error || 'Please sign in to chat.');
      setChatInput('');
      await loadChat(currentId);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const toggleSubscribe = async () => {
    if (!user || !stream) {
      toast('Sign in to subscribe to this creator.', 'error');
      return;
    }
    const creatorId = Number(stream.creator_id);
    if (!creatorId) return;
    try {
      const result = await api<{ is_subscribed?: boolean; subscribers_count?: number }>('toggle_subscribe', {
        creator_id: creatorId,
      });
      setSubscribed(Boolean(result.is_subscribed));
      if (typeof result.subscribers_count === 'number') setSubscriberCount(result.subscribers_count);
      toast(result.is_subscribed ? 'Subscribed to this creator.' : 'Subscription removed.', 'success');
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const submitSuperChat = async () => {
    if (!currentId || sendingSuper) return;
    setSendingSuper(true);
    try {
      const data = new FormData();
      data.append('stream_id', String(currentId));
      data.append('message', superMessage);
      data.append('color_tier', superTier);
      const result = await apiForm<ActionResult>('send_super_chat', data);
      if (result.success === false) throw new Error(result.error || 'Could not highlight message.');
      // The API does not return the inserted row; pin the message locally so
      // the sender sees the highlight immediately.
      setLocalPins((current) => [...current, {
        id: -(Date.now()),
        author_name: user?.name ?? 'You',
        author_avatar: user?.avatar ?? null,
        message_text: superMessage || 'Great stream!',
        super_chat_amount: 0,
        currency: 'NONE',
        color_tier: superTier,
        message_type: 'super_chat',
        is_pinned: true,
      }]);
      toast(result.message || 'Message highlighted!', 'success');
      setSuperOpen(false);
      setSuperMessage('');
      await loadChat(currentId);
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setSendingSuper(false);
    }
  };

  // ------------------------------------------------------------------
  // Render.
  // ------------------------------------------------------------------
  const statusIcon = connectionIcon(connection.text);
  const audioLabel = muted ? 'Unmute Sound' : 'Mute Sound';
  const audioIcon = muted ? VolumeOnIcon : VolumeOffIcon;


  return (
    <>
      <header className="yt-header">
        <div className="header-left">
          <Link href="/" className="brand-badge">
            <div className="brand-logo-icon">{RadioIcon}</div>
            <div>
              <span className="brand-title">ASYVMEDIA</span>
              <span className="brand-region-tag">LIVE BROADCAST</span>
            </div>
          </Link>
        </div>
        <div className="header-right">
          <ThemeSelector loggedIn={Boolean(user)} />
          {canBroadcast ? (
            <button className="btn-ig-gradient" onClick={openBroadcasterModal}>{RecordIcon} Broadcast Studio</button>
          ) : (
            <Link href="/login?role=member" className="icon-button" style={{ color: 'var(--ig-pink)' }}>Creator Live Login</Link>
          )}
          <Link href="/" className="icon-button">← Back to Feed</Link>
        </div>
      </header>

      <div className="live-layout">
        <div>
          {sortedStreams.length > 0 ? (
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#ef4444', textTransform: 'uppercase' }}>
                  {RadioIcon} Currently Live Streams ({sortedStreams.length})
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Select a channel to switch</span>
              </div>
              <div className="streams-tray-bar">
                {sortedStreams.map((item) => (
                  <Link href={`/live?stream_id=${item.id}`} className={`stream-thumb-card${stream && stream.id === item.id ? ' active' : ''}`} key={item.id}>
                    <img src={item.creator_avatar ?? ''} className="story-avatar" style={{ width: 38, height: 38 }} alt="" />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 800, color: 'white', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.title}</div>
                      <div style={{ fontSize: 11, color: '#ef4444', fontWeight: 700 }}>● {formatCount(item.viewer_count)} watching</div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {stream ? (
            <>
              <div className="live-player-box" id="livePlayerContainer" ref={containerRef}>
                <div className="live-badge" id="liveBadgeIndicator" style={ended ? { background: '#64748b' } : undefined}>
                  {RadioIcon} {ended ? 'ENDED' : 'LIVE'}
                </div>
                <div className="viewer-count-pill" id="liveViewerCountDisplay">
                  {EyeIcon} {formatCount(viewerCount)} watching
                </div>
                <div
                  className="broadcaster-status-banner"
                  id="broadcasterActiveBanner"
                  style={{ display: broadcastActive ? 'flex' : 'none' }}
                >
                  <span>● BROADCASTING LIVE FROM YOUR CAMERA &amp; MIC</span>
                  <span id="liveElapsedTimer">{formatElapsed(elapsed)}</span>
                </div>

                <video
                  id="liveVideoPlayer"
                  autoPlay
                  playsInline
                  ref={videoRef}
                  src={fallbackSrc || undefined}
                  poster={frameUrl || undefined}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />

                <div className="live-controls-overlay">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                    <button id="btnPlayPause" className="icon-button" style={{ padding: '6px 12px' }} onClick={togglePlayPause}>
                      {playing ? PauseIcon : PlayIcon} {playing ? 'Pause' : 'Play'}
                    </button>
                    <button id="btnMuteUnmute" className="icon-button" style={{ padding: '6px 14px', background: 'var(--ig-gradient)', color: 'white' }} onClick={toggleAudioMute}>
                      {audioIcon} {audioLabel}
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Vol:</span>
                      <input
                        type="range"
                        id="volumeSlider"
                        min={0}
                        max={1}
                        step={0.05}
                        value={volume}
                        onChange={(event) => changeVolume(event.target.value)}
                        style={{ width: 75, accentColor: 'var(--ig-pink)' }}
                      />
                    </div>
                    <span id="audioStatusBadge" style={{ fontSize: 11, color: audioStatus === 'Sound: MUTED' ? '#f87171' : '#34d399', fontWeight: 700 }}>
                      {audioStatus}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 11, color: connection.color, fontWeight: 700 }} id="connectionStatusIndicator">
                      {statusIcon} {connection.text}
                    </span>
                    <button className="icon-button" style={{ padding: '6px 12px' }} onClick={toggleFullscreen}>
                      {FullscreenIcon} Fullscreen
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ marginTop: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
                  <div>
                    <h1 style={{ fontSize: 22, fontWeight: 900, color: 'white' }} id="liveStreamTitle">{stream.title}</h1>
                    <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4 }}>
                      Category: <span style={{ color: 'white' }}>{stream.category ?? 'Live Streams'}</span> &bull;
                      Hardware Input: <span style={{ color: '#38bdf8' }} id="displayHardwareDevice">
                        {stream.camera_device_name || 'Direct Camera & Microphone'}
                      </span>
                    </div>
                  </div>
                  {canEnd ? (
                    <button className="btn-danger-sm" style={{ padding: '9px 18px', fontSize: 13 }} onClick={() => promptEndBroadcast(currentId)}>
                      ⏹ End Broadcast
                    </button>
                  ) : null}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', padding: '14px 0', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <img src={stream.creator_avatar ?? ''} className="story-avatar" style={{ width: 44, height: 44 }} alt="" />
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: 'white' }}>{stream.creator_name ?? 'Creator'}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{formatCount(subscriberCount)} subscribers</div>
                    </div>
                    <button
                      className={`btn-ig-gradient${subscribed ? ' subscribed-state' : ''}`}
                      style={{ padding: '6px 16px', fontSize: 12, marginLeft: 8 }}
                      onClick={() => void toggleSubscribe()}
                      disabled={!user || isCreator}
                      title={!user ? 'Sign in to subscribe' : isCreator ? 'This is your stream' : undefined}
                    >
                      {subscribed ? 'Subscribed' : 'Subscribe'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button className="btn-ig-gradient" onClick={() => setSuperOpen(true)}>{HeartIcon} Highlight Message</button>
                  </div>
                </div>

                <div style={{ background: '#131520', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: 16, fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  <strong style={{ color: 'white' }}>Live Stream Information:</strong><br />
                  {stream.description || 'High-definition live video broadcast direct from Agahozo-Shalom Village Studio.'}
                </div>
              </div>
            </>
          ) : (
            <div style={{ background: 'black', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '60px 30px', textAlign: 'center', height: '80vh' }}>
              <div style={{ fontSize: 48, marginBottom: 14 }}>VIDEO</div>
              <h2 style={{ fontSize: 22, fontWeight: 900, color: 'white' }}>No video Live</h2>
              {canBroadcast ? (
                <button className="btn-ig-gradient" onClick={openBroadcasterModal}>Start Live Broadcast</button>
              ) : (
                <Link href="/login?role=member" className="btn-ig-gradient">Creator Live Login</Link>
              )}
            </div>
          )}
        </div>

        <div>
          <ChatPanel
            messages={messages}
            pinned={pinnedChats}
            input={chatInput}
            onInput={setChatInput}
            onSend={() => void sendLiveChat()}
            onOpenSuperChat={() => setSuperOpen(true)}
          />
        </div>
      </div>

      <BroadcasterModal
        open={broadcasterOpen}
        title={form.title}
        category={form.category}
        camera={form.cam}
        microphone={form.mic}
        cameras={cameraOptions}
        microphones={micOptions}
        deviceError={deviceError}
        launching={launching}
        onTitle={(value) => setForm((current) => ({ ...current, title: value }))}
        onCategory={(value) => setForm((current) => ({ ...current, category: value }))}
        onCamera={(value) => setForm((current) => ({ ...current, cam: value }))}
        onMicrophone={(value) => setForm((current) => ({ ...current, mic: value }))}
        onClose={() => setBroadcasterOpen(false)}
        onLaunch={() => void startLiveBroadcast()}
      />

      <EndStreamModal
        open={endOpen}
        ending={ending}
        onClose={() => setEndOpen(false)}
        onConfirm={(value) => void confirmEndBroadcast(value)}
      />

      <SuperChatModal
        open={superOpen}
        tier={superTier}
        message={superMessage}
        sending={sendingSuper}
        onTier={setSuperTier}
        onMessage={setSuperMessage}
        onClose={() => setSuperOpen(false)}
        onSend={() => void submitSuperChat()}
      />
    </>
  );
}
