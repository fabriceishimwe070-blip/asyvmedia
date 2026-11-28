'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, errorMessage } from './api';
import { applyTheme } from './theme';
import type { AppUser, ToastKind } from './types';

interface Toast {
  id: number;
  message: string;
  kind: ToastKind;
}

interface AppContextValue {
  user: AppUser | null;
  setUser: (user: AppUser | null) => void;
  refreshUser: () => Promise<AppUser | null>;
  unreadMessages: number;
  refreshUnread: () => Promise<void>;
  toast: (message: string, kind?: ToastKind) => void;
  notifyUser: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

let toastSequence = 0;

export function AppProvider({ children, initialUser }: { children: ReactNode; initialUser: AppUser | null }) {
  const [user, setUser] = useState<AppUser | null>(initialUser);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = ++toastSequence;
    setToasts((current) => [...current, { id, message, kind }]);
    window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 4200);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const result = await api<{ user: AppUser | null; unread_messages_count?: number }>('get_current_user');
      setUser(result.user ?? null);
      setUnreadMessages(Number(result.unread_messages_count ?? 0));
      window.ASYV_LOGGED_IN = Boolean(result.user);
      window.ASYV_ROLE = result.user?.role ?? 'guest';
      window.ASYV_THEME = {
        ...(window.ASYV_THEME ?? {}),
        server_mode: result.user?.theme_mode ?? '',
        server_accent: result.user?.theme_accent ?? '',
      };
      applyTheme(false);
      return result.user ?? null;
    } catch (error) {
      toast(errorMessage(error), 'error');
      return null;
    }
  }, [toast]);

  const refreshUnread = useCallback(async () => {
    if (!user || (user.role !== 'member' && user.role !== 'admin')) {
      setUnreadMessages(0);
      return;
    }
    try {
      const result = await api<{ unread_count?: number }>('get_unread_message_count');
      setUnreadMessages(Number(result.unread_count ?? 0));
    } catch {
      // Keep the last known count.
    }
  }, [user]);

  const notifyUser = useCallback(() => {
    toast('Saved successfully.', 'success');
    void refreshUser();
  }, [refreshUser, toast]);

  useEffect(() => {
    void refreshUnread();
    const timer = window.setInterval(() => void refreshUnread(), 20_000);
    return () => window.clearInterval(timer);
  }, [refreshUnread]);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return;
    const listener = () => {
      if (!window.ASYV_THEME?.mode || window.ASYV_THEME.mode === 'system') applyTheme(false);
    };
    media.addEventListener?.('change', listener);
    return () => media.removeEventListener?.('change', listener);
  }, []);

  return (
    <AppContext.Provider value={{ user, setUser, refreshUser, unreadMessages, refreshUnread, toast, notifyUser }}>
      {children}
      <div className="asyv-toast-stack" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={`asyv-toast asyv-toast-${item.kind}`} role="status">
            {item.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
