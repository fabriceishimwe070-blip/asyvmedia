'use client';

import React from 'react';
import { api, apiGet, errorMessage } from '../../api';
import { useApp } from '../../AppContext';
import { CommentList, useComments } from './Comments';
import { downloadProduction, fmt, onImageError } from './helpers';
import type { DownloadAccess, FeedPost, PostDetails } from './types';

const HEART_PATH = <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />;
const CAMERA_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></svg>
);
const COMMENT_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
);
const DOWNLOAD_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></svg>
);
const FLOWER_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2.5" /><circle cx="12" cy="6.5" r="3" /><circle cx="12" cy="17.5" r="3" /><circle cx="6.5" cy="12" r="3" /><circle cx="17.5" cy="12" r="3" /></svg>
);
const FULLSCREEN_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" /><path d="M3 16v3a2 2 0 0 0 2 2h3" /><path d="M16 21h3a2 2 0 0 0 2-2v-3" /></svg>
);
const SLIDES_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 3h20" /><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3" /><path d="m7 21 5-5 5 5" /></svg>
);

export function PhotoLightbox({
  initialPost,
  onClose,
  onPostUpdated,
  onOpenFlowers,
  onOpenDownloadAccess,
  onOverlayChange,
}: {
  initialPost: FeedPost;
  onClose: () => void;
  onPostUpdated?: (post: FeedPost) => void;
  onOpenFlowers: (postId: number) => void;
  onOpenDownloadAccess: (access?: DownloadAccess | null) => void;
  onOverlayChange: (open: boolean) => void;
}) {
  const { toast, user } = useApp();
  const [post, setPost] = React.useState<FeedPost>(initialPost);
  const [access, setAccess] = React.useState<FeedPost['download']>(null);
  const [fullscreen, setFullscreen] = React.useState(false);
  const [commentText, setCommentText] = React.useState('');
  const stageRef = React.useRef<HTMLDivElement>(null);
  const postRef = React.useRef<FeedPost>(initialPost);
  const comments = useComments(Number(initialPost.id), 'No comments yet.', 'Comments could not be loaded right now.');

  React.useEffect(() => {
    onOverlayChange(true);
    return () => onOverlayChange(false);
  }, [onOverlayChange]);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const result = await apiGet<PostDetails>('get_post_details', { id: initialPost.id });
        if (cancelled) return;
        const merged = { ...initialPost, ...result.post, download: result.download } as FeedPost;
        setPost(merged);
        postRef.current = merged;
        setAccess(result.download ?? null);
        onPostUpdated?.(merged);
      } catch (error) {
        if (!cancelled) toast(errorMessage(error), 'error');
      }
    })();
    return () => { cancelled = true; };
  }, [initialPost.id, toast]);

  React.useEffect(() => {
    postRef.current = post;
  }, [post]);

  React.useEffect(() => {
    const listener = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', listener);
    return () => document.removeEventListener('fullscreenchange', listener);
  }, []);

  const applyPatch = (patch: Partial<FeedPost>) => {
    const updated = { ...postRef.current, ...patch };
    postRef.current = updated;
    setPost(updated);
    onPostUpdated?.(updated);
  };

  const toggleLike = async () => {
    try {
      const result = await api<{ is_liked: boolean; likes_count: number; dislikes_count: number }>('toggle_like', { post_id: post.id });
      applyPatch({ is_liked: result.is_liked, is_disliked: false, likes_count: result.likes_count, dislikes_count: result.dislikes_count });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const toggleDislike = async () => {
    try {
      const result = await api<{ is_disliked: boolean; dislikes_count: number; likes_count: number }>('toggle_dislike', { post_id: post.id });
      applyPatch({ is_disliked: result.is_disliked, is_liked: false, likes_count: result.likes_count, dislikes_count: result.dislikes_count });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const sendComment = async () => {
    if (!commentText.trim()) return;
    try {
      await api('add_comment', { post_id: post.id, comment_text: commentText.trim() });
      setCommentText('');
      await comments.reload();
      applyPatch({ comments_count: Number(post.comments_count ?? 0) + 1 });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stageRef.current?.requestFullscreen();
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const playInSlideshow = () => {
    const studio = window.AsyvSlideshow;
    if (studio?.openWith) {
      studio.openWith([{ url: post.media_url, name: post.title, by: post.creator_name || '', postId: Number(post.id) }]);
      return;
    }
    toast('Slideshow Studio is not available on this page.', 'error');
  };

  return (
    <div className="modal-backdrop" id="photoLightboxModal" style={{ display: 'flex' }}>
      <div className="modal-dialog" style={{ maxWidth: 900, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-header-bar">
          <span style={{ fontSize: 14, fontWeight: 800, color: '#38bdf8' }}>{CAMERA_ICON} Photography Exhibition Viewer</span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
        </div>
        <div
          ref={stageRef}
          className="asyv-photo-stage"
          id="lightboxPhotoStage"
          style={{ flex: 1, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', padding: 10, position: 'relative' }}
        >
          <img id="lightboxPhotoImg" src={post.media_url} alt="Exhibition" style={{ maxWidth: '100%', maxHeight: '52vh', objectFit: 'contain', borderRadius: 8 }} onError={onImageError} />
          <button
            type="button"
            className="asyv-photo-fs-exit"
            id="lightboxPhotoFsExit"
            onClick={() => void toggleFullscreen()}
            title="Leave full screen (Esc)"
            aria-label="Leave full screen"
            style={{ display: fullscreen ? 'block' : 'none' }}
          >
            &#10005;
          </button>
        </div>
        <div style={{ padding: '16px 20px', background: 'var(--bg-card)', borderTop: '1px solid var(--border)', overflowY: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <h3 style={{ fontSize: 15, fontWeight: 800, color: 'white' }} id="lightboxTitle">{post.title}</h3>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }} id="lightboxDesc">{post.description || 'No description was provided for this exhibition piece.'}</p>
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 6 }} id="lightboxCreatorLine">Curated by {post.creator_name || 'the creator'} • {fmt(post.views)} views</div>
            </div>
            <div className="asyv-photo-actions">
              <button type="button" className={`icon-button${post.is_liked ? ' liked-state' : ''}`} id="lightboxLikeBtn" onClick={() => void toggleLike()}>
                <span id="lightboxLikeIcon" style={{ display: 'inline-flex', color: post.is_liked ? 'var(--ig-pink)' : undefined }}>
                  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill={post.is_liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{HEART_PATH}</svg>
                </span> <span id="lightboxLikeCount">{fmt(post.likes_count)}</span>
              </button>
              <button type="button" className={`icon-button${post.is_disliked ? ' liked-state' : ''}`} id="lightboxDislikeBtn" onClick={() => void toggleDislike()}>
                <span id="lightboxDislikeIcon" style={{ display: 'inline-flex', transform: 'rotate(180deg)', color: post.is_disliked ? 'var(--ig-pink)' : undefined }}>
                  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill={post.is_disliked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{HEART_PATH}</svg>
                </span> <span id="lightboxDislikeCount">{fmt(post.dislikes_count)}</span>
              </button>
              <button type="button" className="icon-button" onClick={() => document.getElementById('lightboxCommentInput')?.focus()}>
                {COMMENT_ICON} <span id="lightboxCommentCount">{fmt(post.comments_count)}</span>
              </button>
              <button type="button" className="icon-button" onClick={() => void downloadProduction(Number(post.id), (message, kind) => toast(message, kind), (denied) => onOpenDownloadAccess(denied), access)}>
                {DOWNLOAD_ICON} Download
              </button>
              <button type="button" className="icon-button" onClick={() => onOpenFlowers(Number(post.id))} title="Send flowers" style={{ color: '#f472b6' }}>
                {FLOWER_ICON} <span id="lightboxFlowersCount">{fmt(post.flowers_count)}</span>
              </button>
              <button type="button" className="icon-button" id="lightboxPhotoFsBtn" onClick={() => void toggleFullscreen()} title="View this photo in full screen">
                {FULLSCREEN_ICON} <span className="asyv-photo-fs-label">Full Screen</span>
              </button>
              <button type="button" className="icon-button" id="lightboxPhotoSlideshowBtn" onClick={playInSlideshow} title="Play this photo in the Slideshow Studio">
                {SLIDES_ICON} Slideshow
              </button>
            </div>
          </div>

          <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <h4 style={{ fontSize: 13, fontWeight: 800, color: 'white', marginBottom: 10 }} id="lightboxCommentsHeading">Comments</h4>
            {user ? (
              <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
                <input
                  type="text"
                  id="lightboxCommentInput"
                  className="form-input"
                  placeholder="Add a comment..."
                  style={{ borderRadius: 'var(--radius-full)' }}
                  value={commentText}
                  onChange={(event) => setCommentText(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') void sendComment(); }}
                />
                <button className="btn-ig-gradient" onClick={() => void sendComment()}>Comment</button>
              </div>
            ) : (
              <div style={{ color: 'var(--text-dim)', fontSize: 12, marginBottom: 14 }}>Sign in to add a comment.</div>
            )}
            <div id="lightboxCommentsList">
              <CommentList postId={Number(post.id)} comments={comments.comments} emptyText="No comments yet." failureText="Comments could not be loaded right now." failed={comments.failed} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
