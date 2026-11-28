'use client';

import React from 'react';
import { api, errorMessage } from '../../api';
import { useApp } from '../../AppContext';

interface NotificationRow {
  id: number;
  title: string;
  message: string;
  link?: string | null;
  is_read?: boolean | number;
  created_at?: string;
}

const BELL_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
  </svg>
);

/** Real notification bell: exact dropdown IDs and 10-second polling from index.php. */
export function Notifications({ onOpenPost }: { onOpenPost: (postId: number) => void }) {
  const { user, toast } = useApp();
  const [open, setOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<NotificationRow[]>([]);
  const [unread, setUnread] = React.useState(0);

  const load = React.useCallback(async () => {
    try {
      const result = await api<{ notifications?: NotificationRow[]; unread_count?: number }>('get_notifications');
      const rows = result.notifications ?? [];
      setNotifications(rows);
      setUnread(Number(result.unread_count ?? rows.filter((row) => !row.is_read).length));
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 10_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const markAll = async () => {
    try {
      await api('mark_notifications_read');
      await load();
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };

  const followLink = (link: string) => {
    setOpen(false);
    const match = String(link).match(/[?&]post=(\d+)/);
    if (match) {
      onOpenPost(Number(match[1]));
      return;
    }
    if (!link) return;
    // Legacy links point at index.php; the React equivalent is the home route.
    const normalized = /^(?:index\.php)?\??/.test(link) ? link.replace(/^index\.php/, '/') : link;
    window.location.href = normalized.startsWith('/') ? normalized : `/${normalized}`;
  };

  return (
    <div style={{ position: 'relative' }}>
      <button className="icon-button" id="notifBellButton" onClick={() => setOpen((value) => !value)} title="Notifications">
        <span>{BELL_ICON}</span>
        <span className="notif-count-badge" id="notifCountBadge" style={{ display: unread > 0 ? 'flex' : 'none' }}>
          {unread}
        </span>
      </button>
      <div
        id="notificationsDropdown"
        style={{
          display: open ? 'block' : 'none',
          position: 'absolute',
          top: 48,
          right: 0,
          width: 360,
          maxHeight: 440,
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-lg)',
          zIndex: 500,
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-sidebar)' }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: 'white' }}>Notifications</span>
          <button onClick={() => void markAll()} style={{ background: 'none', border: 'none', color: 'var(--ig-pink)', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
            Mark all as read
          </button>
        </div>
        <div id="notifDropdownList" style={{ overflowY: 'auto', maxHeight: 380 }}>
          {notifications.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-dim)', fontSize: 12 }}>
              {user ? 'No notifications.' : 'Sign in to see notifications.'}
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                onClick={() => followLink(item.link ?? '')}
                style={{
                  padding: '12px 16px',
                  borderBottom: '1px solid rgba(255,255,255,0.04)',
                  background: item.is_read ? 'transparent' : 'rgba(204, 35, 102, 0.08)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 800, color: 'white' }}>{item.title}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{item.message}</div>
                <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 4 }}>{item.created_at}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
