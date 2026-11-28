'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  editShow,
  getSavedShows,
  playShow,
  refreshShows,
  subscribeSavedShows,
} from '../../slideshow/bridge';
import { enhanceFeedCards } from './enhanceFeedCards';

export interface UseSlideshowFeedOptions {
  /** Feed container to watch; defaults to #mainContentArea. */
  root?: Node | null;
  /** Set false to manage chips manually with enhance(). */
  enhance?: boolean;
}

/** Loads saved shows, watches the feed for new cards, and exposes play/edit. */
export function useSlideshowFeed(options: UseSlideshowFeedOptions = {}) {
  const [shows, setShows] = useState(() => getSavedShows());

  useEffect(() => subscribeSavedShows(() => setShows(getSavedShows())), []);

  const reload = useCallback(() => refreshShows(), []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const enhance = useCallback(() => {
    const target = options.root as ParentNode | null | undefined;
    return enhanceFeedCards(target ?? undefined);
  }, [options.root]);

  useEffect(() => {
    if (options.enhance === false) return undefined;
    const target: Node = options.root
      || document.getElementById('mainContentArea')
      || document;
    let timer = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        enhanceFeedCards(target as ParentNode);
      }, 120);
    };
    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(target, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [options.enhance, options.root, shows]);

  return { shows, reload, enhance, play: playShow, edit: editShow };
}
