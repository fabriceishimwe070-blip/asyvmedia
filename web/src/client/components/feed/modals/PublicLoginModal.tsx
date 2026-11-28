'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { apiForm } from '../../../api';
import { useApp } from '../../../AppContext';
import { serverError } from './helpers';

export function PublicLoginModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { refreshUser, toast } = useApp();
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    const form = new FormData();
    form.append('name', name);
    try {
      const result = await apiForm<{ success?: boolean }>('public_login', form);
      if (!result.success) throw new Error('Sign in failed');
      await refreshUser();
      onClose();
      window.location.reload();
    } catch (error) {
      toast(serverError(error, 'Sign in failed'), 'error');
    } finally {
      setSubmitting(false);
    }
  }, [name, onClose, refreshUser, submitting, toast]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" id="modalPublicLogin" onClick={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="modal-dialog">
        <div className="modal-header-bar">
          <span style={{ fontSize: 14, fontWeight: 800, color: 'white' }}>Viewer Fast Sign-in</span>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
        </div>
        <form onSubmit={(event) => void submit(event)} style={{ padding: 20 }}>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
            Public viewers only need their name to like, comment, and save productions. No password required!
          </p>
          <div className="form-group">
            <label className="form-label">Your Name</label>
            <input
              type="text"
              id="publicLoginName"
              className="form-input"
              placeholder="e.g. Alex Rivera"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <button type="submit" className="btn-ig-gradient" disabled={submitting} style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}>
            Start Exploring
          </button>
        </form>
      </div>
    </div>
  );
}
