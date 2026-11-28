'use client';

import Link from 'next/link';
import { useApp } from '../AppContext';
import { api, errorMessage } from '../api';
import { ThemeSelector } from './ThemeSelector';

const SEARCH_ICON = <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>;
const LIVE_ICON = <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2" /><path d="M16.24 7.76a6 6 0 0 1 0 8.49" /><path d="M7.76 16.24a6 6 0 0 1 0-8.49" /><path d="M4.93 4.93a10 10 0 0 0 0 14.14" /><path d="M19.07 4.93a10 10 0 0 0 0 14.14" /></svg>;
const CHAT_ICON = <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg>;
const BELL_ICON = <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>;

export function Header({
  onToggleSidebar,
  onSearch,
  onSearchInput,
  onOpenChat,
  onOpenPublicLogin,
  notifications,
}: {
  onToggleSidebar?: () => void;
  onSearch?: (query: string) => void;
  onSearchInput?: (query: string) => void;
  onOpenChat?: () => void;
  onOpenPublicLogin?: () => void;
  notifications?: React.ReactNode;
}) {
  const { user, setUser, toast, unreadMessages } = useApp();

  const logout = async () => {
    try {
      await api('logout');
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
    setUser(null);
    window.ASYV_LOGGED_IN = false;
    window.ASYV_ROLE = 'guest';
    window.location.href = '/';
  };

  const isMember = user?.role === 'member' || user?.role === 'admin';

  return (
    <header className="yt-header">
      <div className="header-left">
        <button className="menu-toggle-btn" onClick={onToggleSidebar} title="Toggle Navigation">☰</button>
        <Link href="/" className="brand-badge">
          <div className="brand-logo-icon">A</div>
          <div>
            <span className="brand-title">ASYVMEDIA</span>
            <span className="brand-region-tag">STUDIO</span>
          </div>
        </Link>
      </div>

      <div className="header-center">
        <form
          id="globalSearchForm"
          className="yt-search-form"
          onSubmit={(event) => {
            event.preventDefault();
            const input = document.getElementById('globalSearchInput') as HTMLInputElement | null;
            onSearch?.(input?.value ?? '');
          }}
        >
          <input
            type="text"
            id="globalSearchInput"
            className="yt-search-input"
            placeholder="Search cinema titles, creators, tags (#drone, #street)..."
            autoComplete="off"
            onChange={(event) => onSearchInput?.(event.target.value)}
          />
          <button type="submit" className="yt-search-btn" title="Search">{SEARCH_ICON}</button>
        </form>
      </div>

      <div className="header-right">
        <ThemeSelector loggedIn={Boolean(user)} />
        <Link href="/live" className="icon-button" style={{ color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)' }}>
          <span>{LIVE_ICON}</span><span>Live</span>
        </Link>
        {isMember && (
          <button className="icon-button" onClick={onOpenChat} title="Direct Member Messaging" style={{ position: 'relative' }}>
            <span>{CHAT_ICON}</span>
            <span className="desktop-only">Chat</span>
            {unreadMessages > 0 && <span className="unread-bubble-badge" id="navChatUnreadBadge">{unreadMessages}</span>}
          </button>
        )}
        {notifications ?? (
          <div style={{ position: 'relative' }}>
            <button className="icon-button" id="notifBellButton" title="Notifications"><span>{BELL_ICON}</span></button>
          </div>
        )}
        <div id="headerUserSection">
          {user ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <img src={user.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200'} className="story-avatar" style={{ width: 32, height: 32 }} alt="Avatar" title={user.name} />
              <button className="icon-button" onClick={() => void logout()} style={{ padding: '6px 10px', fontSize: 11 }}>Sign Out</button>
            </div>
          ) : onOpenPublicLogin ? (
            <button className="icon-button" onClick={onOpenPublicLogin}>Sign In</button>
          ) : (
            <Link href="/login" className="icon-button">Sign In</Link>
          )}
        </div>
      </div>
    </header>
  );
}
