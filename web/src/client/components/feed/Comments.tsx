'use client';

import React from 'react';
import { apiGet, errorMessage } from '../../api';
import { useApp } from '../../AppContext';
import { onImageError } from './helpers';
import type { FeedComment } from './types';

export function CommentList({
  postId,
  comments,
  emptyText,
  failureText,
  failed = false,
}: {
  postId: number;
  comments: FeedComment[] | null;
  emptyText: string;
  failureText?: string;
  failed?: boolean;
}) {
  if (comments === null) {
    return <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>Loading comments...</div>;
  }
  if (comments.length === 0) {
    return <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>{failed ? (failureText ?? emptyText) : emptyText}</div>;
  }
  return (
    <div data-post-id={postId}>
      {comments.map((comment) => (
        <div key={comment.id} style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
          <img
            src={comment.author_avatar ?? comment.user_avatar ?? ''}
            className="story-avatar"
            style={{ width: 32, height: 32 }}
            alt=""
            onError={onImageError}
          />
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'white' }}>
              {comment.author_name ?? comment.user_name ?? 'Member'}
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>{comment.comment_text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function useComments(postId: number | null, emptyText: string, failureText?: string) {
  const { toast } = useApp();
  const [comments, setComments] = React.useState<FeedComment[] | null>(null);
  const [failed, setFailed] = React.useState(false);

  const load = React.useCallback(async () => {
    if (!postId) return;
    setComments(null);
    setFailed(false);
    try {
      const result = await apiGet<{ comments?: FeedComment[] }>('get_comments', { post_id: postId });
      setComments(result.comments ?? []);
    } catch (error) {
      setComments([]);
      setFailed(true);
      toast(errorMessage(error), 'error');
      void failureText;
    }
  }, [postId, toast, failureText]);

  React.useEffect(() => {
    void load();
  }, [load]);

  return { comments, failed, setComments, reload: load, list: (id: number) => (
    <CommentList postId={id} comments={comments} emptyText={emptyText} failureText={failureText} failed={failed} />
  ) };
}
