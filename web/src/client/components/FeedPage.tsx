'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { apiGet, errorMessage } from '../api';
import { useApp } from '../AppContext';
import { Header } from './Header';
import { Sidebar, type FeedView } from './Sidebar';
import { FeedGrid } from './feed/FeedGrid';
import { PhotoLightbox } from './feed/PhotoLightbox';
import { ShortsTheater } from './feed/ShortsTheater';
import { VideoTheater } from './feed/VideoTheater';
import { patchPost } from './feed/helpers';
import { ChatWindow } from './feed/modals/ChatWindow';
import { DownloadAccessModal } from './feed/modals/DownloadAccessModal';
import { FlowersModal, type FlowersTarget } from './feed/modals/FlowersModal';
import { NotificationsMenu } from './feed/modals/NotificationsMenu';
import { PublicLoginModal } from './feed/modals/PublicLoginModal';
import { SuperThanksModal } from './feed/modals/SuperThanksModal';
import { UploadModal } from './feed/modals/UploadModal';
import type { DownloadAccess, FeedPost } from './feed/types';
import { enhanceFeedCards, SlideshowStudio } from './slideshow';
import { refreshShows } from '../slideshow/bridge';

declare global {
  interface Window {
    switchTheaterVideo?: (postId: number) => void;
  }
}

interface LiveBanner {
  id: number;
  title: string;
  creator_name?: string;
}

interface FeedPayload {
  posts?: FeedPost[];
  active_live_stream?: LiveBanner | null;
}

type Dialog = null | 'upload' | 'publicLogin' | 'downloadAccess' | 'flowers' | 'superThanks';

const CATEGORIES = [
  { value: 'All', label: 'All' },
  { value: 'Live Streams', label: 'Live Now' },
  { value: 'Landscape', label: 'Landscape' },
  { value: 'Street', label: 'Street Cinema' },
  { value: 'Nature', label: 'Nature & Wildlife' },
  { value: 'Architectural', label: 'Architectural' },
  { value: 'Cinematic Reel', label: 'Cinematic Reel' },
  { value: 'Commercial', label: 'Commercial' },
];

const LIVE_ICON = (
  <svg className="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2" /><path d="M16.24 7.76a6 6 0 0 1 0 8.49" /><path d="M7.76 16.24a6 6 0 0 1 0-8.49" /><path d="M4.93 4.93a10 10 0 0 0 0 14.14" /><path d="M19.07 4.93a10 10 0 0 0 0 14.14" /></svg>
);

/** The complete feed shell: search, categories, library views and all production viewers. */
export function FeedPage() {
  const router = useRouter();
  const { toast } = useApp();
  const [view, setView] = React.useState<FeedView>('all');
  const [category, setCategory] = React.useState('All');
  const [search, setSearch] = React.useState('');
  const [posts, setPosts] = React.useState<FeedPost[]>([]);
  const [activeLive, setActiveLive] = React.useState<LiveBanner | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [theaterPostId, setTheaterPostId] = React.useState<number | null>(null);
  const [shortsList, setShortsList] = React.useState<FeedPost[] | null>(null);
  const [shortsInitialId, setShortsInitialId] = React.useState<number | null>(null);
  const [photoPost, setPhotoPost] = React.useState<FeedPost | null>(null);
  const [chatOpen, setChatOpen] = React.useState(false);
  const [slideshowOpen, setSlideshowOpen] = React.useState(false);
  const [dialog, setDialog] = React.useState<Dialog>(null);
  const [flowerTarget, setFlowerTarget] = React.useState<FlowersTarget | null>(null);
  const [superThanksTarget, setSuperThanksTarget] = React.useState<number | null>(null);
  const [downloadAccess, setDownloadAccess] = React.useState<DownloadAccess | null>(null);
  const feedRequestId = React.useRef(0);
  const searchTimer = React.useRef<number | null>(null);
  const stateRef = React.useRef({ view, category, search });
  const overlayOpen = Boolean(theaterPostId !== null || shortsList || photoPost);

  React.useEffect(() => {
    stateRef.current = { view, category, search };
  }, [view, category, search]);

  const loadFeed = React.useCallback(async (options: { silent?: boolean; view?: FeedView; category?: string; search?: string } = {}) => {
    const requestId = ++feedRequestId.current;
    const current = stateRef.current;
    const activeView = options.view ?? current.view;
    const activeCategory = options.category ?? current.category;
    const activeSearch = (options.search ?? current.search).trim();
    if (!options.silent) setLoading(true);
    setLoadError(false);
    const params: Record<string, string | number> = { feed: activeView };
    if (activeCategory && activeCategory !== 'All' && activeCategory !== 'Live Streams') params.category = activeCategory;
    if (activeView === 'short_video' || activeView === 'long_video' || activeView === 'image') params.type = activeView;
    if (activeSearch) params.search = activeSearch;
    try {
      const result = await apiGet<FeedPayload>('get_posts', params);
      if (requestId !== feedRequestId.current) return;
      setPosts(Array.isArray(result.posts) ? result.posts : []);
      setActiveLive(result.active_live_stream ?? null);
    } catch (error) {
      if (requestId === feedRequestId.current) {
        setLoadError(true);
        setPosts([]);
        setActiveLive(null);
        toast(errorMessage(error), 'error');
      }
    } finally {
      if (requestId === feedRequestId.current) setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void loadFeed();
  }, [loadFeed, view, category]);

  React.useEffect(() => () => {
    if (searchTimer.current !== null) window.clearTimeout(searchTimer.current);
  }, []);

  React.useEffect(() => {
    if (loading) return;
    void refreshShows().then(() => {
      enhanceFeedCards(document.getElementById('mainContentArea'));
    });
  }, [posts, loading]);

  const handleSearchInput = (value: string) => {
    setSearch(value);
    if (searchTimer.current !== null) window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(() => {
      searchTimer.current = null;
      void loadFeed({ silent: true, search: value });
    }, 250);
  };

  const handleSearch = (value: string) => {
    if (searchTimer.current !== null) window.clearTimeout(searchTimer.current);
    setSearch(value);
    void loadFeed({ search: value });
  };

  const switchView = (next: FeedView) => {
    setView(next);
    setSearch('');
    if (window.matchMedia('(max-width: 900px)').matches) setDrawerOpen(false);
  };

  const filterCategory = (value: string) => {
    if (value === 'Live Streams') {
      router.push('/live');
      return;
    }
    setCategory(value);
    void loadFeed({ category: value });
  };

  const openVideo = React.useCallback((postId: number) => {
    setShortsList(null);
    setShortsInitialId(null);
    setPhotoPost(null);
    setTheaterPostId(Number(postId));
  }, []);

  const openShorts = React.useCallback((post: FeedPost) => {
    setTheaterPostId(null);
    setPhotoPost(null);
    const cached = posts.filter((item) => item.media_type === 'short_video');
    setShortsList(cached.length ? cached : [post]);
    setShortsInitialId(Number(post.id));
  }, [posts]);

  const openPhoto = React.useCallback((post: FeedPost) => {
    setTheaterPostId(null);
    setShortsList(null);
    setShortsInitialId(null);
    setPhotoPost(post);
  }, []);

  const openLinkedPost = React.useCallback(async (postId: number) => {
    try {
      const result = await apiGet<{ post?: FeedPost }>('get_post_details', { id: postId });
      if (!result.post) return;
      if (result.post.media_type === 'short_video') {
        setTheaterPostId(null);
        setPhotoPost(null);
        setShortsList([result.post]);
        setShortsInitialId(Number(result.post.id));
      } else if (result.post.media_type === 'image') {
        openPhoto(result.post);
      } else {
        setShortsList(null);
        setPhotoPost(null);
        setTheaterPostId(Number(result.post.id));
      }
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  }, [openPhoto, toast]);

  React.useEffect(() => {
    const linked = new URLSearchParams(window.location.search).get('post');
    if (linked && /^\d+$/.test(linked)) void openLinkedPost(Number(linked));
  }, [openLinkedPost]);

  React.useEffect(() => {
    window.loadFeed = () => void loadFeed();
    window.switchTheaterVideo = (postId: number) => openVideo(postId);
    return () => {
      delete window.switchTheaterVideo;
    };
  }, [loadFeed, openVideo]);

  const isDrawerMode = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches;

  const toggleSidebar = React.useCallback(() => {
    if (isDrawerMode()) {
      setCollapsed(false);
      setDrawerOpen((value) => !value);
    } else {
      setDrawerOpen(false);
      setCollapsed((value) => !value);
    }
  }, []);

  React.useEffect(() => {
    document.body.classList.toggle('sidebar-drawer-open', drawerOpen);
    return () => document.body.classList.remove('sidebar-drawer-open');
  }, [drawerOpen]);

  React.useEffect(() => {
    const onResize = () => {
      if (isDrawerMode()) setCollapsed(false);
      else setDrawerOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const patchFeedPost = React.useCallback((updated: FeedPost) => {
    setPosts((current) => patchPost(current, Number(updated.id), updated));
  }, []);

  const openSlideshow = () => setSlideshowOpen(true);

  const noOverlayChange = React.useCallback(() => undefined, []);

  return (
    <>
      <Header
        onToggleSidebar={toggleSidebar}
        onSearch={handleSearch}
        onSearchInput={handleSearchInput}
        onOpenChat={() => setChatOpen(true)}
        onOpenPublicLogin={() => setDialog('publicLogin')}
        notifications={
          <NotificationsMenu
            open={notificationsOpen}
            onToggle={() => setNotificationsOpen((value) => !value)}
            onOpenPost={(id) => void openLinkedPost(id)}
          />
        }
      />

      <div className="yt-layout">
        <Sidebar
          collapsed={collapsed}
          drawerOpen={drawerOpen}
          view={view}
          onView={switchView}
          onToggle={toggleSidebar}
          onOpenChat={() => setChatOpen(true)}
          onOpenSlideshow={openSlideshow}
        />
        <main className="yt-content-stage">
          <div className="category-chips-bar" id="categoryChipsBar">
            {CATEGORIES.map((item) => (
              <button
                key={item.value}
                className={`cat-chip${category === item.value ? ' active' : ''}`}
                onClick={() => filterCategory(item.value)}
                style={item.value === 'Live Streams' ? { color: '#ef4444', fontWeight: 800 } : undefined}
              >
                {item.value === 'Live Streams' && LIVE_ICON}
                {item.label}
              </button>
            ))}
          </div>

          <div id="mainContentArea">
            {loading ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-dim)' }}>Loading ASYVMEDIA production feed...</div>
            ) : loadError ? (
              <div style={{ padding: 40, textAlign: 'center', color: '#fca5a5' }}>Failed to load feed. Please check database connection.</div>
            ) : (
              <FeedGrid
                posts={posts}
                activeLive={activeLive}
                view={view}
                searchQuery={search}
                overlayOpen={overlayOpen}
                onOpenVideo={openVideo}
                onOpenShorts={openShorts}
                onOpenPhoto={openPhoto}
              />
            )}
          </div>
        </main>
      </div>

      {theaterPostId !== null && (
        <VideoTheater
          postId={theaterPostId}
          onClose={() => setTheaterPostId(null)}
          onSwitch={(id) => {
            setTheaterPostId(id);
            window.setTimeout(() => document.querySelector('.theater-player-frame')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
          }}
          onPostUpdated={patchFeedPost}
          onOpenFlowers={(id) => { setFlowerTarget({ type: 'theater', postId: id }); setDialog('flowers'); }}
          onOpenSuperThanks={(id) => { setSuperThanksTarget(id); setDialog('superThanks'); }}
          onOpenDownloadAccess={(access) => { setDownloadAccess(access ?? null); setDialog('downloadAccess'); }}
          onOverlayChange={noOverlayChange}
        />
      )}

      {shortsList && shortsInitialId !== null && (
        <ShortsTheater
          posts={shortsList}
          initialPostId={shortsInitialId}
          onClose={() => { setShortsList(null); setShortsInitialId(null); }}
          onPostUpdated={patchFeedPost}
          onOpenFlowers={(id) => { setFlowerTarget({ type: 'shorts', postId: id }); setDialog('flowers'); }}
          onOpenDownloadAccess={(access) => { setDownloadAccess(access ?? null); setDialog('downloadAccess'); }}
          onOverlayChange={noOverlayChange}
        />
      )}

      {photoPost && (
        <PhotoLightbox
          initialPost={photoPost}
          onClose={() => setPhotoPost(null)}
          onPostUpdated={patchFeedPost}
          onOpenFlowers={(id) => { setFlowerTarget({ type: 'lightbox', postId: id }); setDialog('flowers'); }}
          onOpenDownloadAccess={(access) => { setDownloadAccess(access ?? null); setDialog('downloadAccess'); }}
          onOverlayChange={noOverlayChange}
        />
      )}

      <ChatWindow open={chatOpen} onClose={() => setChatOpen(false)} />
      <SlideshowStudio open={slideshowOpen} onClose={() => setSlideshowOpen(false)} />

      <PublicLoginModal open={dialog === 'publicLogin'} onClose={() => setDialog(null)} />
      <DownloadAccessModal open={dialog === 'downloadAccess'} access={downloadAccess} onClose={() => setDialog(null)} />
      <UploadModal open={dialog === 'upload'} onClose={() => setDialog(null)} onPublished={() => void loadFeed()} />
      <FlowersModal
        open={dialog === 'flowers'}
        target={flowerTarget}
        onClose={() => setDialog(null)}
        onSent={(count) => {
          if (!flowerTarget) return;
          setPosts((current) => patchPost(current, flowerTarget.postId, { flowers_count: count }));
        }}
      />
      <SuperThanksModal open={dialog === 'superThanks'} postId={superThanksTarget ?? 0} onClose={() => setDialog(null)} />
    </>
  );
}
