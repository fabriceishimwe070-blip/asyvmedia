'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, apiGet } from '../../../api';
import { BellIcon } from './Icons';

interface NotificationItem {
  id: number;
  title?: string;
  message?: string;
  created_at?: string;
  is_read?: boolean;
  link?: string | null;
}

interface ToastItem {
  id: number;
  title: string;
  message: string;
  leaving: boolean;
}

let toastSequence = 0;

export function NotificationsMenu({
  open,
  onToggle,
  onOpenPost,
}: {
  open: boolean;
  onToggle: () => void;
  onOpenPost: (id: number) => void;
}) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const lastIdRef = useRef<number | null>(null);
  const toastTimersRef = useRef<Map<number, number[]>>(new Map());

  const loadNotifications = useCallback(async () => {
    try {
      const data = await apiGet<{ notifications?: NotificationItem[]; unread_count?: number }>('get_notifications');
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      setUnreadCount(Number(data.unread_count ?? 0));
    } catch {
      setNotifications([]);
      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  }, []);

  const clearToastTimers = useCallback((id: number) => {
    toastTimersRef.current.get(id)?.forEach((timer) => window.clearTimeout(timer));
    toastTimersRef.current.delete(id);
  }, []);

  const removeToast = useCallback((id: number) => {
    clearToastTimers(id);
    setToasts((current) => current.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)));
    const timer = window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 250);
    toastTimersRef.current.set(id, [timer]);
  }, [clearToastTimers]);

  const addToast = useCallback((item: NotificationItem) => {
    const id = ++toastSequence;
    setToasts((current) => [...current, {
      id,
      title: String(item.title ?? ''),
      message: String(item.message ?? ''),
      leaving: false,
    }]);
    const timer = window.setTimeout(() => removeToast(id), 7000);
    toastTimersRef.current.set(id, [timer]);
  }, [removeToast]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (open) void loadNotifications();
  }, [loadNotifications, open]);

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const data = await apiGet<{ notifications?: NotificationItem[] }>('get_notifications');
        if (cancelled) return;
        const items = Array.isArray(data.notifications) ? data.notifications : [];
        const maxId = items.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);
        if (lastIdRef.current === null) {
          lastIdRef.current = maxId;
          return;
        }
        const fresh = items
          .filter((item) => Number(item.id) > lastIdRef.current! && !item.is_read)
          .reverse();
        lastIdRef.current = Math.max(lastIdRef.current, maxId);
        fresh.slice(-3).forEach(addToast);
        if (fresh.length) void loadNotifications();
      } catch {
        // Silent polling, matching the legacy behaviour.
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 10000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [addToast, loadNotifications]);

  const removeAllToasts = useCallback(() => {
    toasts.forEach((toast) => {
      clearToastTimers(toast.id);
      const timer = window.setTimeout(() => {
        setToasts((items) => items.filter((item) => item.id !== toast.id));
      }, 250);
      toastTimersRef.current.set(toast.id, [timer]);
    });
    setToasts((current) => current.map((toast) => ({ ...toast, leaving: true })));
  }, [clearToastTimers, toasts]);

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('#notifBellButton, #notificationsDropdown, .notif-toast')) return;
      if (open) onToggle();
      removeAllToasts();
    };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, [onToggle, open, removeAllToasts]);

  useEffect(() => () => {
    toastTimersRef.current.forEach((timers) => timers.forEach((timer) => window.clearTimeout(timer)));
    toastTimersRef.current.clear();
  }, []);

  const closeDropdown = useCallback(() => {
    if (open) onToggle();
  }, [onToggle, open]);

  const openNotificationLink = useCallback((link: string | null | undefined) => {
    closeDropdown();
    if (!link) return;
    const match = String(link).match(/[?&]post=(\d+)/);
    if (match) {
      onOpenPost(Number(match[1]));
      return;
    }
    window.location.href = link;
  }, [closeDropdown, onOpenPost]);

  const markAllRead = useCallback(async () => {
    try {
      await api('mark_notifications_read');
      await loadNotifications();
    } catch {
      // Keep the current list when the server is unreachable.
    }
  }, [loadNotifications]);

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        className="icon-button"
        id="notifBellButton"
        onClick={onToggle}
        title="Notifications"
      >
        <span><BellIcon /></span>
        <span
          className="notif-count-badge"
          id="notifCountBadge"
          style={{ display: unreadCount > 0 ? 'flex' : 'none' }}
        >
          {unreadCount}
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
          <button
            type="button"
            onClick={() => void markAllRead()}
            style={{ background: 'none', border: 'none', color: 'var(--ig-pink)', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
          >
            Mark all as read
          </button>
        </div>
        <div id="notifDropdownList" style={{ overflowY: 'auto', maxHeight: 380 }}>
          {loading ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-dim)', fontSize: 12 }}>Loading notifications...</div>
          ) : notifications.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-dim)', fontSize: 12 }}>No notifications.</div>
          ) : notifications.map((item) => (
            <div
              key={item.id}
              onClick={() => openNotificationLink(item.link)}
              style={{
                padding: '12px 16px',
                borderBottom: '1px solid rgba(255,255,255,0.04)',
                background: item.is_read ? 'transparent' : 'rgba(204, 35, 102, 0.08)',
                cursor: 'pointer',
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter') openNotificationLink(item.link);
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 800, color: 'white' }}>{item.title}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{item.message}</div>
              <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 4 }}>{item.created_at}</div>
            </div>
          ))}
        </div>
      </div>

      <div id="notifToastStack">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`notif-toast${toast.leaving ? ' leaving' : ''}`}
            onClick={() => {
              removeToast(toast.id);
              if (!open) onToggle();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                removeToast(toast.id);
                if (!open) onToggle();
              }
            }}
          >
            <div className="notif-toast-icon"><BellIcon /></div>
            <div className="notif-toast-body">
              <div className="notif-toast-title">{toast.title}</div>
              <div className="notif-toast-msg">{toast.message}</div>
            </div>
            <button
              type="button"
              className="notif-toast-close"
              aria-label="Close"
              onClick={(event) => {
                event.stopPropagation();
                removeToast(toast.id);
              }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
