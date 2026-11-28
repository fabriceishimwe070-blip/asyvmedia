'use client';

import React from 'react';
import { api, errorMessage } from '../../api';
import { useApp } from '../../AppContext';
import { CommentList, useComments } from './Comments';
import { downloadProduction, fmt, onImageError, patchPost, shareUrl, timeAgoLabel } from './helpers';
import type { DownloadAccess, FeedPost } from './types';

const HEART_PATH = <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />;
const DOWNLOAD_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></svg>
);
const FLOWER_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2.5" /><circle cx="12" cy="6.5" r="3" /><circle cx="12" cy="17.5" r="3" /><circle cx="6.5" cy="12" r="3" /><circle cx="17.5" cy="12" r="3" /></svg>
);
const SHARE_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><path d="m16 6-4-4-4 4" /><path d="M12 2v13" /></svg>
);

export function ShortsTheater({
  posts,
  initialPostId,
  onClose,
  onPostUpdated,
  onOpenFlowers,
  onOpenDownloadAccess,
  onOverlayChange,
}: {
  posts: FeedPost[];
  initialPostId: number;
  onClose: () => void;
  onPostUpdated?: (post: FeedPost) => void;
  onOpenFlowers: (postId: number) => void;
  onOpenDownloadAccess: (access?: DownloadAccess | null) => void;
  onOverlayChange: (open: boolean) => void;
}) {
  const { toast, user } = useApp();
  const [items, setItems] = React.useState<FeedPost[]>(posts);
  const [commentsOpen, setCommentsOpen] = React.useState(false);
  const [commentText, setCommentText] = React.useState('');
  const [activeId, setActiveId] = React.useState(initialPostId);
  const [navState, setNavState] = React.useState({ up: true, down: false });
  const containerRef = React.useRef<HTMLDivElement>(null);
  const recordedViews = React.useRef<Set<string>>(new Set());
  // Keep async patches based on the freshest list, even when calls overlap.
  const itemsRef = React.useRef<FeedPost[]>(posts);
  const activePost = items.find((item) => Number(item.id) === Number(activeId)) ?? items[0];
  const comments = useComments(activePost ? Number(activePost.id) : null, 'No comments yet.', 'Comments could not be loaded right now.');

  React.useEffect(() => {
    onOverlayChange(true);
    return () => onOverlayChange(false);
  }, [onOverlayChange]);

  React.useEffect(() => {
    itemsRef.current = posts;
    setItems(posts);
  }, [posts]);

  const recordView = React.useCallback((postId: number | string) => {
    const key = String(postId);
    if (recordedViews.current.has(key)) return;
    recordedViews.current.add(key);
    void api('record_view', { post_id: Number(postId), seconds_watched: 15 }).catch(() => undefined);
  }, []);

  const updateNavState = React.useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const index = Math.round(container.scrollTop / Math.max(1, container.clientHeight));
    const total = container.querySelectorAll('.shorts-scroll-item').length;
    setNavState({ up: index <= 0, down: index >= total - 1 });
  }, []);

  const navigate = (direction: number) => {
    const container = containerRef.current;
    if (!container) return;
    container.scrollBy({ top: direction * container.clientHeight, behavior: 'smooth' });
  };

  const playNext = (video: HTMLVideoElement) => {
    const item = video.closest('.shorts-scroll-item');
    const container = containerRef.current;
    if (!item || !container) return;
    const next = item.nextElementSibling ?? container.firstElementChild;
    if (!next || next === item) {
      video.currentTime = 0;
      void video.play().catch(() => undefined);
      return;
    }
    const nextVideo = next.querySelector('video');
    if (nextVideo) nextVideo.currentTime = 0;
    next.scrollIntoView({ behavior: item.nextElementSibling ? 'smooth' : 'auto', block: 'start' });
  };

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`.shorts-scroll-item[data-post-id="${initialPostId}"]`);
    if (target) {
      target.scrollIntoView({ behavior: 'auto', block: 'start' });
      const video = target.querySelector('video');
      if (video) {
        video.currentTime = 0;
        video.playbackRate = 1.0;
        void video.play().catch(() => undefined);
      }
    }
    updateNavState();
  }, [initialPostId, items, updateNavState]);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const video = entry.target.querySelector('video') as HTMLVideoElement | null;
        if (!video) return;
        const postId = video.getAttribute('data-post-id');
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          video.playbackRate = 1.0;
          void video.play().catch(() => undefined);
          if (postId) {
            setActiveId(Number(postId));
            recordView(Number(postId));
          }
        } else {
          video.pause();
        }
      });
    }, { root: container, threshold: [0, 0.6, 1] });
    container.querySelectorAll('.shorts-scroll-item').forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [items, recordView]);

  const applyPatch = (id: number, patch: Partial<FeedPost>) => {
    const updatedItems = patchPost(itemsRef.current, id, patch);
    itemsRef.current = updatedItems;
    setItems(updatedItems);
    const changed = updatedItems.find((item) => Number(item.id) === Number(id));
    if (changed) onPostUpdated?.(changed);
  };

  const toggleLike = async (post: FeedPost) => {
    try {
      const result = await api<{ is_liked: boolean; likes_count: number; dislikes_count: number }>('toggle_like', { post_id: post.id });
      applyPatch(Number(post.id), { is_liked: result.is_liked, is_disliked: false, likes_count: result.likes_count, dislikes_count: result.dislikes_count });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const isOwnPost = (post: FeedPost) => Boolean(user && Number(user.id) === Number(post.user_id));

  const toggleFollow = async (post: FeedPost) => {
    if (!user || isOwnPost(post)) return;
    try {
      const result = await api<{ is_following: boolean; followers_count: number }>('toggle_follow', { following_id: post.user_id });
      applyPatch(Number(post.id), { is_following: result.is_following, creator_followers_count: result.followers_count });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const toggleSubscribe = async (post: FeedPost) => {
    if (!user || isOwnPost(post)) return;
    try {
      const result = await api<{ is_subscribed: boolean; subscribers_count: number }>('toggle_subscribe', { creator_id: post.user_id });
      applyPatch(Number(post.id), { is_subscribed: result.is_subscribed, creator_subscribers_count: result.subscribers_count });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const sendComment = async () => {
    if (!activePost || !commentText.trim()) return;
    try {
      await api('add_comment', { post_id: activePost.id, comment_text: commentText.trim() });
      setCommentText('');
      await comments.reload();
      applyPatch(Number(activePost.id), { comments_count: Number(activePost.comments_count ?? 0) + 1 });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const close = () => {
    containerRef.current?.querySelectorAll('video').forEach((video) => {
      video.pause();
      video.removeAttribute('src');
      video.load();
    });
    onClose();
  };

  return (
    <div className="theater-modal-wrapper" id="shortsTheaterModal" style={{ display: 'flex' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', position: 'relative' }}>
        <button onClick={close} style={{ position: 'absolute', top: 20, right: 20, background: 'rgba(0,0,0,0.6)', color: 'white', border: 'none', width: 44, height: 44, borderRadius: '50%', fontSize: 20, cursor: 'pointer', zIndex: 100 }}>✕</button>
        <div
          ref={containerRef}
          id="shortsScrollContainer"
          className="shorts-scroll-container"
          tabIndex={-1}
          onScroll={updateNavState}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            navigate(event.key === 'ArrowDown' ? 1 : -1);
          }}
        >
          {items.map((item) => {
            const id = Number(item.id);
            return (
              <div key={id} className="shorts-scroll-item" data-post-id={id}>
                <div className="shorts-frame">
                  <video
                    className="shorts-feed-video"
                    data-post-id={id}
                    src={item.media_url}
                    controls
                    playsInline
                    onEnded={(event) => playNext(event.currentTarget)}
                  />
                  <div className="asyv-player-toolbar" style={{ bottom: 132 }}>
                    <button type="button" className="asyv-tool-chip" onClick={() => void downloadProduction(id, (message, kind) => toast(message, kind), (access) => onOpenDownloadAccess(access))} title="Download">
                      {DOWNLOAD_ICON}
                    </button>
                  </div>
                  <div className="shorts-meta-overlay">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <img src={item.creator_avatar || undefined} className="story-avatar" style={{ width: 32, height: 32 }} alt="" onError={onImageError} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>{item.creator_name}</div>
                        <div style={{ fontSize: 10, color: '#cbd5e1' }}>{fmt(item.creator_subscribers_count)} subscribers • {fmt(item.creator_followers_count)} followers</div>
                      </div>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>{item.title}</div>
                    {item.description && <div className="shorts-desc">{item.description}</div>}
                    <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 4 }}>{fmt(item.views)} views • {timeAgoLabel(item.created_at)}</div>
                  </div>
                  <div className="shorts-action-rail">
                    <button className={`shorts-rail-btn${item.is_liked ? ' active' : ''}`} id={`shorts-like-btn-${id}`} onClick={() => void toggleLike(item)} title="Like">
                      <span><svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill={item.is_liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{HEART_PATH}</svg></span>
                      <span className="rail-count" id={`shorts-like-count-${id}`}>{fmt(item.likes_count)}</span>
                    </button>
                    <button className="shorts-rail-btn" onClick={() => { setActiveId(id); setCommentsOpen(true); }} title="Comments">
                      <span><svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg></span>
                      <span className="rail-count">{fmt(item.comments_count)}</span>
                    </button>
                    <button className="shorts-rail-btn" onClick={() => onOpenFlowers(id)} title="Send Flowers">
                      <span>{FLOWER_ICON}</span><span className="rail-count" id={`shorts-flowers-count-${id}`}>{fmt(item.flowers_count)}</span>
                    </button>
                    <button className="shorts-rail-btn" onClick={() => shareUrl(`${window.location.origin}${window.location.pathname}?post=${id}`, item.title, 'Link copied to clipboard!', (message) => toast(message, 'success'))} title="Share">
                      <span>{SHARE_ICON}</span><span className="rail-count">Share</span>
                    </button>
                    <button className={`shorts-rail-btn${item.is_following ? ' follow-active' : ''}`} id={`shorts-follow-btn-${id}`} onClick={() => void toggleFollow(item)} disabled={!user || isOwnPost(item)} title="Follow Creator">
                      <span><svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{item.is_following ? <path d="M20 6 9 17l-5-5" /> : <><path d="M12 5v14" /><path d="M5 12h14" /></>}</svg></span>
                      <span className="rail-count">{item.is_following ? 'Following' : 'Follow'}</span>
                    </button>
                    <button className={`shorts-rail-btn${item.is_subscribed ? ' follow-active' : ''}`} id={`shorts-sub-btn-${id}`} onClick={() => void toggleSubscribe(item)} disabled={!user || isOwnPost(item)} title="Subscribe">
                      <span><svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg></span>
                      <span className="rail-count">{item.is_subscribed ? 'Subscribed' : 'Subscribe'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="shorts-nav-arrows">
          <button className="shorts-nav-btn" id="shortsNavUp" onClick={() => navigate(-1)} disabled={navState.up} aria-label="Previous Short" title="Previous Short">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6" /></svg>
          </button>
          <button className="shorts-nav-btn" id="shortsNavDown" onClick={() => navigate(1)} disabled={navState.down} aria-label="Next Short" title="Next Short">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
        </div>

        <div id="shortsCommentPanel" className={`shorts-comment-panel${commentsOpen ? ' open' : ''}`}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-sidebar)', borderTopLeftRadius: 18, borderTopRightRadius: 18 }}>
            <span style={{ fontSize: 13, fontWeight: 800, color: 'white' }} id="shortsCommentTitle">Comments</span>
            <button onClick={() => setCommentsOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
          </div>
          <div id="shortsCommentList" style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
            {activePost && <CommentList postId={Number(activePost.id)} comments={comments.comments} emptyText="No comments yet." failureText="Comments could not be loaded right now." failed={comments.failed} />}
          </div>
          <div style={{ padding: '10px 12px', borderTop: '1px solid var(--border)', display: 'flex', gap: 8, background: 'var(--bg-card)' }}>
            <input
              type="text"
              id="shortsCommentInput"
              className="form-input"
              placeholder="Add a comment..."
              style={{ borderRadius: 'var(--radius-full)' }}
              value={commentText}
              onChange={(event) => setCommentText(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') void sendComment(); }}
            />
            <button className="btn-ig-gradient" style={{ padding: '8px 16px' }} onClick={() => void sendComment()}>Post</button>
          </div>
        </div>
        {!user && <div style={{ position: 'absolute', bottom: 16, left: 20, color: '#cbd5e1', fontSize: 11 }}>Sign in to like, follow, subscribe and comment.</div>}
      </div>
    </div>
  );
}
