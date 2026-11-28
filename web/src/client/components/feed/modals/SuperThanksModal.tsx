'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { apiForm } from '../../../api';
import { useApp } from '../../../AppContext';
import { serverError } from './helpers';

export function SuperThanksModal({
  open,
  postId,
  onClose,
}: {
  open: boolean;
  postId: number;
  onClose: () => void;
}) {
  const { user, toast } = useApp();
  const [message, setMessage] = useState('Thanks for creating this inspiring production!');
  const [sending, setSending] = useState(false);

  const submit = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    if (!user) {
      toast('Please sign in to send appreciation.', 'error');
      return;
    }
    setSending(true);
    const form = new FormData();
    form.append('post_id', String(postId));
    form.append('message', message);
    try {
      const result = await apiForm<{ message?: string }>('send_super_thanks', form);
      toast(String(result.message || 'Appreciation sent!'), 'success');
      onClose();
    } catch (error) {
      toast(serverError(error, 'Failed to send appreciation.'), 'error');
    } finally {
      setSending(false);
    }
  }, [message, onClose, postId, sending, toast, user]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" id="modalSuperThanks" onClick={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="modal-dialog">
        <div className="modal-header-bar">
          <span style={{ fontSize: 14, fontWeight: 800, color: '#fbbf24' }}>Send Appreciation</span>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
        </div>
        <form onSubmit={(event) => void submit(event)} style={{ padding: 24 }}>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
            Send a thank-you note to the creator. This local demo does not process payments.
          </p>
          <div className="form-group">
            <label className="form-label">Appreciation Message</label>
            <input
              type="text"
              id="stMessageInput"
              className="form-input"
              value={message}
              required
              onChange={(event) => setMessage(event.target.value)}
            />
          </div>
          <button type="submit" className="btn-ig-gradient" disabled={sending || !user} style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}>
            Send Appreciation
          </button>
        </form>
      </div>
    </div>
  );
}
