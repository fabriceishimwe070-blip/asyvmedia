'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiCallError, apiForm } from '../../../api';
import { useApp } from '../../../AppContext';
import { serverError } from './helpers';

interface AccessRequest {
  requested_at?: unknown;
  subscriber_name?: unknown;
  subscriber_email?: unknown;
}

function text(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

export function DownloadAccessModal({
  open,
  access,
  onClose,
}: {
  open: boolean;
  access: Record<string, unknown> | null;
  onClose: () => void;
}) {
  const { user, toast } = useApp();
  const initialStatus = text(access?.status) || 'none';
  const initialReason = text(access?.reason);
  const initialRequest = access?.request && typeof access.request === 'object'
    ? access.request as AccessRequest
    : null;

  const [status, setStatus] = useState(initialStatus);
  const [reason, setReason] = useState(initialReason);
  const [request, setRequest] = useState<AccessRequest | null>(initialRequest);
  const [name, setName] = useState(text(user?.name) || text(initialRequest?.subscriber_name));
  const [email, setEmail] = useState(text(user?.email) || text(initialRequest?.subscriber_email));
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStatus(text(access?.status) || 'none');
    setReason(text(access?.reason));
    const nextRequest = access?.request && typeof access.request === 'object'
      ? access.request as AccessRequest
      : null;
    setRequest(nextRequest);
    setName(text(user?.name) || text(nextRequest?.subscriber_name));
    setEmail(text(user?.email) || text(nextRequest?.subscriber_email));
  }, [access, open, user?.email, user?.name]);

  const signedOut = status === 'signed_out' || /sign in/i.test(reason);
  const hideForm = signedOut || status === 'pending' || status === 'accepted' || status === 'admin';

  const submit = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !trimmedEmail) {
      toast('Your name and email are both required so the admin can reply.', 'error');
      return;
    }
    setSending(true);
    const form = new FormData();
    form.append('name', trimmedName);
    form.append('email', trimmedEmail);
    try {
      const result = await apiForm<{ message?: string }>('request_download_access', form);
      const message = String(result.message || 'Download access request sent.');
      setStatus('pending');
      setReason(message);
      setRequest({
        requested_at: new Date().toISOString(),
        subscriber_name: trimmedName,
        subscriber_email: trimmedEmail,
      });
    } catch (error) {
      if (error instanceof ApiCallError && error.status === 0) {
        toast('The request could not be sent right now.', 'error');
      } else {
        toast(serverError(error, 'The request could not be sent.'), 'error');
      }
    } finally {
      setSending(false);
    }
  }, [email, name, sending, toast]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" id="modalDownloadAccess" style={{ zIndex: 1300 }} onClick={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="modal-dialog">
        <div className="modal-header-bar">
          <span style={{ fontSize: 14, fontWeight: 800, color: '#38bdf8' }}>
            <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <path d="m7 10 5 5 5-5" />
              <path d="M12 15V3" />
            </svg> Download Access
          </span>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
        </div>
        <div style={{ padding: '22px 24px' }}>
          <p id="dlAccessExplain" style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: 14, display: status === 'none' && !signedOut ? 'block' : 'none' }}>
            Downloads are opened only for viewers who subscribed to the admin account and were approved by an administrator.
            Give your name and email so the admin can read your request and answer you.
          </p>
          <div id="dlAccessStatus">
            {reason ? (
              <div className={`asyv-note-box${status === 'accepted' ? '' : ' warn'}`}>{reason}</div>
            ) : null}
            {status === 'pending' && request ? (
              <div className="asyv-note-box">
                Requested on {text(request.requested_at).slice(0, 16)} as {text(request.subscriber_name)} ({text(request.subscriber_email)}). You will be notified as soon as an administrator answers.
              </div>
            ) : null}
          </div>
          <form id="dlAccessForm" onSubmit={(event) => void submit(event)} style={{ display: hideForm ? 'none' : 'block' }}>
            <div className="form-group">
              <label className="form-label">Your full name</label>
              <input type="text" id="dlAccessName" className="form-input" maxLength={100} required value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Email the admin will answer to</label>
              <input type="email" id="dlAccessEmail" className="form-input" maxLength={160} required value={email} onChange={(event) => setEmail(event.target.value)} />
            </div>
            <button type="submit" className="btn-ig-gradient" id="dlAccessSubmit" disabled={sending} style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>
              {sending ? 'Sending...' : 'Send Request to Admin'}
            </button>
          </form>
          <div id="dlAccessSignIn" style={{ display: signedOut ? 'block' : 'none', marginTop: 10, textAlign: 'center' }}>
            <a href="/login" className="btn-ig-gradient" style={{ display: 'inline-flex', padding: '8px 20px', fontSize: 12, textDecoration: 'none' }}>Sign In to continue</a>
          </div>
        </div>
      </div>
    </div>
  );
}
