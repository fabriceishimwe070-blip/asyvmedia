'use client';

import React from 'react';
import type { FeedView } from '../Sidebar';
import { fmt, onImageError, timeAgoLabel } from './helpers';
import type { FeedPost } from './types';

const SHORTS_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2" /><path d="M12 18h.01" /></svg>
);
const VIDEO_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" /></svg>
);
const PHOTO_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
);
const CAMERA_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></svg>
);
const EXPAND_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 3h6v6" /><path d="M9 21H3v-6" /><path d="M21 3l-7 7" /><path d="M3 21l7-7" /></svg>
);

interface LiveBannerStream {
  id: number;
  title: string;
  creator_name?: string;
}

function VideoCard({ post, onOpen }: { post: FeedPost; onOpen: (id: number) => void }) {
  const isReplay = Boolean(post.live_stream_id) || post.media_type === 'live_replay';
  return (
    <div className="yt-video-card" onClick={() => onOpen(Number(post.id))}>
      <div className="yt-thumb-container">
        <video className="yt-thumb-img yt-preview-video" src={post.media_url} autoPlay muted loop playsInline />
        <span className="yt-duration-badge">{post.duration_formatted || '00:00'}</span>
        {isReplay && <span className="photo-badge" style={{ background: 'rgba(220, 38, 38, 0.85)', top: 8, left: 8 }}>LIVE REPLAY</span>}
        <div className="yt-play-hover-overlay"><div className="yt-play-icon">▶</div></div>
        <div className="asyv-hover-bar">{fmt(post.views)} views • {timeAgoLabel(post.created_at)}</div>
      </div>
      <div className="yt-card-meta">
        <img className="story-avatar" style={{ width: 36, height: 36, flexShrink: 0 }} src={post.creator_avatar || undefined} alt="" onError={onImageError} />
        <div className="yt-card-details">
          <h4 className="yt-video-title">{post.title}</h4>
          <div className="yt-creator-name">{post.creator_name}</div>
          <div className="yt-stats-row">{fmt(post.views)} views • {timeAgoLabel(post.created_at)} • {post.category}</div>
        </div>
      </div>
    </div>
  );
}

export function FeedGrid({
  posts,
  activeLive,
  view,
  searchQuery,
  overlayOpen,
  onOpenVideo,
  onOpenShorts,
  onOpenPhoto,
}: {
  posts: FeedPost[];
  activeLive: LiveBannerStream | null;
  view: FeedView;
  searchQuery: string;
  overlayOpen: boolean;
  onOpenVideo: (id: number) => void;
  onOpenShorts: (post: FeedPost) => void;
  onOpenPhoto: (post: FeedPost) => void;
}) {
  const rootRef = React.useRef<HTMLDivElement>(null);

  const shorts = posts.filter((post) => post.media_type === 'short_video');
  const longVideos = posts.filter((post) => post.media_type === 'long_video' || post.media_type === 'live_replay');
  const photos = posts.filter((post) => post.media_type === 'image');
  const isLibrary = view === 'subscriptions' || view === 'history' || view === 'watch_later';
  const hasSearch = Boolean(searchQuery.trim());
  const showShorts = view === 'short_video' || isLibrary || hasSearch;
  const showLong = view === 'all' || view === 'long_video' || isLibrary;
  const showPhotos = view === 'image' || isLibrary || hasSearch;

  React.useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const video = entry.target as HTMLVideoElement;
        if (entry.isIntersecting && !overlayOpen) {
          video.playbackRate = video.classList.contains('shorts-preview-video') ? 2.0 : 1.0;
          void video.play().catch(() => undefined);
        } else {
          video.pause();
        }
      });
    }, { threshold: 0.5 });
    root.querySelectorAll<HTMLVideoElement>('.shorts-preview-video, .yt-preview-video').forEach((video) => observer.observe(video));
    return () => observer.disconnect();
  }, [posts, overlayOpen]);

  const hasContent = (showShorts && shorts.length > 0) || (showLong && longVideos.length > 0) || (showPhotos && photos.length > 0);
  if (posts.length === 0 && !activeLive) {
    return <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-dim)' }}>No productions found.</div>;
  }

  return (
    <div ref={rootRef}>
      {activeLive && (view === 'all') && (
        <div style={{ marginBottom: 22 }}>
          <a href={`/live?stream_id=${Number(activeLive.id)}`} style={{ textDecoration: 'none', display: 'block' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: 'linear-gradient(90deg, rgba(239,68,68,0.15), rgba(239,68,68,0.04))', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 14, padding: '12px 18px', cursor: 'pointer' }}>
              <span className="live-vibrate" style={{ width: 12, height: 12, borderRadius: '50%', background: '#ef4444', flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: 'white', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>LIVE NOW — {activeLive.title}</div>
                <div style={{ fontSize: 12, color: '#fca5a5' }}>with {activeLive.creator_name} • Watch live →</div>
              </div>
            </div>
          </a>
        </div>
      )}

      {showShorts && shorts.length > 0 && (
        <div className="shorts-shelf-container">
          <div className="shelf-header">
            <div className="shelf-title-group">
              <div className="shelf-icon">{SHORTS_ICON}</div>
              <h2 className="shelf-title">Vertical Shorts</h2>
            </div>
          </div>
          <div className="shorts-grid">
            {shorts.map((post) => (
              <div key={post.id} className="iphone-frame" onClick={() => onOpenShorts(post)}>
                <div className="iphone-screen">
                  <div className="dynamic-island"><div className="dynamic-lens" /></div>
                  <video className="iphone-thumb-img shorts-preview-video" src={post.media_url} autoPlay muted loop playsInline />
                  <div className="iphone-bottom-overlay">
                    <div className="iphone-creator-tag">
                      <img src={post.creator_avatar || undefined} className="story-avatar" style={{ width: 24, height: 24 }} alt="" onError={onImageError} />
                      <span className="iphone-creator-name">{post.creator_name}</span>
                    </div>
                    <div className="iphone-short-title">{post.title}</div>
                    <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>{timeAgoLabel(post.created_at)}</div>
                    <div style={{ fontSize: 10, color: '#f43f5e', marginTop: 3 }}>♥ {fmt(post.likes_count)} • {fmt(post.views)} views</div>
                  </div>
                  <div className="asyv-hover-overlay"><div className="yt-play-icon">▶</div></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showLong && longVideos.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: 'white', marginBottom: 14 }}>{VIDEO_ICON} Cinema Long Form &amp; Replays</h2>
          <div className="video-grid">
            {longVideos.map((post) => <VideoCard key={post.id} post={post} onOpen={onOpenVideo} />)}
          </div>
        </div>
      )}

      {showPhotos && photos.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: 'white', marginBottom: 14 }}>{PHOTO_ICON} Photography Exhibitions</h2>
          <div className="photo-grid">
            {photos.map((post) => (
              <div key={post.id} className="photo-exhibition-card" onClick={() => onOpenPhoto(post)}>
                <div className="photo-frame">
                  <span className="photo-badge">{CAMERA_ICON} EXHIBITION</span>
                  <img className="photo-img" loading="lazy" title={post.title} src={post.media_url} alt={post.title} onError={onImageError} />
                  <div className="asyv-hover-overlay">
                    <div className="yt-play-icon">{EXPAND_ICON}</div>
                    <div className="asyv-hover-meta">{post.title} • {post.creator_name}</div>
                  </div>
                </div>
                <div className="photo-details">
                  <h4 style={{ fontSize: 14, fontWeight: 800, color: 'white', marginBottom: 4 }}>{post.title}</h4>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{post.creator_name}</span>
                    <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{timeAgoLabel(post.created_at)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!activeLive && !hasContent && (
        <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-dim)' }}>
          No long videos yet. Open Shorts or Photography from the menu.
        </div>
      )}
    </div>
  );
}
