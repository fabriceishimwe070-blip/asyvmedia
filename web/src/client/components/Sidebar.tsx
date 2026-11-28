'use client';

import Link from 'next/link';
import { useApp } from '../AppContext';

const NAV_ICON = {
  home: '❖',
  shorts: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2" /><path d="M12 18h.01" /></svg>,
  long: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" /></svg>,
  image: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>,
  live: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2" /><path d="M16.24 7.76a6 6 0 0 1 0 8.49" /><path d="M7.76 16.24a6 6 0 0 1 0-8.49" /><path d="M4.93 4.93a10 10 0 0 0 0 14.14" /><path d="M19.07 4.93a10 10 0 0 0 0 14.14" /></svg>,
  subs: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>,
  history: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>,
  later: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>,
  chat: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg>,
  slides: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 3h20" /><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3" /><path d="m7 21 5-5 5 5" /></svg>,
  studio: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" /></svg>,
  admin: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>,
  login: <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>,
};

export type FeedView = 'all' | 'short_video' | 'long_video' | 'image' | 'subscriptions' | 'history' | 'watch_later';

export function Sidebar({
  collapsed,
  drawerOpen,
  view,
  onView,
  onToggle,
  onOpenChat,
  onOpenSlideshow,
}: {
  collapsed: boolean;
  drawerOpen: boolean;
  view: FeedView;
  onView: (view: FeedView) => void;
  onToggle: () => void;
  onOpenChat: () => void;
  onOpenSlideshow: () => void;
}) {
  const { user, unreadMessages } = useApp();
  const isMember = user?.role === 'member' || user?.role === 'admin';

  const item = (key: FeedView, icon: React.ReactNode, label: string) => (
    <button className={`sidebar-nav-item${view === key ? ' active' : ''}`} data-view={key} onClick={() => onView(key)}>
      <span className="nav-icon">{icon}</span><span>{label}</span>
    </button>
  );

  return (
    <>
      <div id="sidebarScrim" className={drawerOpen ? 'show' : ''} onClick={onToggle} />
      <aside className={`yt-sidebar${collapsed ? ' collapsed' : ''}${drawerOpen ? ' drawer-open' : ''}`} id="appSidebar">
        <div className="yt-drawer-head">
          <button className="menu-toggle-btn" onClick={onToggle} title="Close menu">☰</button>
          <Link href="/" className="brand-badge"><div className="brand-logo-icon">A</div><span className="brand-title">ASYVMEDIA</span></Link>
        </div>
        {item('all', NAV_ICON.home, 'Home')}
        {item('short_video', NAV_ICON.shorts, 'Shorts')}
        {item('long_video', NAV_ICON.long, 'Long Videos')}
        {item('image', NAV_ICON.image, 'Photography')}
        <Link href="/live" className="sidebar-nav-item" style={{ color: '#f87171', textDecoration: 'none' }}>
          <span className="nav-icon">{NAV_ICON.live}</span><span>Live Streams</span>
        </Link>
        <div className="sidebar-divider" />
        <div className="sidebar-section-title">Library</div>
        {isMember && item('subscriptions', NAV_ICON.subs, 'Subscriptions')}
        {item('history', NAV_ICON.history, 'Watch History')}
        {item('watch_later', NAV_ICON.later, 'Watch Later')}
        <div className="sidebar-divider" />
        <div className="sidebar-section-title">Portals & Studio</div>
        {isMember && (
          <button className="sidebar-nav-item" onClick={onOpenChat}>
            <span className="nav-icon">{NAV_ICON.chat}</span><span>Member Chat</span>
            {unreadMessages > 0 && <span className="unread-bubble-badge" id="sidebarChatUnreadBadge" style={{ marginLeft: 'auto' }}>{unreadMessages}</span>}
          </button>
        )}
        <button className="sidebar-nav-item" onClick={onOpenSlideshow}>
          <span className="nav-icon">{NAV_ICON.slides}</span><span>Slideshow Studio</span>
        </button>
        {isMember && (
          <Link href="/studio" className="sidebar-nav-item" style={{ color: '#f43f5e', textDecoration: 'none' }}>
            <span className="nav-icon">{NAV_ICON.studio}</span><span>Creator Studio</span>
          </Link>
        )}
        {user?.role === 'admin' ? (
          <Link href="/admin" className="sidebar-nav-item" style={{ color: '#fda4af', textDecoration: 'none' }}>
            <span className="nav-icon">{NAV_ICON.admin}</span><span>Admin Center</span>
          </Link>
        ) : (
          <Link href="/login" className="sidebar-nav-item" style={{ textDecoration: 'none' }}>
            <span className="nav-icon">{NAV_ICON.login}</span><span>Role Sign-In</span>
          </Link>
        )}
      </aside>
    </>
  );
}
