'use client';

import React from 'react';
import { api, apiGet, errorMessage } from '../../api';
import { useApp } from '../../AppContext';
import { CommentList, useComments } from './Comments';
import { downloadProduction, fmt, onImageError, shareUrl, timeAgoLabel } from './helpers';
import type { DownloadAccess, FeedPost, PostDetails } from './types';

const HEART_PATH = <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />;
const DOWNLOAD_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></svg>
);
const AUTOPLAY_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="5 4 15 12 5 20 5 4" /><line x1="19" x2="19" y1="5" y2="19" /></svg>
);
const FLOWER_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2.5" /><circle cx="12" cy="6.5" r="3" /><circle cx="12" cy="17.5" r="3" /><circle cx="6.5" cy="12" r="3" /><circle cx="17.5" cy="12" r="3" /></svg>
);
const SHARE_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><path d="m16 6-4-4-4 4" /><path d="M12 2v13" /></svg>
);

export function VideoTheater({
  postId,
  onClose,
  onSwitch,
  onPostUpdated,
  onOpenFlowers,
  onOpenSuperThanks,
  onOpenDownloadAccess,
  onOverlayChange,
}: {
  postId: number;
  onClose: () => void;
  onSwitch: (postId: number) => void;
  onPostUpdated?: (post: FeedPost) => void;
  onOpenFlowers: (postId: number) => void;
  onOpenSuperThanks: (postId: number) => void;
  onOpenDownloadAccess: (access?: DownloadAccess | null) => void;
  onOverlayChange: (open: boolean) => void;
}) {
  const { toast, user } = useApp();
  const [details, setDetails] = React.useState<PostDetails | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [autoplay, setAutoplay] = React.useState(true);
  const [commentText, setCommentText] = React.useState('');
  const videoRef = React.useRef<HTMLVideoElement>(null);
  // Async toggles can resolve in any order; keep the latest post outside React
  // state so a second patch never overwrites the first one with stale data.
  const postRef = React.useRef<FeedPost | null>(null);
  const comments = useComments(details?.post?.id ?? null, 'No comments yet.', 'Comments could not be loaded right now.');

  React.useEffect(() => {
    onOverlayChange(true);
    return () => onOverlayChange(false);
  }, [onOverlayChange]);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const result = await apiGet<PostDetails>('get_post_details', { id: postId });
        if (cancelled) return;
        setDetails(result);
        postRef.current = result.post;
        void api('record_view', { post_id: postId, seconds_watched: 30 }).catch(() => undefined);
        window.setTimeout(() => void videoRef.current?.play().catch(() => undefined), 0);
      } catch (error) {
        if (!cancelled) toast(errorMessage(error), 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [postId, toast]);

  React.useEffect(() => {
    if (details?.post) postRef.current = details.post;
  }, [details?.post]);

  const post = details?.post;
  const related = (details?.related ?? []).filter(
    (item) => ['long_video', 'short_video', 'live_replay'].includes(item.media_type) && Number(item.id) !== Number(postId),
  );

  const applyPatch = (patch: Partial<FeedPost>) => {
    const base = postRef.current;
    if (!base) return;
    const updated = { ...base, ...patch };
    postRef.current = updated;
    setDetails((current) => (current ? { ...current, post: updated } : current));
    onPostUpdated?.(updated);
  };

  const toggleLike = async () => {
    if (!post) return;
    try {
      const result = await api<{ is_liked: boolean; likes_count: number; dislikes_count: number }>('toggle_like', { post_id: post.id });
      applyPatch({ is_liked: result.is_liked, is_disliked: false, likes_count: result.likes_count, dislikes_count: result.dislikes_count });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const isOwnPost = Boolean(user && post && Number(user.id) === Number(post.user_id));

  const toggleSubscribe = async () => {
    if (!post || !user || isOwnPost) return;
    try {
      const result = await api<{ is_subscribed: boolean; subscribers_count: number }>('toggle_subscribe', { creator_id: post.user_id });
      applyPatch({ is_subscribed: result.is_subscribed, creator_subscribers_count: result.subscribers_count });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const toggleFollow = async () => {
    if (!post || !user || isOwnPost) return;
    try {
      const result = await api<{ is_following: boolean; followers_count: number }>('toggle_follow', { following_id: post.user_id });
      applyPatch({ is_following: result.is_following, creator_followers_count: result.followers_count });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const toggleWatchLater = async () => {
    if (!post) return;
    try {
      const result = await api<{ is_saved: boolean }>('toggle_watch_later', { post_id: post.id });
      applyPatch({ is_watch_later: result.is_saved });
      toast(result.is_saved ? 'Saved to Watch Later.' : 'Removed from Watch Later.', 'success');
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const submitComment = async () => {
    if (!post || !commentText.trim()) return;
    try {
      await api('add_comment', { post_id: post.id, comment_text: commentText.trim() });
      setCommentText('');
      await comments.reload();
      applyPatch({ comments_count: Number(post.comments_count ?? 0) + 1 });
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const close = () => {
    videoRef.current?.pause();
    if (videoRef.current) videoRef.current.src = '';
    onClose();
  };

  return (
    <div className="theater-modal-wrapper" id="videoTheaterModal" style={{ display: 'flex' }}>
      <div className="theater-main-stage">
        <div className="theater-video-column">
          <div className="theater-player-frame">
            <video ref={videoRef} id="theaterPlayerVideo" controls autoPlay playsInline style={{ width: '100%', height: '100%', objectFit: 'contain' }} src={post?.media_url || undefined} onEnded={() => {
              if (autoplay && related.length) onSwitch(Number(related[0].id));
            }} />
            <div className="asyv-player-toolbar">
              <button type="button" className="asyv-tool-chip" id="theaterDownloadChip" onClick={() => void downloadProduction(
                Number(postId),
                (message, kind) => toast(message, kind),
                (access) => onOpenDownloadAccess(access),
                details?.download,
              )} title="Download this production">
                {DOWNLOAD_ICON}<span>Download</span>
              </button>
              <button type="button" className={`asyv-tool-chip${autoplay ? ' active' : ''}`} id="theaterAutoplayChip" onClick={() => setAutoplay((value) => !value)} title="Autoplay the next related production">
                {AUTOPLAY_ICON}<span>Autoplay</span>
              </button>
            </div>
          </div>

          <div className="theater-info-pane">
            <h1 style={{ fontSize: 20, fontWeight: 800, color: 'white', marginBottom: 8 }} id="theaterVideoTitle">{loading ? 'Loading…' : post?.title ?? 'Title'}</h1>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 14, borderBottom: '1px solid var(--border)', flexWrap: 'wrap', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <img id="theaterCreatorAvatar" src={post?.creator_avatar || undefined} className="story-avatar" style={{ width: 44, height: 44 }} alt="Avatar" onError={onImageError} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: 'white' }} id="theaterCreatorName">{post?.creator_name ?? 'Creator Name'}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-dim)' }} id="theaterCreatorSubs">{fmt(post?.creator_subscribers_count)} subscribers</div>
                  <div style={{ fontSize: 11, color: 'var(--text-dim)' }} id="theaterCreatorFollowers">{fmt(post?.creator_followers_count)} followers</div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginLeft: 10 }}>
                  <button id="theaterSubscribeBtn" className={`btn-ig-gradient${post?.is_subscribed ? ' subscribed-state' : ''}`} onClick={() => void toggleSubscribe()} disabled={!user || isOwnPost} style={{ padding: '6px 16px', fontSize: 12 }}>
                    {post?.is_subscribed ? 'Subscribed' : 'Subscribe'}
                  </button>
                  <button id="theaterFollowBtn" className="icon-button" onClick={() => void toggleFollow()} disabled={!user || isOwnPost} style={{ padding: '5px 16px', fontSize: 12, color: post?.is_following ? '#38bdf8' : '' }}>
                    {post?.is_following ? 'Following' : 'Follow'}
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button className={`icon-button${post?.is_liked ? ' liked-state' : ''}`} id="theaterLikeBtn" onClick={() => void toggleLike()}>
                  <span id="theaterLikeIcon" style={{ display: 'inline-flex', color: post?.is_liked ? 'var(--ig-pink)' : undefined }}>
                    <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill={post?.is_liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{HEART_PATH}</svg>
                  </span>{' '}<span id="theaterLikeCount">{fmt(post?.likes_count)}</span>
                </button>
                <button className="icon-button" id="theaterFlowersBtn" onClick={() => post && onOpenFlowers(Number(post.id))} style={{ color: '#f472b6' }}>
                  {FLOWER_ICON} <span id="theaterFlowersCount">{fmt(post?.flowers_count)}</span>
                </button>
                <button className={`icon-button${post?.is_watch_later ? ' liked-state' : ''}`} id="theaterWatchLaterBtn" onClick={() => void toggleWatchLater()}>
                  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg> Watch Later
                </button>
                <button className="icon-button" onClick={() => post && onOpenSuperThanks(Number(post.id))} style={{ color: '#fbbf24' }}>
                  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{HEART_PATH}</svg> Appreciate
                </button>
                <button className="icon-button" onClick={() => {
                  if (!post) return;
                  shareUrl(`${window.location.origin}${window.location.pathname}?post=${post.id}`, post.title, 'Link copied to clipboard!', (message) => toast(message, 'success'));
                }}>
                  {SHARE_ICON} Share
                </button>
                <button className="icon-button" onClick={close} style={{ background: '#ef4444', color: 'white', border: 'none' }}>✕ Close</button>
              </div>
            </div>

            <div style={{ background: 'var(--bg-card)', borderRadius: 'var(--radius-md)', padding: 16, margin: '16px 0', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'white', marginBottom: 6 }} id="theaterVideoViews">{fmt(post?.views)} views • Category: {post?.category}</div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 6 }} id="theaterVideoDate">{timeAgoLabel(post?.created_at) ? `Uploaded ${timeAgoLabel(post?.created_at)}` : ''}</div>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }} id="theaterVideoDesc">{post?.description || 'No equipment details provided.'}</p>
            </div>

            <div style={{ marginTop: 24 }}>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: 'white', marginBottom: 16 }} id="theaterCommentsCount">{fmt(post?.comments_count)} Comments</h3>
              {user ? (
                <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
                  <input
                    type="text"
                    id="theaterCommentInput"
                    className="form-input"
                    placeholder="Add a public comment..."
                    style={{ borderRadius: 'var(--radius-full)' }}
                    value={commentText}
                    onChange={(event) => setCommentText(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter') void submitComment(); }}
                  />
                  <button className="btn-ig-gradient" onClick={() => void submitComment()}>Comment</button>
                </div>
              ) : (
                <div style={{ marginBottom: 18, color: 'var(--text-dim)', fontSize: 12 }}>Sign in to add a public comment.</div>
              )}
              <div id="theaterCommentsList">
                {post && <CommentList postId={Number(post.id)} comments={comments.comments} emptyText="No comments yet." failureText="Comments could not be loaded right now." failed={comments.failed} />}
              </div>
            </div>
          </div>
        </div>

        <div className="theater-sidebar-column">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h3 style={{ fontSize: 15, fontWeight: 800, color: 'white' }}>Related Productions</h3>
            <label style={{ fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>
              <input type="checkbox" id="theaterAutoplayToggle" checked={autoplay} onChange={(event) => setAutoplay(event.target.checked)} /> Autoplay next
            </label>
          </div>
          <div id="theaterRelatedSidebar" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {related.length === 0 ? (
              <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>No related productions yet.</div>
            ) : (
              related.map((item) => (
                <div key={item.id} className="theater-related-card" onClick={() => onSwitch(Number(item.id))}>
                  <video className="theater-related-thumb" src={item.media_url} autoPlay muted loop playsInline preload="metadata" />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'white', lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{item.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{item.creator_name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{fmt(item.views)} views</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
