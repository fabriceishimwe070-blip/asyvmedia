'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiForm } from '../../../api';
import { useApp } from '../../../AppContext';
import { serverError } from './helpers';

const QUANTITIES = [
  { value: '1', label: '1 Flower' },
  { value: '3', label: '3 Flowers' },
  { value: '5', label: '5 Flowers' },
  { value: '10', label: '10 Flowers' },
  { value: '25', label: '25 Flowers' },
];

export interface FlowersTarget {
  type: 'theater' | 'shorts' | 'lightbox' | 'live';
  postId: number;
}

export function FlowersModal({
  open,
  target,
  onClose,
  onSent,
}: {
  open: boolean;
  target: FlowersTarget | null;
  onClose: () => void;
  onSent?: (count: number) => void;
}) {
  const { toast } = useApp();
  const [quantity, setQuantity] = useState('1');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open) {
      setQuantity('1');
      setMessage('');
    }
  }, [open, target]);

  const submit = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target || sending) return;
    setSending(true);
    const form = new FormData();
    form.append('post_id', String(target.postId));
    form.append('quantity', quantity);
    form.append('message', message.trim());
    try {
      const result = await apiForm<{ message?: string; flowers_count?: number }>('send_flowers', form);
      toast(String(result.message || 'Flowers sent!'), 'success');
      onSent?.(Number(result.flowers_count ?? Number(quantity)));
      onClose();
    } catch (error) {
      toast(serverError(error, 'Please sign in to send flowers.'), 'error');
    } finally {
      setSending(false);
    }
  }, [message, onClose, onSent, quantity, sending, target, toast]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" id="modalFlowers" style={{ zIndex: 1200 }} onClick={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="modal-dialog">
        <div className="modal-header-bar">
          <span style={{ fontSize: 14, fontWeight: 800, color: '#f472b6' }}>Send Flowers to the Creator</span>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}>✕</button>
        </div>
        <form onSubmit={(event) => void submit(event)} style={{ padding: 24 }}>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
            Flowers are a free appreciation gift to encourage the creator. No payment is involved.
          </p>
          <div className="form-group">
            <label className="form-label">How many flowers?</label>
            <select id="flowerQtySelect" className="form-select" value={quantity} onChange={(event) => setQuantity(event.target.value)}>
              {QUANTITIES.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Encouragement Message (optional)</label>
            <input
              type="text"
              id="flowerMsgInput"
              className="form-input"
              maxLength={255}
              placeholder="Beautiful work — keep it coming!"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
          </div>
          <button type="submit" className="btn-ig-gradient" disabled={sending} style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}>
            Send Flowers
          </button>
        </form>
      </div>
    </div>
  );
}
