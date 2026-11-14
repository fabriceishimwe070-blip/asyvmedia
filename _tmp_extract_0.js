
    let activeFeedView = 'all';
    let activeCategory = 'All';
    let activeTheaterPost = null;
    let activeChatOtherUser = null;
    let isRecordingVoice = false;
    let mediaRecorder = null;
    let recordedAudioChunks = [];
    let recordStartTime = 0;
    let recordTimerInterval = null;
    let currentlyPlayingAudio = null;

    // Shorts scrollable feed state
    let shortsFeedCache = [];
    let shortsIntersectionObserver = null;
    let shortsRecordedViewIds = new Set();
    const SHORTS_AUTOPLAY_PREVIEW_RATE = 2.0; // Sped up ONLY during feed preview autoplay

    // ---- Feed preview control: pause previews while a video is being watched ----
    let overlayOpen = false, feedPreviewObserver = null, theaterRelatedItems = [], relatedPreviewObserver = null;

    function pauseFeedPreviews() {
      document.querySelectorAll('.shorts-preview-video, .yt-preview-video').forEach(v => v.pause());
    }
    function initFeedPreviews() {
      if (feedPreviewObserver) feedPreviewObserver.disconnect();
      feedPreviewObserver = new IntersectionObserver(entries => {
        entries.forEach(e => {
          const v = e.target;
          if (e.isIntersecting && !overlayOpen) {
            v.playbackRate = v.classList.contains('shorts-preview-video') ? SHORTS_AUTOPLAY_PREVIEW_RATE : 1.0;
            v.play().catch(() => {});
          } else {
            v.pause();
          }
        });
      }, { threshold: 0.5 });
      document.querySelectorAll('.shorts-preview-video, .yt-preview-video').forEach(v => feedPreviewObserver.observe(v));
    }
    function setOverlayOpen(open) {
      overlayOpen = open;
      if (open) pauseFeedPreviews(); else initFeedPreviews();
    }

    // ☰ behaves like YouTube: slim icon rail on desktop, slide-in drawer + backdrop on small screens
    function isSidebarDrawerMode() { return window.matchMedia('(max-width: 900px)').matches; }
    function closeSidebarDrawer() {
      const sb = document.getElementById('appSidebar');
      const scrim = document.getElementById('sidebarScrim');
      if (sb) sb.classList.remove('drawer-open');
      if (scrim) scrim.classList.remove('show');
      document.body.classList.remove('sidebar-drawer-open');
    }
    function toggleSidebar() {
      const sb = document.getElementById('appSidebar');
      if (!sb) return;
      if (isSidebarDrawerMode()) {
        const open = !sb.classList.contains('drawer-open');
        sb.classList.remove('collapsed');
        sb.classList.toggle('drawer-open', open);
        const scrim = document.getElementById('sidebarScrim');
        if (scrim) scrim.classList.toggle('show', open);
        document.body.classList.toggle('sidebar-drawer-open', open);
      } else {
        sb.classList.toggle('collapsed');
      }
    }
    (function initSidebarBehaviour() {
      const sb = document.getElementById('appSidebar');
      if (!sb) return;
      // Picking an item in the drawer closes it (like YouTube)
      sb.addEventListener('click', e => {
        if (isSidebarDrawerMode() && e.target.closest('.sidebar-nav-item')) closeSidebarDrawer();
      });
      document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSidebarDrawer(); });
      window.addEventListener('resize', () => {
        if (isSidebarDrawerMode()) sb.classList.remove('collapsed');
        else closeSidebarDrawer();
      });
    })();

    function openModal(id) {
      const el = document.getElementById(id);
      if (el) el.style.display = 'flex';
    }

    function closeModal(id) {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    }

    function switchView(view) {
      activeFeedView = view;
      document.querySelectorAll('.sidebar-nav-item').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-view') === view);
      });
      loadFeed();
    }

    function filterCategory(cat, btn) {
      activeCategory = cat;
      document.querySelectorAll('.cat-chip').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      if (cat === 'Live Streams') {
        window.location.href = 'live.php';
        return;
      }
      loadFeed();
    }

    function handleSearch(e) {
      e.preventDefault();
      loadFeed();
    }

    let feedRequestId = 0, searchDebounceTimer = null;

    // Live search: results update after every letter typed, without blanking the page
    function handleSearchInput() {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => loadFeed(true), 250);
    }

    async function loadFeed(silent) {
      const reqId = ++feedRequestId;
      const search = document.getElementById('globalSearchInput').value.trim();
      const mainArea = document.getElementById('mainContentArea');
      if (silent !== true) {
        mainArea.innerHTML = `<div style="padding: 40px; text-align: center; color: var(--text-dim);">Loading ASYVMEDIA production feed...</div>`;
      }

      let url = `api.php?action=get_posts&feed=${activeFeedView}`;
      if (activeCategory !== 'All' && activeCategory !== 'Live Streams') url += `&category=${encodeURIComponent(activeCategory)}`;
      if (['short_video', 'long_video', 'image'].includes(activeFeedView)) url += `&type=${activeFeedView}`;
      if (search) url += `&search=${encodeURIComponent(search)}`;

      try {
        const res = await fetch(url);
        const data = await res.json();
        if (reqId !== feedRequestId) return; // a newer search is already running
        const posts = data.posts || [];
        const activeLive = search ? null : (data.active_live_stream || null);

        if (posts.length === 0 && !activeLive) {
          mainArea.innerHTML = `<div style="padding: 60px; text-align: center; color: var(--text-dim);">No productions found.</div>`;
          return;
        }

        let html = '';

        // Live stream banner (shown when live stream is active)
        if (activeLive && (activeFeedView === 'all' || activeCategory === 'Live Streams')) {
          html += `
            <div>
              <div style="display: flex; align-items: center; gap: 14px;">
               
              </div>
              
            </div>
          `;
        }

        const shorts = posts.filter(p => p.media_type === 'short_video');
        const longVideos = posts.filter(p => p.media_type === 'long_video' || p.media_type === 'live_replay');
        const photos = posts.filter(p => p.media_type === 'image');

        shortsFeedCache = shorts;

        // Home & Long Videos show long videos only; Shorts / Photography have their own buttons.
        const isLib = ['subscriptions', 'history', 'watch_later'].includes(activeFeedView);
        const showShorts = activeFeedView === 'short_video' || isLib || !!search;
        const showLong   = ['all', 'long_video'].includes(activeFeedView) || isLib;
        const showPhotos = activeFeedView === 'image' || isLib || !!search;

        if (!activeLive && !((showShorts && shorts.length) || (showLong && longVideos.length) || (showPhotos && photos.length))) {
          mainArea.innerHTML = html + `<div style="padding: 60px; text-align: center; color: var(--text-dim);">No long videos yet. Open Shorts or Photography from the menu.</div>`;
          return;
        }

        // 1. Shorts Shelf
        if (showShorts && shorts.length > 0) {
          html += `
            <div class="shorts-shelf-container">
              <div class="shelf-header">
                <div class="shelf-title-group">
                  <div class="shelf-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg></div>
                  <h2 class="shelf-title">Vertical Shorts</h2>
                </div>
              </div>
              <div class="shorts-grid">
                ${shorts.map(p => `
                  <div class="iphone-frame" onclick="openShortsModal(${JSON.stringify(p).replace(/"/g, '&quot;')})">
                    <div class="iphone-screen">
                      <div class="dynamic-island"><div class="dynamic-lens"></div></div>
                      <video class="iphone-thumb-img shorts-preview-video" src="${escapeHtml(p.media_url)}" autoplay muted loop playsinline></video>
                      <div class="iphone-bottom-overlay">
                        <div class="iphone-creator-tag">
                          <img src="${escapeHtml(p.creator_avatar)}" class="story-avatar" style="width: 24px; height: 24px;" alt="">
                          <span class="iphone-creator-name">${escapeHtml(p.creator_name)}</span>
                        </div>
                        <div class="iphone-short-title">${escapeHtml(p.title)}</div>
                        <div style="font-size: 10px; color: #f43f5e; margin-top: 3px;">♥ ${Number(p.likes_count || 0).toLocaleString()} • ${Number(p.views || 0).toLocaleString()} views</div>
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }

        // 2. Cinema Long Form & Saved Live Stream Replays
        if (showLong && longVideos.length > 0) {
          html += `
            <div style="margin-bottom: 24px;">
              <h2 style="font-size: 18px; font-weight: 800; color: white; margin-bottom: 14px;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg> Cinema Long Form &amp; Replays</h2>
              <div class="video-grid">
                ${longVideos.map(p => renderVideoCard(p)).join('')}
              </div>
            </div>
          `;
        }

        // 3. Photography Exhibitions
        if (showPhotos && photos.length > 0) {
          html += `
            <div style="margin-bottom: 24px;">
              <h2 style="font-size: 18px; font-weight: 800; color: white; margin-bottom: 14px;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg> Photography Exhibitions</h2>
              <div class="photo-grid">
                ${photos.map(p => `
                  <div class="photo-exhibition-card" onclick="openPhotoModal(${JSON.stringify(p).replace(/"/g, '&quot;')})">
                    <div class="photo-frame">
                      <span class="photo-badge"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg> EXHIBITION</span>
                      <img class="photo-img" loading="lazy" title="${escapeHtml(p.title)}" src="${escapeHtml(p.media_url)}" alt="${escapeHtml(p.title)}">
                    </div>
                    <div class="photo-details">
                      <h4 style="font-size: 14px; font-weight: 800; color: white; margin-bottom: 4px;">${escapeHtml(p.title)}</h4>
                      <div style="display: flex; justify-content: space-between; align-items: center;">
                        <span style="font-size: 12px; color: var(--text-muted);">${escapeHtml(p.creator_name)}</span>
                        <span style="font-size: 11px; color: var(--text-dim);">${escapeHtml(p.category)}</span>
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }

        mainArea.innerHTML = html;

        // Shorts previews run at 2x, long previews at 1x; only while visible and no player is open
        initFeedPreviews();

      } catch (err) {
        mainArea.innerHTML = `<div style="padding: 40px; text-align: center; color: #fca5a5;">Failed to load feed. Please check database connection.</div>`;
      }
    }

    function renderVideoCard(p) {
      const isReplay = (p.live_stream_id || p.media_type === 'live_replay');
      return `
        <div class="yt-video-card" onclick="openVideoTheaterModal(${p.id})">
          <div class="yt-thumb-container">
            <video class="yt-thumb-img yt-preview-video" src="${escapeHtml(p.media_url)}" autoplay muted loop playsinline></video>
            <span class="yt-duration-badge">${escapeHtml(p.duration_formatted || '00:00')}</span>
            ${isReplay ? `<span class="photo-badge" style="background: rgba(220, 38, 38, 0.85); top: 8px; left: 8px;">LIVE REPLAY</span>` : ''}
            <div class="yt-play-hover-overlay">
              <div class="yt-play-icon">▶</div>
            </div>
          </div>
          <div class="yt-card-meta">
            <img class="story-avatar" style="width: 36px; height: 36px; flex-shrink: 0;" src="${escapeHtml(p.creator_avatar)}" alt="">
            <div class="yt-card-details">
              <h4 class="yt-video-title">${escapeHtml(p.title)}</h4>
              <div class="yt-creator-name">${escapeHtml(p.creator_name)}</div>
              <div class="yt-stats-row">${Number(p.views || 0).toLocaleString()} views • ${escapeHtml(p.category)}</div>
            </div>
          </div>
        </div>
      `;
    }

    async function openVideoTheaterModal(postId) {
      try {
        const res = await fetch(`api.php?action=get_post_details&id=${postId}`);
        const data = await res.json();
        if (!data.post) return;
        populateTheater(data.post, data.related || [], data);
        setOverlayOpen(true);
        document.getElementById('videoTheaterModal').style.display = 'flex';
      } catch (err) {
        console.error(err);
      }
    }

    // Swap the main theater video in place (no page reload) when a related item is clicked
    async function switchTheaterVideo(postId) {
      try {
        const res = await fetch(`api.php?action=get_post_details&id=${postId}`);
        const data = await res.json();
        if (!data.post) return;
        populateTheater(data.post, data.related || [], data);
        const frame = document.querySelector('.theater-player-frame');
        if (frame) frame.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) {
        console.error(err);
      }
    }

    function populateTheater(post, related, meta) {
      activeTheaterPost = post;

      const v = document.getElementById('theaterPlayerVideo');
      v.src = post.media_url;
      v.playbackRate = 1.0;
      v.play().catch(() => {});

      document.getElementById('theaterVideoTitle').innerText = post.title;
      document.getElementById('theaterCreatorAvatar').src = post.creator_avatar;
      document.getElementById('theaterCreatorName').innerText = post.creator_name;
      document.getElementById('theaterCreatorSubs').innerText = `${Number(post.creator_subscribers_count || 0).toLocaleString()} subscribers`;
      document.getElementById('theaterCreatorFollowers').innerText = `${Number(post.creator_followers_count || 0).toLocaleString()} followers`;
      document.getElementById('theaterVideoViews').innerText = `${Number(post.views || 0).toLocaleString()} views • Category: ${post.category}`;
      document.getElementById('theaterVideoDesc').innerText = post.description || 'No equipment details provided.';
      document.getElementById('theaterFlowersCount').innerText = Number(post.flowers_count || 0).toLocaleString();

      applyTheaterLikeState(!!post.is_liked, Number(post.likes_count || 0));
      applyTheaterSubscribeState(!!post.is_subscribed, Number(post.creator_subscribers_count || 0));
      applyTheaterFollowState(!!post.is_following);

      renderTheaterRelated(related, post.id);
      loadPostComments(post.id);

      // Download permission for this production (the server decides)
      theaterDownload = (meta || {}).download || null;

      fetch('api.php?action=record_view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `post_id=${post.id}&seconds_watched=30`
      });
    }

    function renderTheaterRelated(related, currentId) {
      const box = document.getElementById('theaterRelatedSidebar');
      const videoTypes = ['long_video', 'short_video', 'live_replay'];
      const items = (related || []).filter(r => videoTypes.includes(r.media_type) && Number(r.id) !== Number(currentId));
      theaterRelatedItems = items;

      if (items.length === 0) {
        box.innerHTML = `<div style="color: var(--text-dim); font-size: 12px;">No related productions yet.</div>`;
        return;
      }

      box.innerHTML = items.map(r => `
        <div class="theater-related-card" onclick="switchTheaterVideo(${Number(r.id)})">
          <video class="theater-related-thumb" src="${escapeHtml(r.media_url)}" autoplay muted loop playsinline preload="metadata"></video>
          <div style="min-width: 0;">
            <div style="font-size: 13px; font-weight: 700; color: white; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${escapeHtml(r.title)}</div>
            <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px;">${escapeHtml(r.creator_name)}</div>
            <div style="font-size: 11px; color: var(--text-dim);">${Number(r.views || 0).toLocaleString()} views</div>
          </div>
        </div>
      `).join('');

      // Related previews autoplay (muted, looping) while visible, so you can see them while watching
      if (relatedPreviewObserver) relatedPreviewObserver.disconnect();
      relatedPreviewObserver = new IntersectionObserver(entries => {
        entries.forEach(e => {
          if (e.isIntersecting) { e.target.playbackRate = 1.0; e.target.play().catch(() => {}); }
          else e.target.pause();
        });
      }, { threshold: 0.4 });
      box.querySelectorAll('.theater-related-thumb').forEach(v => relatedPreviewObserver.observe(v));
    }

    function applyTheaterLikeState(isLiked, count) {
      const btn = document.getElementById('theaterLikeBtn');
      const heartP = '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>';
      document.getElementById('theaterLikeIcon').innerHTML = isLiked ? `<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${heartP}</svg>` : `<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${heartP}</svg>`;
      document.getElementById('theaterLikeCount').innerText = Number(count || 0).toLocaleString();
      btn.classList.toggle('liked-state', isLiked);
    }

    function applyTheaterSubscribeState(isSubscribed, count) {
      const btn = document.getElementById('theaterSubscribeBtn');
      btn.innerText = isSubscribed ? 'Subscribed' : 'Subscribe';
      btn.classList.toggle('subscribed-state', isSubscribed);
      document.getElementById('theaterCreatorSubs').innerText = `${Number(count || 0).toLocaleString()} subscribers`;
    }

    function applyTheaterFollowState(isFollowing) {
      const btn = document.getElementById('theaterFollowBtn');
      btn.innerText = isFollowing ? 'Following' : 'Follow';
      btn.classList.toggle('liked-state', false);
      btn.style.color = isFollowing ? '#38bdf8' : '';
    }

    function closeVideoTheaterModal() {
      const v = document.getElementById('theaterPlayerVideo');
      v.pause();
      v.src = '';
      theaterDownload = null;
      document.getElementById('videoTheaterModal').style.display = 'none';
      activeTheaterPost = null;
      if (relatedPreviewObserver) { relatedPreviewObserver.disconnect(); relatedPreviewObserver = null; }
      document.getElementById('theaterRelatedSidebar').innerHTML = '';
      setOverlayOpen(false);
    }

    // Shorts scrollable feed
    function openShortsModal(clickedPost) {
      const container = document.getElementById('shortsScrollContainer');
      const list = (shortsFeedCache && shortsFeedCache.length) ? shortsFeedCache : [clickedPost];

      shortsRecordedViewIds = new Set();

      container.innerHTML = list.map(item => {
        const id = Number(item.id);
        const uid = Number(item.user_id);
        const liked = !!item.is_liked;
        const following = !!item.is_following;
        const subscribed = !!item.is_subscribed;
        return `
        <div class="shorts-scroll-item" data-post-id="${id}">
          <div class="shorts-frame">
            <video class="shorts-feed-video" data-post-id="${id}" src="${escapeHtml(item.media_url)}" controls playsinline></video>

            <div class="asyv-player-toolbar" style="bottom: 132px;">
              <button type="button" class="asyv-tool-chip" onclick="downloadProduction(${id}, this)" title="Download">
                <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>
              </button>
            </div>

            <div class="shorts-meta-overlay">
              <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
                <img src="${escapeHtml(item.creator_avatar)}" class="story-avatar" style="width: 32px; height: 32px;" alt="">
                <div style="min-width: 0;">
                  <div style="font-size: 13px; font-weight: 800; color: #fff;">${escapeHtml(item.creator_name)}</div>
                  <div style="font-size: 10px; color: #cbd5e1;">${Number(item.creator_subscribers_count || 0).toLocaleString()} subscribers • ${Number(item.creator_followers_count || 0).toLocaleString()} followers</div>
                </div>
              </div>
              <div style="font-size: 13px; font-weight: 700; color: #fff;">${escapeHtml(item.title)}</div>
              ${item.description ? `<div class="shorts-desc">${escapeHtml(item.description)}</div>` : ''}
              <div style="font-size: 11px; color: #cbd5e1; margin-top: 4px;">${Number(item.views || 0).toLocaleString()} views</div>
            </div>

            <div class="shorts-action-rail">
              <button class="shorts-rail-btn ${liked ? 'active' : ''}" id="shorts-like-btn-${id}" onclick="shortsLike(${id}, this)" title="Like">
                <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></span><span class="rail-count" id="shorts-like-count-${id}">${Number(item.likes_count || 0).toLocaleString()}</span>
              </button>
              <button class="shorts-rail-btn" onclick="shortsOpenComments(${id})" title="Comments">
                <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg></span><span class="rail-count">${Number(item.comments_count || 0).toLocaleString()}</span>
              </button>
              <button class="shorts-rail-btn" onclick="shortsFlowers(${id})" title="Send Flowers">
                <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="6.5" r="3"/><circle cx="12" cy="17.5" r="3"/><circle cx="6.5" cy="12" r="3"/><circle cx="17.5" cy="12" r="3"/></svg></span><span class="rail-count" id="shorts-flowers-count-${id}">${Number(item.flowers_count || 0).toLocaleString()}</span>
              </button>
              <button class="shorts-rail-btn" onclick="shortsShare(${id})" title="Share">
                <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/></svg></span><span class="rail-count">Share</span>
              </button>
              <button class="shorts-rail-btn ${following ? 'follow-active' : ''}" id="shorts-follow-btn-${id}" onclick="shortsFollow(${uid}, ${id}, this)" title="Follow Creator">
                <span>${following ? '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' : '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>'}</span><span class="rail-count">${following ? 'Following' : 'Follow'}</span>
              </button>
              <button class="shorts-rail-btn ${subscribed ? 'follow-active' : ''}" id="shorts-sub-btn-${id}" onclick="shortsSubscribe(${uid}, ${id}, this)" title="Subscribe">
                <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg></span><span class="rail-count">${subscribed ? 'Subscribed' : 'Subscribe'}</span>
              </button>
            </div>
          </div>
        </div>
      `;
      }).join('');

      setOverlayOpen(true);
      document.getElementById('shortsTheaterModal').style.display = 'flex';

      // When clicked to open, short videos play well at normal 1.0x speed!
      container.querySelectorAll('.shorts-feed-video').forEach(v => {
        v.playbackRate = 1.0;
        // When a Short finishes, move on to the next one
        v.addEventListener('ended', () => shortsPlayNext(v));
      });

      // Jump straight to the short that was clicked, start from beginning at normal 1.0x speed
      const targetEl = container.querySelector(`.shorts-scroll-item[data-post-id="${clickedPost.id}"]`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
        const targetVideo = targetEl.querySelector('.shorts-feed-video');
        if (targetVideo) {
          targetVideo.currentTime = 0;
          targetVideo.playbackRate = 1.0;
          targetVideo.play().catch(() => {});
        }
      }

      setupShortsScrollObserver(container);
      recordShortView(clickedPost.id);
      container.onscroll = updateShortsNavState;
      updateShortsNavState();

      // Desktop convenience: Arrow keys glide one Short at a time (snap handles settling)
      container.tabIndex = -1;
      container.onkeydown = e => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        container.scrollBy({ top: (e.key === 'ArrowDown' ? 1 : -1) * container.clientHeight, behavior: 'smooth' });
      };
      container.focus({ preventScroll: true });
    }

    // Advance to the next Short (wraps to the first after the last one)
    function shortsPlayNext(video) {
      const container = document.getElementById('shortsScrollContainer');
      const item = video.closest('.shorts-scroll-item');
      if (!container || !item) return;
      const next = item.nextElementSibling || container.firstElementChild;
      if (!next || next === item) {
        video.currentTime = 0;
        video.play().catch(() => {});
        return;
      }
      const nextVideo = next.querySelector('.shorts-feed-video');
      if (nextVideo) nextVideo.currentTime = 0;
      // Jump instantly when wrapping back to the top so we don't flash through every Short
      next.scrollIntoView({ behavior: item.nextElementSibling ? 'smooth' : 'auto', block: 'start' });
    }

    // Round up/down buttons
    function shortsNavigate(dir) {
      const container = document.getElementById('shortsScrollContainer');
      if (!container) return;
      container.scrollBy({ top: dir * container.clientHeight, behavior: 'smooth' });
    }

    function updateShortsNavState() {
      const container = document.getElementById('shortsScrollContainer');
      const up = document.getElementById('shortsNavUp');
      const down = document.getElementById('shortsNavDown');
      if (!container || !up || !down) return;
      const idx = Math.round(container.scrollTop / Math.max(1, container.clientHeight));
      const total = container.querySelectorAll('.shorts-scroll-item').length;
      up.disabled = idx <= 0;
      down.disabled = idx >= total - 1;
    }

    function setupShortsScrollObserver(container) {
      if (shortsIntersectionObserver) shortsIntersectionObserver.disconnect();

      shortsIntersectionObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          const video = entry.target.querySelector('.shorts-feed-video');
          if (!video) return;
          const postId = video.getAttribute('data-post-id');

          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            // When actively viewing, short videos play well at normal 1.0x speed
            video.playbackRate = 1.0;
            video.play().catch(() => {});
            recordShortView(postId);
          } else {
            video.pause();
          }
        });
      }, { root: container, threshold: [0, 0.6, 1] });

      container.querySelectorAll('.shorts-scroll-item').forEach(item => shortsIntersectionObserver.observe(item));
    }

    function recordShortView(postId) {
      if (shortsRecordedViewIds.has(String(postId))) return;
      shortsRecordedViewIds.add(String(postId));
      fetch('api.php?action=record_view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `post_id=${postId}&seconds_watched=15`
      });
    }

    function closeShortsTheaterModal() {
      document.querySelectorAll('.shorts-feed-video').forEach(v => {
        v.pause();
        v.src = '';
      });
      if (shortsIntersectionObserver) {
        shortsIntersectionObserver.disconnect();
        shortsIntersectionObserver = null;
      }
      closeShortsComments();
      document.getElementById('shortsScrollContainer').innerHTML = '';
      document.getElementById('shortsTheaterModal').style.display = 'none';
      setOverlayOpen(false);
    }

    async function openPhotoModal(p) {
      activePhotoPost = p;
      document.getElementById('lightboxPhotoImg').src = p.media_url;
      document.getElementById('lightboxTitle').innerText = p.title;
      document.getElementById('lightboxDesc').innerText = p.description || 'No description was provided for this exhibition piece.';
      document.getElementById('lightboxCreatorLine').innerText = `Curated by ${p.creator_name || 'the creator'}`;
      applyPhotoLikeState(!!p.is_liked, Number(p.likes_count || 0));
      applyPhotoDislikeState(!!p.is_disliked, Number(p.dislikes_count || 0));
      document.getElementById('lightboxFlowersCount').innerText = Number(p.flowers_count || 0).toLocaleString();
      document.getElementById('lightboxCommentCount').innerText = Number(p.comments_count || 0).toLocaleString();
      document.getElementById('lightboxCommentsList').innerHTML = '<div style="color: var(--text-dim); font-size: 13px;">Loading comments...</div>';
      document.getElementById('photoLightboxModal').style.display = 'flex';

      // Pull the real counters, description and download permission from the API
      try {
        const res = await fetch(`api.php?action=get_post_details&id=${Number(p.id)}`);
        const data = await res.json();
        if (!data.post || Number(activePhotoPost && activePhotoPost.id) !== Number(p.id)) return;
        activePhotoPost = Object.assign({}, p, data.post, { download: data.download || null });
        const post = activePhotoPost;
        document.getElementById('lightboxTitle').innerText = post.title;
        document.getElementById('lightboxDesc').innerText = post.description || 'No description was provided for this exhibition piece.';
        document.getElementById('lightboxCreatorLine').innerText = `Curated by ${post.creator_name} • ${Number(post.views || 0).toLocaleString()} views`;
        applyPhotoLikeState(!!post.is_liked, Number(post.likes_count || 0));
        applyPhotoDislikeState(!!post.is_disliked, Number(post.dislikes_count || 0));
        document.getElementById('lightboxFlowersCount').innerText = Number(post.flowers_count || 0).toLocaleString();
        loadPhotoComments(post.id);
      } catch (err) {
        document.getElementById('lightboxCommentsList').innerHTML = '<div style="color: var(--text-dim); font-size: 13px;">Comments could not be loaded right now.</div>';
      }
    }

    async function loadPhotoComments(postId) {
      try {
        const res = await fetch(`api.php?action=get_comments&post_id=${postId}`);
        const data = await res.json();
        if (activePhotoPost) activePhotoPost.comments_count = (data.comments || []).length;
        const countEl = document.getElementById('lightboxCommentCount');
        if (countEl) countEl.innerText = Number((data.comments || []).length).toLocaleString();
        const heading = document.getElementById('lightboxCommentsHeading');
        if (heading) heading.innerText = `${(data.comments || []).length} Comments`;
        renderPhotoComments(data.comments || []);
      } catch (err) {
        renderPhotoComments([]);
      }
    }

    function renderPhotoComments(comments) {
      const list = document.getElementById('lightboxCommentsList');
      if (!list) return;
      list.dataset.postId = activePhotoPost ? activePhotoPost.id : '';
      if (!comments.length) {
        list.innerHTML = '<div style="color: var(--text-dim); font-size: 13px;">No comments yet. Be the first to start the discussion.</div>';
        return;
      }
      list.innerHTML = comments.map(c => `
        <div style="display: flex; gap: 12px; margin-bottom: 14px;">
          <img src="${escapeHtml(c.author_avatar)}" class="story-avatar" style="width: 32px; height: 32px;" alt="">
          <div>
            <div style="font-size: 12px; font-weight: 800; color: white;">${escapeHtml(c.author_name)}</div>
            <p style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(c.comment_text)}</p>
          </div>
        </div>
      `).join('');
    }

    async function lightboxSendComment() {
      if (!activePhotoPost) return;
      const input = document.getElementById('lightboxCommentInput');
      const text = input.value.trim();
      if (!text) return;
      const fd = new FormData();
      fd.append('post_id', activePhotoPost.id);
      fd.append('comment_text', text);
      const res = await fetch('api.php?action=add_comment', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        input.value = '';
        loadPhotoComments(activePhotoPost.id);
      } else {
        alert(data.error || 'Please sign in to comment.');
      }
    }

    function applyPhotoLikeState(isLiked, count) {
      const btn = document.getElementById('lightboxLikeBtn');
      if (!btn) return;
      const heartP = '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>';
      document.getElementById('lightboxLikeIcon').innerHTML = `<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="${isLiked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${heartP}</svg>`;
      document.getElementById('lightboxLikeCount').innerText = Number(count || 0).toLocaleString();
      btn.classList.toggle('liked-state', !!isLiked);
    }

    function applyPhotoDislikeState(isDisliked, count) {
      const btn = document.getElementById('lightboxDislikeBtn');
      if (!btn) return;
      const heartP = '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>';
      document.getElementById('lightboxDislikeIcon').innerHTML = `<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="${isDisliked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${heartP}</svg>`;
      document.getElementById('lightboxDislikeCount').innerText = Number(count || 0).toLocaleString();
      btn.classList.toggle('liked-state', !!isDisliked);
    }

    async function lightboxToggleLike() {
      if (!activePhotoPost) return;
      const fd = new FormData();
      fd.append('post_id', activePhotoPost.id);
      const res = await fetch('api.php?action=toggle_like', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        activePhotoPost.is_liked = data.is_liked;
        activePhotoPost.likes_count = data.likes_count;
        applyPhotoLikeState(data.is_liked, data.likes_count);
        // A like clears the dislike on the server, so refresh that side too
        applyPhotoDislikeState(false, Number(data.dislikes_count || 0));
        activePhotoPost.is_disliked = false;
        activePhotoPost.dislikes_count = Number(data.dislikes_count || 0);
        syncShortsCache(activePhotoPost.id, { is_liked: data.is_liked, likes_count: data.likes_count });
      } else {
        alert(data.error || 'Please sign in to like.');
      }
    }

    async function lightboxToggleDislike() {
      if (!activePhotoPost) return;
      const fd = new FormData();
      fd.append('post_id', activePhotoPost.id);
      const res = await fetch('api.php?action=toggle_dislike', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        activePhotoPost.is_disliked = data.is_disliked;
        activePhotoPost.dislikes_count = data.dislikes_count;
        activePhotoPost.likes_count = data.likes_count;
        applyPhotoDislikeState(data.is_disliked, data.dislikes_count);
        applyPhotoLikeState(false, Number(data.likes_count || 0));
        activePhotoPost.is_liked = false;
        syncShortsCache(activePhotoPost.id, { is_disliked: data.is_disliked, dislikes_count: data.dislikes_count });
      } else {
        alert(data.error || 'Please sign in to react.');
      }
    }

    function openLightboxFlowers() {
      if (!activePhotoPost) return;
      flowersTargetType = 'lightbox';
      flowersTargetPostId = Number(activePhotoPost.id);
      if (!flowersTargetPostId) return;
      document.getElementById('flowerMsgInput').value = '';
      document.getElementById('modalFlowers').style.display = 'flex';
    }

    function downloadFromLightbox(btn) {
      if (!activePhotoPost) return;
      downloadProduction(Number(activePhotoPost.id), btn, activePhotoPost.download);
    }

    // ------------------------------------------------------------ full screen
    // The photo the visitor is looking at can be blown up to the whole screen.
    // Native fullscreen is asked for first; if the browser refuses, the stage
    // is pinned over the page so the picture still fills the display.
    function lightboxPhotoStage() {
      return document.getElementById('lightboxPhotoStage');
    }

    function lightboxPhotoFsElement() {
      return document.fullscreenElement || document.webkitFullscreenElement || null;
    }

    function lightboxPhotoIsFullscreen() {
      const stage = lightboxPhotoStage();
      if (!stage) return false;
      return lightboxPhotoFsElement() === stage || stage.classList.contains('is-fs');
    }

    function syncPhotoFsLabel() {
      const btn = document.getElementById('lightboxPhotoFsBtn');
      if (!btn) return;
      const on = lightboxPhotoIsFullscreen();
      btn.classList.toggle('is-active', on);
      btn.setAttribute('title', on ? 'Leave full screen (Esc)' : 'View this photo in full screen');
      const label = btn.querySelector('.asyv-photo-fs-label');
      if (label) label.innerText = on ? 'Exit Full Screen' : 'Full Screen';
    }

    function lightboxPhotoFullscreen() {
      const stage = lightboxPhotoStage();
      if (!stage) return;
      if (lightboxPhotoIsFullscreen()) { lightboxExitPhotoFullscreen(); return; }

      const api = stage.requestFullscreen || stage.webkitRequestFullscreen || stage.msRequestFullscreen;
      let handedOver = false;
      if (api) {
        try {
          const res = api.call(stage);
          handedOver = true;
          // The request can still be refused (iframe without permission, etc.)
          if (res && typeof res.catch === 'function') {
            res.catch(function () {
              stage.classList.add('is-fs');
              syncPhotoFsLabel();
            });
          }
        } catch (err) { handedOver = false; }
      }
      if (!handedOver) stage.classList.add('is-fs');
      syncPhotoFsLabel();
    }

    function lightboxExitPhotoFullscreen() {
      const stage = lightboxPhotoStage();
      if (!stage) return;
      stage.classList.remove('is-fs');
      const out = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
      if (out && lightboxPhotoFsElement() === stage) {
        try {
          const res = out.call(document);
          if (res && typeof res.catch === 'function') res.catch(function () {});
        } catch (err) { /* already out */ }
      }
      syncPhotoFsLabel();
    }

    // Send the photo being viewed straight into the Slideshow Studio. It is
    // already uploaded on ASYVMEDIA, so nothing is read from this device.
    function playPhotoInSlideshow() {
      if (!activePhotoPost || !window.AsyvSlideshow || typeof window.AsyvSlideshow.openWith !== 'function') return;
      const url = activePhotoPost.media_url || '';
      if (!url) return;
      window.AsyvSlideshow.openWith([{
        postId: Number(activePhotoPost.id) || 0,
        url: url,
        name: activePhotoPost.title || 'Photo from the ASYVMEDIA library',
        by: activePhotoPost.creator_name || 'ASYVMEDIA creator'
      }]);
    }

    document.addEventListener('fullscreenchange', function () { syncPhotoFsLabel(); });
    document.addEventListener('webkitfullscreenchange', function () { syncPhotoFsLabel(); });

    function closePhotoLightbox() {
      lightboxExitPhotoFullscreen();
      document.getElementById('photoLightboxModal').style.display = 'none';
      activePhotoPost = null;
    }

    async function loadPostComments(postId) {
      try {
        const res = await fetch(`api.php?action=get_comments&post_id=${postId}`);
        const data = await res.json();
        const list = document.getElementById('theaterCommentsList');
        const count = document.getElementById('theaterCommentsCount');
        const comments = data.comments || [];
        count.innerText = `${comments.length} Comments`;

        if (comments.length === 0) {
          list.innerHTML = `<div style="color: var(--text-dim); font-size: 13px;">No comments yet. Be the first to start the discussion!</div>`;
          return;
        }

        list.innerHTML = comments.map(c => `
          <div style="display: flex; gap: 12px; margin-bottom: 16px;">
            <img src="${escapeHtml(c.author_avatar)}" class="story-avatar" style="width: 32px; height: 32px;" alt="">
            <div>
              <div style="font-size: 12px; font-weight: 800; color: white;">${escapeHtml(c.author_name)}</div>
              <p style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(c.comment_text)}</p>
            </div>
          </div>
        `).join('');
      } catch (err) {}
    }

    async function submitTheaterComment() {
      if (!activeTheaterPost) return;
      const input = document.getElementById('theaterCommentInput');
      const text = input.value.trim();
      if (!text) return;

      const fd = new FormData();
      fd.append('post_id', activeTheaterPost.id);
      fd.append('comment_text', text);

      const res = await fetch('api.php?action=add_comment', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        input.value = '';
        loadPostComments(activeTheaterPost.id);
      } else {
        alert(data.error || 'Please sign in to comment.');
      }
    }

    function syncShortsCache(id, patch) {
      if (!shortsFeedCache) return;
      const p = shortsFeedCache.find(x => Number(x.id) === Number(id));
      if (p) Object.assign(p, patch);
    }

    async function toggleLikeActive() {
      if (!activeTheaterPost) return;
      const fd = new FormData();
      fd.append('post_id', activeTheaterPost.id);
      const res = await fetch('api.php?action=toggle_like', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        activeTheaterPost.is_liked = data.is_liked;
        activeTheaterPost.likes_count = data.likes_count;
        applyTheaterLikeState(data.is_liked, data.likes_count);
        syncShortsCache(activeTheaterPost.id, { is_liked: data.is_liked, likes_count: data.likes_count });
      } else {
        alert(data.error || 'Please sign in to like.');
      }
    }

    async function toggleSubscribeActive() {
      if (!activeTheaterPost) return;
      const fd = new FormData();
      fd.append('creator_id', activeTheaterPost.user_id);
      const res = await fetch('api.php?action=toggle_subscribe', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        activeTheaterPost.is_subscribed = data.is_subscribed;
        activeTheaterPost.creator_subscribers_count = data.subscribers_count;
        applyTheaterSubscribeState(data.is_subscribed, data.subscribers_count);
        syncShortsCache(activeTheaterPost.id, { is_subscribed: data.is_subscribed, creator_subscribers_count: data.subscribers_count });
      } else {
        alert(data.error || 'Please sign in to subscribe.');
      }
    }

    async function toggleFollowActiveTheater() {
      if (!activeTheaterPost) return;
      const fd = new FormData();
      fd.append('following_id', activeTheaterPost.user_id);
      const res = await fetch('api.php?action=toggle_follow', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        activeTheaterPost.is_following = data.is_following;
        activeTheaterPost.creator_followers_count = data.followers_count;
        applyTheaterFollowState(data.is_following);
        document.getElementById('theaterCreatorFollowers').innerText = `${Number(data.followers_count || 0).toLocaleString()} followers`;
        syncShortsCache(activeTheaterPost.id, { is_following: data.is_following, creator_followers_count: data.followers_count });
      } else {
        alert(data.error || 'Please sign in to follow.');
      }
    }

    // ---- Flowers gift (free appreciation — no money) shared by theater + shorts ----
    let flowersTargetType = 'theater';
    let flowersTargetPostId = null;

    function openFlowersModal(type, postId) {
      flowersTargetType = type;
      flowersTargetPostId = (type === 'shorts') ? Number(postId) : (activeTheaterPost ? Number(activeTheaterPost.id) : null);
      if (!flowersTargetPostId) return;
      document.getElementById('flowerMsgInput').value = '';
      document.getElementById('modalFlowers').style.display = 'flex';
    }

    function closeFlowersModal() {
      document.getElementById('modalFlowers').style.display = 'none';
    }

    async function submitFlowers(e) {
      e.preventDefault();
      if (!flowersTargetPostId) return;
      const qty = document.getElementById('flowerQtySelect').value;
      const msg = document.getElementById('flowerMsgInput').value.trim();
      const fd = new FormData();
      fd.append('post_id', flowersTargetPostId);
      fd.append('quantity', qty);
      fd.append('message', msg);
      const res = await fetch('api.php?action=send_flowers', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        if (flowersTargetType === 'theater' && activeTheaterPost && Number(activeTheaterPost.id) === Number(flowersTargetPostId)) {
          activeTheaterPost.flowers_count = data.flowers_count;
          document.getElementById('theaterFlowersCount').innerText = Number(data.flowers_count).toLocaleString();
        }
        const sc = document.getElementById(`shorts-flowers-count-${flowersTargetPostId}`);
        if (sc) sc.innerText = Number(data.flowers_count).toLocaleString();
        if (flowersTargetType === 'lightbox' && activePhotoPost && Number(activePhotoPost.id) === Number(flowersTargetPostId)) {
          activePhotoPost.flowers_count = data.flowers_count;
          document.getElementById('lightboxFlowersCount').innerText = Number(data.flowers_count).toLocaleString();
        }
        syncShortsCache(flowersTargetPostId, { flowers_count: data.flowers_count });
        closeFlowersModal();
        alert(data.message || 'Flowers sent!');
      } else {
        alert(data.error || 'Please sign in to send flowers.');
      }
    }

    // ---- Shorts interaction rail (real DB, no reloads) ----
    async function shortsLike(postId, btn) {
      const fd = new FormData();
      fd.append('post_id', postId);
      const res = await fetch('api.php?action=toggle_like', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        btn.classList.toggle('active', data.is_liked);
        const c = document.getElementById(`shorts-like-count-${postId}`);
        if (c) c.innerText = Number(data.likes_count).toLocaleString();
        syncShortsCache(postId, { is_liked: data.is_liked, likes_count: data.likes_count });
        if (activeTheaterPost && Number(activeTheaterPost.id) === Number(postId)) {
          activeTheaterPost.is_liked = data.is_liked;
          applyTheaterLikeState(data.is_liked, data.likes_count);
        }
      } else {
        alert(data.error || 'Please sign in to like.');
      }
    }

    async function shortsFollow(userId, postId, btn) {
      const fd = new FormData();
      fd.append('following_id', userId);
      const res = await fetch('api.php?action=toggle_follow', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        btn.classList.toggle('follow-active', data.is_following);
        const ico = btn.querySelector('span');
        if (ico) ico.innerHTML = data.is_following ? '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' : '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';
        const lbl = btn.querySelector('.rail-count');
        if (lbl) lbl.innerText = data.is_following ? 'Following' : 'Follow';
        syncShortsCache(postId, { is_following: data.is_following, creator_followers_count: data.followers_count });
      } else {
        alert(data.error || 'Please sign in to follow.');
      }
    }

    async function shortsSubscribe(userId, postId, btn) {
      const fd = new FormData();
      fd.append('creator_id', userId);
      const res = await fetch('api.php?action=toggle_subscribe', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        btn.classList.toggle('follow-active', data.is_subscribed);
        const lbl = btn.querySelector('.rail-count');
        if (lbl) lbl.innerText = data.is_subscribed ? 'Subscribed' : 'Subscribe';
        syncShortsCache(postId, { is_subscribed: data.is_subscribed, creator_subscribers_count: data.subscribers_count });
      } else {
        alert(data.error || 'Please sign in to subscribe.');
      }
    }

    function shortsFlowers(postId) {
      openFlowersModal('shorts', postId);
    }

    function shortsShare(postId) {
      const url = `${window.location.origin}${window.location.pathname}?post=${postId}`;
      const item = (shortsFeedCache || []).find(x => Number(x.id) === Number(postId));
      const title = item ? item.title : 'this Short';
      if (navigator.share) {
        navigator.share({ title, text: `Check out "${title}" on ASYVMEDIA!`, url }).catch(() => {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(() => alert('Short link copied to clipboard!')).catch(() => {});
      }
    }

    // ---- Shorts comments bottom sheet ----
    let activeShortsCommentPostId = null;

    function shortsOpenComments(postId) {
      activeShortsCommentPostId = Number(postId);
      document.getElementById('shortsCommentPanel').style.display = 'flex';
      loadShortsComments(postId);
    }

    function closeShortsComments() {
      activeShortsCommentPostId = null;
      const panel = document.getElementById('shortsCommentPanel');
      if (panel) panel.style.display = 'none';
    }

    async function loadShortsComments(postId) {
      const list = document.getElementById('shortsCommentList');
      list.innerHTML = `<div style="color: var(--text-dim); font-size: 12px;">Loading comments...</div>`;
      try {
        const res = await fetch(`api.php?action=get_comments&post_id=${postId}`);
        const data = await res.json();
        const comments = data.comments || [];
        document.getElementById('shortsCommentTitle').innerText = `${comments.length} Comments`;
        if (comments.length === 0) {
          list.innerHTML = `<div style="color: var(--text-dim); font-size: 12px;">No comments yet. Be the first!</div>`;
          return;
        }
        list.innerHTML = comments.map(c => `
          <div style="display: flex; gap: 10px; margin-bottom: 14px;">
            <img src="${escapeHtml(c.author_avatar)}" class="story-avatar" style="width: 30px; height: 30px;" alt="">
            <div>
              <div style="font-size: 12px; font-weight: 800; color: white;">${escapeHtml(c.author_name)}</div>
              <p style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(c.comment_text)}</p>
            </div>
          </div>
        `).join('');
      } catch (err) {
        list.innerHTML = `<div style="color: #fca5a5; font-size: 12px;">Failed to load comments.</div>`;
      }
    }

    async function shortsSendComment() {
      if (!activeShortsCommentPostId) return;
      const input = document.getElementById('shortsCommentInput');
      const text = input.value.trim();
      if (!text) return;
      const fd = new FormData();
      fd.append('post_id', activeShortsCommentPostId);
      fd.append('comment_text', text);
      const res = await fetch('api.php?action=add_comment', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        input.value = '';
        loadShortsComments(activeShortsCommentPostId);
      } else {
        alert(data.error || 'Please sign in to comment.');
      }
    }

    async function toggleWatchLaterActive() {
      if (!activeTheaterPost) return;
      const fd = new FormData();
      fd.append('post_id', activeTheaterPost.id);
      const res = await fetch('api.php?action=toggle_watch_later', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        alert(data.is_saved ? 'Saved to Watch Later!' : 'Removed from Watch Later.');
      } else {
        alert(data.error || 'Please sign in.');
      }
    }

    function openUploadModal() {
      openModal('modalUpload');
    }

    function handleFileSelected(input) {
      if (input.files && input.files[0]) {
        const file = input.files[0];
        document.getElementById('uploadDropzoneTitle').innerText = file.name;
        document.getElementById('uploadPreviewArea').style.display = 'block';

        if (file.type.startsWith('video/')) {
          const v = document.createElement('video');
          v.preload = 'metadata';
          v.onloadedmetadata = function() {
            const dur = Math.round(v.duration);
            document.getElementById('uploadDurationInput').value = dur;
            const type = (dur <= 60) ? 'short_video' : 'long_video';
            document.getElementById('uploadMediaTypeInput').value = type;
            document.getElementById('uploadDetectedBadge').innerText = `Detected: ${type === 'short_video' ? 'Vertical Short (≤60s)' : 'Long Cinema (>60s)'} — ${dur}s`;
          };
          v.src = URL.createObjectURL(file);
          document.getElementById('uploadPreviewContent').innerHTML = `<video src="${v.src}" controls style="max-height: 180px;"></video>`;
        } else if (file.type.startsWith('image/')) {
          document.getElementById('uploadDurationInput').value = 0;
          document.getElementById('uploadMediaTypeInput').value = 'image';
          document.getElementById('uploadDetectedBadge').innerText = 'Detected: Still Photo Exhibition';
          document.getElementById('uploadPreviewContent').innerHTML = `<img src="${URL.createObjectURL(file)}" style="max-height: 180px; object-fit: contain;">`;
        }
      }
    }

    // ===== Chunked upload: sends big videos/images (several GB, any length) in small pieces =====
    function randomUploadId() {
      const a = new Uint8Array(16);
      crypto.getRandomValues(a);
      return Array.from(a, x => x.toString(16).padStart(2, '0')).join('');
    }

    const UP_RETRY_STATUS = [408, 425, 429, 500, 502, 503, 504];
    const upSleep = ms => new Promise(r => setTimeout(r, ms));
    const upOnline = () => navigator.onLine ? Promise.resolve() : new Promise(r => window.addEventListener('online', r, { once: true }));

    // Calls api.php with timeout, exponential backoff and retry only for temporary errors.
    async function upCall(url, fd, setNote, opts = {}) {
      const maxTries = opts.tries || 8;
      for (let attempt = 0; ; attempt++) {
        if (!navigator.onLine) setNote('Waiting for connection...');
        await upOnline();
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), opts.timeout || 120000);
        let res = null, data = null, netErr = false;
        try {
          res = await fetch(url, { method: fd ? 'POST' : 'GET', body: fd || undefined, signal: ctl.signal, credentials: 'same-origin' });
          try { data = await res.json(); } catch (_) {}
        } catch (_) { netErr = true; }
        clearTimeout(timer);
        if (res && res.ok && data && !data.error) return data;
        if (res && res.status === 409 && opts.allow409 && data) return { conflict: true, data };
        const retryable = netErr || (res && UP_RETRY_STATUS.includes(res.status)) || (data && data.retryable);
        if (!retryable || (data && data.permanent) || attempt >= maxTries) {
          const err = new Error((data && data.error) || (netErr ? 'Network error - connection lost.' : 'Request failed (HTTP ' + (res && res.status) + ').'));
          err.status = res && res.status; err.data = data;
          throw err;
        }
        const delay = Math.min(30000, 1000 * Math.pow(2, attempt)) + Math.random() * 500;
        setNote('Connection issue - retrying in ' + Math.round(delay / 1000) + 's (' + (attempt + 1) + '/' + maxTries + ')...');
        await upSleep(delay);
      }
    }

    // Resumable: the upload id is remembered per file, and the server reports how
    // many bytes it already holds, so a refresh or dropout continues - never restarts.
    async function uploadVideoInChunks(file, setNote) {
      const fpKey = 'asyv_up:' + file.name + '|' + file.size + '|' + file.lastModified;
      let id = null;
      try { id = localStorage.getItem(fpKey); } catch (_) {}
      if (!id || !/^[a-f0-9]{32}$/.test(id)) {
        id = randomUploadId();
        try { localStorage.setItem(fpKey, id); } catch (_) {}
      }
      const info = await upCall('api.php?action=upload_info', null, setNote);
      const csz = Math.max(262144, Math.min(info.max_chunk_bytes || 1048576, 4 * 1048576));
      const sfd = new FormData(); sfd.append('upload_id', id);
      const st = await upCall('api.php?action=upload_status', sfd, setNote);
      let offset = st.received || 0;
      if (offset > file.size) {                 // stale server copy of a different file
        id = randomUploadId(); offset = 0;
        try { localStorage.setItem(fpKey, id); } catch (_) {}
      }
      while (offset < file.size) {
        const end = Math.min(file.size, offset + csz);
        const cfd = new FormData();
        cfd.append('upload_id', id);
        cfd.append('offset', offset);
        cfd.append('total_size', file.size);
        cfd.append('chunk', file.slice(offset, end), 'chunk.bin');
        const r = await upCall('api.php?action=upload_chunk', cfd, setNote, { allow409: true });
        if (r.conflict) { offset = r.data.received || 0; continue; }
        offset = Math.min(file.size, Math.max(end, r.received || end));
        setNote('Uploading ' + Math.floor(offset / file.size * 100) + '% (' + (offset / 1048576).toFixed(1) + ' / ' + (file.size / 1048576).toFixed(1) + ' MB)');
      }
      return { id, fpKey };
    }

    async function handlePostUploadSubmit(e) {
      e.preventDefault();
      const btn = document.getElementById('submitUploadBtn');
      if (btn.disabled) return;                 // blocks double-click duplicates
      btn.disabled = true;
      const setNote = t => { btn.innerText = t; };
      setNote('Preparing...');

      const form = document.getElementById('uploadPostForm');
      const file = document.getElementById('realFileInput').files[0];
      let upInfo = null;

      try {
        const fd = new FormData();
        ['title', 'category', 'description', 'duration_seconds', 'media_type'].forEach(n => fd.append(n, form.elements[n].value));
        if (file) {
          upInfo = await uploadVideoInChunks(file, setNote);
          setNote('Finalizing...');
          fd.append('chunk_upload_id', upInfo.id);
          fd.append('chunk_original_name', file.name);
          fd.append('chunk_total_size', file.size);
        }

        const data = await upCall('api.php?action=create_post', fd, setNote, { tries: 5, timeout: 300000 });
        if (upInfo) { try { localStorage.removeItem(upInfo.fpKey); } catch (_) {} }
        alert(data.message);
        closeModal('modalUpload');
        form.reset();
        loadFeed();
      } catch (err) {
        if (upInfo && err.status === 400) { try { localStorage.removeItem(upInfo.fpKey); } catch (_) {} }
        alert((err.message || 'Upload failed.') + (upInfo && err.status !== 400 ? '\n\nProgress is saved - click Publish again to resume without restarting.' : ''));
      } finally {
        btn.disabled = false;
        btn.innerText = 'Publish Media';
      }
    }

    async function toggleNotificationsDropdown() {
      const dd = document.getElementById('notificationsDropdown');
      if (dd.style.display === 'block') {
        dd.style.display = 'none';
      } else {
        dd.style.display = 'block';
        loadNotifications();
      }
    }

    async function loadNotifications() {
      try {
        const res = await fetch('api.php?action=get_notifications');
        const data = await res.json();
        const list = document.getElementById('notifDropdownList');
        const badge = document.getElementById('notifCountBadge');

        if (data.unread_count > 0) {
          badge.style.display = 'flex';
          badge.innerText = data.unread_count;
        } else {
          badge.style.display = 'none';
        }

        const notifs = data.notifications || [];
        if (notifs.length === 0) {
          list.innerHTML = `<div style="padding: 24px; text-align: center; color: var(--text-dim); font-size: 12px;">No notifications.</div>`;
          return;
        }

        list.innerHTML = notifs.map(n => `
          <div style="padding: 12px 16px; border-bottom: 1px solid rgba(255,255,255,0.04); background: ${n.is_read ? 'transparent' : 'rgba(204, 35, 102, 0.08)'};">
            <div style="font-size: 12px; font-weight: 800; color: white;">${escapeHtml(n.title)}</div>
            <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(n.message)}</div>
            <div style="font-size: 10px; color: var(--text-dim); margin-top: 4px;">${escapeHtml(n.created_at)}</div>
          </div>
        `).join('');
      } catch (err) {}
    }

    async function markAllNotificationsRead() {
      await fetch('api.php?action=mark_notifications_read');
      loadNotifications();
    }

    // Direct Member Messaging & Real Voice Notes
    function openChatModal() {
      openModal('modalChatWindow');
      loadChatContacts();
    }

    function closeChatModal() {
      closeModal('modalChatWindow');
      updateGlobalUnreadBadge();
    }

    let chatContactsCache = [];

    async function loadChatContacts() {
      try {
        const res = await fetch('api.php?action=get_chat_contacts');
        const data = await res.json();
        chatContactsCache = data.contacts || [];
        renderChatContacts();
        if (!activeChatOtherUser && window.innerWidth > 700 && chatContactsCache[0]) {
          selectChatContact(chatContactsCache[0].id);
        }
      } catch (err) {}
    }

    function renderChatContacts() {
      const box = document.getElementById('chatContactsList');
      const q = (document.getElementById('chatSearchInput').value || '').toLowerCase().trim();
      const list = chatContactsCache.filter(c => (c.name || '').toLowerCase().includes(q));
      if (!list.length) {
        box.innerHTML = `<div class="ig-empty">${chatContactsCache.length ? 'No members found.' : 'Sign in as a Media Member to access direct messaging.'}</div>`;
        return;
      }
      box.innerHTML = list.map(c => {
        const unread = Number(c.unread_count) > 0;
        return `
          <div class="ig-contact ${unread ? 'unread' : ''} ${Number(activeChatOtherUser) === Number(c.id) ? 'active' : ''}" onclick="selectChatContact(${Number(c.id)})">
            <img class="ig-contact-avatar" src="${escapeHtml(c.avatar)}" alt="">
            <div class="ig-contact-text">
              <div class="ig-contact-name">${escapeHtml(c.name)}</div>
              <div class="ig-contact-last">${escapeHtml(c.last_message_text || c.specialty || 'Creator')}</div>
            </div>
            ${unread ? '<span class="ig-unread-dot"></span>' : ''}
          </div>`;
      }).join('');
    }

    function selectChatContact(userId) {
      const c = chatContactsCache.find(x => Number(x.id) === Number(userId));
      if (!c) return;
      activeChatOtherUser = c.id;
      const av = document.getElementById('chatActiveAvatar');
      av.src = c.avatar || '';
      av.style.display = c.avatar ? 'block' : 'none';
      document.getElementById('chatActiveMemberName').innerText = c.name;
      document.getElementById('chatActiveMemberRole').innerText = c.specialty || 'Creator';
      document.getElementById('igChatShell').classList.add('ig-chat-open');
      document.getElementById('chatMessagesContainer').innerHTML = '';
      renderChatContacts();
      loadChatMessages(c.id);
    }

    function chatBackToList() {
      document.getElementById('igChatShell').classList.remove('ig-chat-open');
    }

    async function loadChatMessages(userId) {
      const box = document.getElementById('chatMessagesContainer');
      try {
        const res = await fetch(`api.php?action=get_messages&other_user_id=${userId}`);
        const data = await res.json();
        const msgs = data.messages || [];

        updateUnreadBadgeCount(data.unread_messages_count || 0);

        if (!msgs.length) {
          box.innerHTML = `<div class="ig-empty">No messages yet. Say hi or send a voice note!</div>`;
          return;
        }

        let html = '', lastDay = '', lastSender = null;
        msgs.forEach((m, i) => {
          const d = m.created_at ? new Date(String(m.created_at).replace(' ', 'T')) : null;
          const valid = d && !isNaN(d);
          const day = valid ? d.toDateString() : '';
          if (day && day !== lastDay) {
            html += `<div class="ig-day-divider">${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</div>`;
            lastDay = day; lastSender = null;
          }
          const isOut = (m.sender_id != activeChatOtherUser);
          const next = msgs[i + 1];
          const lastOfGroup = !next || next.sender_id != m.sender_id;
          const time = (valid && lastOfGroup) ? `<div class="ig-msg-time">${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>` : '';
          const cls = `chat-bubble ${isOut ? 'outgoing' : 'incoming'} ${lastSender !== null && lastSender !== m.sender_id ? 'gap-top' : ''}`;
          lastSender = m.sender_id;
          const audioSrc = m.voice_note_url || m.media_url;
          if (m.message_type === 'audio' && audioSrc) {
            html += `<div class="${cls}"><div class="voice-note-player">
              <button class="voice-play-btn" onclick="playAudio('${escapeHtml(audioSrc)}', this)">▶</button>
              <div class="voice-waveform-visual">${[10, 16, 8, 14, 12].map(h => `<div class="wave-bar" style="height:${h}px;"></div>`).join('')}</div>
              <span class="voice-duration-label">${m.duration_seconds || 5}s</span></div>${time}</div>`;
          } else {
            html += `<div class="${cls}">${escapeHtml(m.message_text)}${time}</div>`;
          }
        });
        box.innerHTML = html;
        box.scrollTop = box.scrollHeight;
      } catch (err) {}
    }

    function playAudio(url, btn) {
      if (currentlyPlayingAudio) {
        currentlyPlayingAudio.pause();
        document.querySelectorAll('.voice-play-btn').forEach(b => b.innerText = '▶');
        if (currentlyPlayingAudio.src === url) {
          currentlyPlayingAudio = null;
          return;
        }
      }
      const a = new Audio(url);
      currentlyPlayingAudio = a;
      if (btn) btn.innerText = '⏸';
      a.onended = () => {
        if (btn) btn.innerText = '▶';
        currentlyPlayingAudio = null;
      };
      a.play().catch(e => console.log('Audio playback error', e));
    }

    async function sendTextMessage() {
      if (!activeChatOtherUser) return;
      const input = document.getElementById('chatTextInput');
      const text = input.value.trim();
      if (!text) return;

      const fd = new FormData();
      fd.append('receiver_id', activeChatOtherUser);
      fd.append('message_text', text);

      const res = await fetch('api.php?action=send_message', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        input.value = '';
        loadChatMessages(activeChatOtherUser);
        loadChatContacts();
      } else {
        alert(data.error || 'Failed to send message.');
      }
    }

    async function toggleVoiceRecording() {
      const btn = document.getElementById('voiceRecordBtn');
      const badge = document.getElementById('recordingTimerBadge');
      if (!isRecordingVoice) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          recordedAudioChunks = [];
          mediaRecorder = new MediaRecorder(stream);
          mediaRecorder.ondataavailable = e => { if (e.data.size > 0) recordedAudioChunks.push(e.data); };
          mediaRecorder.onstop = uploadRecordedVoice;
          mediaRecorder.start();
          recordStartTime = Date.now();
          isRecordingVoice = true;
          btn.classList.add('recording');
          badge.style.display = 'block';

          recordTimerInterval = setInterval(() => {
            const elapsed = Math.round((Date.now() - recordStartTime) / 1000);
            const m = Math.floor(elapsed / 60);
            const s = elapsed % 60;
            badge.innerText = `● ${m}:${s < 10 ? '0' : ''}${s}`;
          }, 500);

        } catch (err) {
          alert('Microphone access denied or audio recording unsupported.');
        }
      } else {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        }
        isRecordingVoice = false;
        btn.classList.remove('recording');
        badge.style.display = 'none';
        clearInterval(recordTimerInterval);
      }
    }

    async function uploadRecordedVoice() {
      if (!activeChatOtherUser) return;
      const durationSeconds = Math.max(1, Math.round((Date.now() - recordStartTime) / 1000));
      const blob = new Blob(recordedAudioChunks, { type: 'audio/webm' });
      const fd = new FormData();
      fd.append('receiver_id', activeChatOtherUser);
      fd.append('duration_seconds', durationSeconds);
      fd.append('audio_data', blob, 'voice_note.webm');

      const res = await fetch('api.php?action=send_voice_note', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        loadChatMessages(activeChatOtherUser);
        loadChatContacts();
      } else {
        alert(data.error || 'Failed to send voice note.');
      }
    }

    function updateUnreadBadgeCount(count) {
      const navBadge = document.getElementById('navChatUnreadBadge');
      const sideBadge = document.getElementById('sidebarChatUnreadBadge');
      if (count > 0) {
        if (navBadge) { navBadge.style.display = 'flex'; navBadge.innerText = count; }
        if (sideBadge) { sideBadge.style.display = 'flex'; sideBadge.innerText = count; }
      } else {
        if (navBadge) navBadge.style.display = 'none';
        if (sideBadge) sideBadge.style.display = 'none';
      }
    }

    async function updateGlobalUnreadBadge() {
      try {
        const res = await fetch('api.php?action=get_unread_message_count');
        const data = await res.json();
        updateUnreadBadgeCount(data.unread_count || 0);
      } catch (err) {}
    }

    async function handleLogout() {
      await fetch('api.php?action=logout');
      window.location.reload();
    }

    async function handlePublicLogin(e) {
      e.preventDefault();
      const name = document.getElementById('publicLoginName').value;
      const fd = new FormData();
      fd.append('name', name);
      const res = await fetch('api.php?action=public_login', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) window.location.reload();
      else alert(data.error || 'Sign in failed');
    }

    function openSuperThanksModal() {
      if (!activeTheaterPost) return;
      document.getElementById('modalSuperThanks').style.display = 'flex';
    }
    function closeSuperThanksModal() {
      document.getElementById('modalSuperThanks').style.display = 'none';
    }

    async function handleSendSuperThanks(e) {
      e.preventDefault();
      if (!activeTheaterPost) return;
      const amt = document.getElementById('stAmountSelect').value;
      const msg = document.getElementById('stMessageInput').value;

      const fd = new FormData();
      fd.append('post_id', activeTheaterPost.id);
      fd.append('amount', amt);
      fd.append('message', msg);

      const res = await fetch('api.php?action=send_super_thanks', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        alert(`${data.message}`);
        closeSuperThanksModal();
      } else {
        alert(data.error || 'Failed to send Super Thanks.');
      }
    }

    function shareActivePost() {
      if (navigator.share && activeTheaterPost) {
        navigator.share({
          title: activeTheaterPost.title,
          text: `Check out "${activeTheaterPost.title}" on ASYVMEDIA!`,
          url: window.location.href
        }).catch(() => {});
      } else {
        navigator.clipboard.writeText(window.location.href);
        alert('Production link copied to clipboard!');
      }
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // =====================================================================
    // APPROVED DOWNLOADS
    // ---------------------------------------------------------------------
    // Downloads open only for viewers whose subscription to the admin account
    // was accepted. Every decision comes from the server.
    // =====================================================================
    let activePhotoPost = null;
    let downloadAccessCache = null;
    let theaterDownload = null;

    // ---------------------------------------------------------------------
    // Downloads: allowed only when the admin approved this viewer's request
    // ---------------------------------------------------------------------
    async function fetchDownloadAccess(force) {
      if (downloadAccessCache && !force) return downloadAccessCache;
      try {
        const res = await fetch('api.php?action=get_download_access');
        downloadAccessCache = await res.json();
      } catch (err) {
        downloadAccessCache = { allowed: false, status: 'unknown', reason: 'Download access could not be verified right now.' };
      }
      return downloadAccessCache;
    }

    async function theaterDownloadClick() {
      if (!activeTheaterPost) return;
      await downloadProduction(activeTheaterPost.id, document.getElementById('theaterDownloadChip'), theaterDownload);
    }

    async function downloadProduction(postId, btn, knownAccess) {
      let access = knownAccess;
      if (!access) access = await fetchAccessForPost(postId);
      if (!access || !access.allowed) {
        openDownloadAccessModal(access);
        return;
      }

      // Re-check the gate with the server before handing the URL to the browser:
      // a stale "approved" state in the page must never stream a file.
      const fresh = await fetchDownloadAccess(true);
      if (!fresh || !fresh.allowed) {
        openDownloadAccessModal(fresh);
        return;
      }

      const url = `api.php?action=download_post&post_id=${postId}`;
      if (btn) btn.disabled = true;
      try {
        // Same-origin anchor + download attribute: the file streams to disk and
        // the page is never navigated away from.
        const a = document.createElement('a');
        a.href = url;
        a.download = '';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (err) {
        alert('The download could not be started.');
      } finally {
        setTimeout(() => { if (btn) btn.disabled = false; }, 2500);
      }
    }

    async function fetchAccessForPost(postId) {
      // Prefer the per-post payload (it carries the exact server reason), fall
      // back to the standalone endpoint when the post was never loaded fully.
      if (activeTheaterPost && Number(activeTheaterPost.id) === Number(postId) && theaterDownload) {
        return theaterDownload;
      }
      if (activePhotoPost && Number(activePhotoPost.id) === Number(postId) && activePhotoPost.download) {
        return activePhotoPost.download;
      }
      return await fetchDownloadAccess(true);
    }

    async function openDownloadAccessModal(access) {
      const statusBox = document.getElementById('dlAccessStatus');
      const form = document.getElementById('dlAccessForm');
      const explain = document.getElementById('dlAccessExplain');
      const signIn = document.getElementById('dlAccessSignIn');
      const st = access ? access.status : 'none';
      // A visitor who is not signed in cannot request access yet: the request is
      // tied to their account, so send them to sign in first instead of a form
      // the server would refuse.
      const signedOut = st === 'signed_out' || /sign in/i.test((access && access.reason) || '');

      statusBox.innerHTML = access && access.reason
        ? `<div class="asyv-note-box ${st === 'accepted' ? '' : 'warn'}">${escapeHtml(access.reason)}</div>`
        : '';
      explain.style.display = (st === 'none' && !signedOut) ? 'block' : 'none';
      signIn.style.display = signedOut ? 'block' : 'none';
      form.style.display = (signedOut || st === 'pending' || st === 'accepted' || st === 'admin') ? 'none' : 'block';

      if (st === 'pending' && access.request) {
        statusBox.innerHTML += `<div class="asyv-note-box">Requested on ${escapeHtml(String(access.request.requested_at || '').slice(0, 16))} as ${escapeHtml(access.request.subscriber_name || '')} (${escapeHtml(access.request.subscriber_email || '')}). You will be notified as soon as an administrator answers.</div>`;
      }
      document.getElementById('modalDownloadAccess').style.display = 'flex';
    }

    async function submitDownloadAccessRequest(e) {
      e.preventDefault();
      const btn = document.getElementById('dlAccessSubmit');
      const name = document.getElementById('dlAccessName').value.trim();
      const email = document.getElementById('dlAccessEmail').value.trim();
      if (!name || !email) { alert('Your name and email are both required so the admin can reply.'); return; }

      btn.disabled = true;
      btn.innerText = 'Sending...';
      try {
        const fd = new FormData();
        fd.append('name', name);
        fd.append('email', email);
        const res = await fetch('api.php?action=request_download_access', { method: 'POST', body: fd });
        const data = await res.json();
        if (data.success) {
          downloadAccessCache = { allowed: false, status: 'pending', reason: data.message, request: { subscriber_name: name, subscriber_email: email, requested_at: new Date().toISOString() } };
          document.getElementById('dlAccessForm').style.display = 'none';
          document.getElementById('dlAccessExplain').style.display = 'none';
          document.getElementById('dlAccessStatus').innerHTML = `<div class="asyv-note-box">${escapeHtml(data.message)}</div>`;
        } else {
          alert(data.error || 'The request could not be sent.');
        }
      } catch (err) {
        alert('The request could not be sent right now.');
      } finally {
        btn.disabled = false;
        btn.innerText = 'Send Request to Admin';
      }
    }

    document.addEventListener('DOMContentLoaded', () => {
      loadFeed();
      loadNotifications();
      setInterval(updateGlobalUnreadBadge, 10000);

      // Autoplay the next related video when the current one ends (can be switched off)
      document.getElementById('theaterPlayerVideo').addEventListener('ended', () => {
        const t = document.getElementById('theaterAutoplayToggle');
        if (t && t.checked && theaterRelatedItems.length) switchTheaterVideo(theaterRelatedItems[0].id);
      });
      // Photo lightbox: Esc or click outside closes it
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        // A photo shown full screen gets the first Escape; the lightbox
        // itself closes on the next one.
        if (lightboxPhotoIsFullscreen()) { lightboxExitPhotoFullscreen(); return; }
        closePhotoLightbox();
      });
      document.getElementById('photoLightboxModal').addEventListener('click', e => {
        if (e.target.id === 'photoLightboxModal') closePhotoLightbox();
      });
    });
    // ===== Notification popups (toasts) =====
    let lastNotifToastId = null;

    function showNotifToast(n) {
      let box = document.getElementById('notifToastStack');
      if (!box) {
        box = document.createElement('div');
        box.id = 'notifToastStack';
        document.body.appendChild(box);
      }
      const t = document.createElement('div');
      t.className = 'notif-toast';
      t.innerHTML = `
        <div class="notif-toast-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg></div>
        <div class="notif-toast-body">
          <div class="notif-toast-title">${escapeHtml(n.title)}</div>
          <div class="notif-toast-msg">${escapeHtml(n.message)}</div>
        </div>
        <button class="notif-toast-close" aria-label="Close">✕</button>`;
      const remove = () => { t.classList.add('leaving'); setTimeout(() => t.remove(), 250); };
      t.querySelector('.notif-toast-close').addEventListener('click', e => { e.stopPropagation(); remove(); });
      t.addEventListener('click', () => {
        remove();
        const dd = document.getElementById('notificationsDropdown');
        if (dd && dd.style.display !== 'block') toggleNotificationsDropdown();
      });
      box.appendChild(t);
      setTimeout(remove, 7000);
    }

    async function pollNotificationPopups() {
      try {
        const res = await fetch('api.php?action=get_notifications');
        const data = await res.json();
        const notifs = data.notifications || [];
        const maxId = notifs.reduce((m, n) => Math.max(m, Number(n.id) || 0), 0);
        if (lastNotifToastId === null) { lastNotifToastId = maxId; return; }
        const fresh = notifs.filter(n => Number(n.id) > lastNotifToastId && !Number(n.is_read)).reverse();
        lastNotifToastId = Math.max(lastNotifToastId, maxId);
        fresh.slice(-3).forEach(showNotifToast);
        if (fresh.length) loadNotifications();
      } catch (err) {}
    }

    // ===== Live button vibrates while a stream is live =====
    async function checkLiveStatus() {
      try {
        const res = await fetch('api.php?action=get_live_streams');
        const data = await res.json();
        const isLive = (data.streams || []).length > 0;
        document.querySelectorAll('a[href="live.php"]').forEach(a => a.classList.toggle('live-vibrate', isLive));
      } catch (err) {}
    }

    // Clicking anywhere outside the bell, its list or a popup closes them immediately
    document.addEventListener('click', e => {
      if (e.target.closest('#notifBellButton, #notificationsDropdown, .notif-toast')) return;
      const dd = document.getElementById('notificationsDropdown');
      if (dd) dd.style.display = 'none';
      document.querySelectorAll('.notif-toast').forEach(t => t.remove());
    });

    document.addEventListener('DOMContentLoaded', () => {
      pollNotificationPopups();
      checkLiveStatus();
      setInterval(pollNotificationPopups, 10000);
      setInterval(checkLiveStatus, 15000);
    });
  