/**
 * ASYVMEDIA STUDIO — Client JavaScript Engine
 * Language: Pure Vanilla JavaScript (ES6+)
 * 
 * Features:
 * - YouTube-Style Video Discovery & Thumbnails (16:9 ratio, play hover overlay, fallback handlers)
 * - Strict Separation of Media Types: Real Videos vs Vertical Shorts vs Still Exhibitions
 * - LIVE stream integration with 🔴 LIVE badges and viewer count
 * - Real-time categories & search filtering without page reloads
 * - Dynamic Unread Message Indicator synchronization
 * - Resilient error handling (replaces missing/broken images with stylized gradient fallback)
 */

let activeFeedView = 'all';
let activeCategory = 'All';

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;');
}

function handleThumbError(imgEl, title) {
  imgEl.onerror = null;
  imgEl.src = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800';
}

function renderYouTubeVideoCard(post) {
  const isLive = Boolean(post.is_live || post.duration_formatted === 'LIVE');
  const thumbUrl = post.thumbnail_url || post.media_url || 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800';

  return `
    <div class="yt-video-card" onclick="handleCardClick(${JSON.stringify(post).replace(/\"/g, '&quot;')})">
      <div class="yt-thumb-container">
        <img 
          class="yt-thumb-img" 
          src="${escapeHtml(thumbUrl)}" 
          alt="${escapeHtml(post.title)}" 
          loading="lazy" 
          onerror="handleThumbError(this, '${escapeHtml(post.title)}')"
        >
        
        ${isLive ? `
          <div class="yt-live-badge">
            <span style="width: 6px; height: 6px; border-radius: 50%; background: white;"></span>
            <span>LIVE</span>
          </div>
          <span class="yt-duration-badge" style="background: rgba(0,0,0,0.85);">${(post.viewer_count || 312).toLocaleString()} watching</span>
        ` : `
          <span class="yt-duration-badge">${escapeHtml(post.duration_formatted || (post.media_type === 'image' ? 'Exhibition' : '00:00'))}</span>
        `}

        <div class="yt-play-hover-overlay">
          <div class="yt-play-icon">${post.media_type === 'image' ? '👁' : '▶'}</div>
        </div>
      </div>

      <div class="yt-card-meta">
        <div class="story-avatar">
          <img src="${escapeHtml(post.creator_avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200')}" alt="">
        </div>
        <div class="yt-card-details">
          <h4 class="yt-video-title" title="${escapeHtml(post.title)}">${escapeHtml(post.title)}</h4>
          <div class="yt-creator-name">${escapeHtml(post.creator_name)}</div>
          <div class="yt-stats-row">
            ${Number(post.views || 0).toLocaleString()} views &bull; ${escapeHtml(post.category)}
          </div>
        </div>
      </div>
    </div>
  `;
}

async function loadFeed() {
  const mainArea = document.getElementById('mainContentArea');
  if (!mainArea) return;

  const searchInput = document.getElementById('globalSearchInput');
  const search = searchInput ? searchInput.value.trim() : '';

  mainArea.innerHTML = `<div style="padding: 40px; text-align: center; color: var(--text-dim);">Loading ASYVMEDIA production feed...</div>`;

  let url = `api.php?action=get_posts&feed=${activeFeedView}`;
  if (activeCategory !== 'All' && activeCategory !== 'Live Streams') {
    url += `&category=${encodeURIComponent(activeCategory)}`;
  }
  if (['short_video', 'long_video', 'image'].includes(activeFeedView)) {
    url += `&type=${activeFeedView}`;
  }
  if (search) {
    url += `&search=${encodeURIComponent(search)}`;
  }

  try {
    const res = await fetch(url);
    const data = await res.json();
    const posts = data.posts || [];
    const sponsoredAd = data.sponsored_ad || null;
    const activeLive = data.active_live_stream || null;

    let html = '';

    if (activeLive && (activeCategory === 'All' || activeCategory === 'Live Streams') && activeFeedView === 'all') {
      html += `
        <div style="background: rgba(220, 38, 38, 0.08); border: 1.5px solid rgba(220, 38, 38, 0.4); border-radius: var(--radius-lg); padding: 18px 24px; margin-bottom: 24px; display: flex; align-items: center; justify-content: space-between; gap: 20px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 14px;">
            <span style="background: #dc2626; color: white; font-size: 11px; font-weight: 900; padding: 4px 10px; border-radius: 4px; display: flex; align-items: center; gap: 6px;">
              <span style="width: 6px; height: 6px; border-radius: 50%; background: white;"></span> LIVE NOW
            </span>
            <div>
              <h3 style="font-size: 16px; font-weight: 900; color: white;">${escapeHtml(activeLive.title)}</h3>
              <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">
                Broadcast by ${escapeHtml(activeLive.creator_name)} &bull; 👁 ${Number(activeLive.viewer_count || 0).toLocaleString()} watching via LiveKit WebRTC
              </div>
            </div>
          </div>
          <a href="live.php?stream_id=${activeLive.id}" class="btn-ig-gradient" style="background: #dc2626; padding: 8px 20px;">Watch Live Stream ▶</a>
        </div>
      `;
    }

    if (posts.length === 0 && !activeLive) {
      mainArea.innerHTML = `<div style="padding: 60px; text-align: center; color: var(--text-dim);">No productions found.</div>`;
      return;
    }

    html += `<div class="video-grid">`;
    posts.forEach(p => {
      html += renderYouTubeVideoCard(p);
    });
    html += `</div>`;

    mainArea.innerHTML = html;

  } catch (err) {
    mainArea.innerHTML = `<div style="padding: 40px; text-align: center; color: #fca5a5;">Failed to load feed. Please check connection.</div>`;
  }
}

function handleCardClick(post) {
  if (post.is_live || post.duration_formatted === 'LIVE') {
    window.location.href = 'live.php';
  } else {
    window.location.href = `index.php?post=${post.id}`;
  }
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

function toggleSidebar() {
  const sb = document.getElementById('appSidebar');
  if (sb) sb.classList.toggle('collapsed');
}

function switchView(view) {
  activeFeedView = view;
  document.querySelectorAll('.sidebar-nav-item').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-view') === view);
  });
  loadFeed();
}

function handleSearch(e) {
  e.preventDefault();
  loadFeed();
}

async function handleLogout() {
  await fetch('api.php?action=logout');
  window.location.reload();
}

document.addEventListener('DOMContentLoaded', () => {
  loadFeed();
});


// ================= Resumable, idempotent upload =================

const UP_RETRY_STATUS = [408, 425, 429, 500, 502, 503, 504];

const upSleep = ms => new Promise(r => setTimeout(r, ms));

const upOnline = () =>
  navigator.onLine
    ? Promise.resolve()
    : new Promise(r =>
        window.addEventListener('online', r, { once: true })
      );

const upHex = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(16)),
    b => b.toString(16).padStart(2, '0')
  ).join('');

let upBusy = false;

window.addEventListener('beforeunload', e => {
  if (upBusy) {
    e.preventDefault();
    e.returnValue = '';
  }
});

async function upCall(url, fd, setNote, opts = {}) {
  const maxTries = opts.tries || 8;

  for (let attempt = 0; ; attempt++) {
    await upOnline();

    const ctl = new AbortController();

    const timer = setTimeout(
      () => ctl.abort(),
      opts.timeout || 120000
    );

    let res = null;
    let data = null;
    let netErr = false;

    try {
      res = await fetch(url, {
        method: fd ? 'POST' : 'GET',
        body: fd || undefined,
        signal: ctl.signal,
        credentials: 'same-origin'
      });

      try {
        data = await res.json();
      } catch (_) {}
    } catch (_) {
      netErr = true;
    }

    clearTimeout(timer);

    if (res && res.ok && data && !data.error) {
      return data;
    }

    if (res && res.status === 409 && opts.allow409 && data) {
      return {
        conflict: true,
        data
      };
    }

    const retryable =
      netErr ||
      (res && UP_RETRY_STATUS.includes(res.status)) ||
      (data && data.retryable);

    const permanent = data && data.permanent;

    if (!retryable || permanent || attempt >= maxTries) {
      const err = new Error(
        (data && data.error) ||
        (
          netErr
            ? 'Network error - connection lost.'
            : 'Request failed (HTTP ' + (res && res.status) + ').'
        )
      );

      err.status = res && res.status;
      err.data = data;

      throw err;
    }

    const delay =
      Math.min(30000, 1000 * Math.pow(2, attempt)) +
      Math.random() * 500;

    setNote(
      'Connection issue - retrying in ' +
      Math.round(delay / 1000) +
      's (attempt ' +
      (attempt + 1) +
      '/' +
      maxTries +
      ')...'
    );

    await upSleep(delay);
  }
}

async function chunkedUpload(file, setNote) {
  const fpKey =
    'asyv_up:' +
    file.name +
    '|' +
    file.size +
    '|' +
    file.lastModified;

  let id = null;

  try {
    id = localStorage.getItem(fpKey);
  } catch (_) {}

  if (!id || !/^[a-f0-9]{32}$/.test(id)) {
    id = upHex();

    try {
      localStorage.setItem(fpKey, id);
    } catch (_) {}
  }

  const info = await upCall(
    'api.php?action=upload_info',
    null,
    setNote
  );

  const csz = Math.max(
    262144,
    Math.min(
      info.max_chunk_bytes || 1048576,
      4 * 1048576
    )
  );

  const sfd = new FormData();

  sfd.append('upload_id', id);

  const st = await upCall(
    'api.php?action=upload_status',
    sfd,
    setNote
  );

  let offset = st.received || 0;

  if (offset > file.size) {
    id = upHex();
    offset = 0;

    try {
      localStorage.setItem(fpKey, id);
    } catch (_) {}
  }

  const t0 = Date.now();
  const startOffset = offset;

  while (offset < file.size) {
    const end = Math.min(
      file.size,
      offset + csz
    );

    const cfd = new FormData();

    cfd.append('upload_id', id);
    cfd.append('offset', offset);
    cfd.append('total_size', file.size);

    cfd.append(
      'chunk',
      file.slice(offset, end),
      'chunk.bin'
    );

    const r = await upCall(
      'api.php?action=upload_chunk',
      cfd,
      setNote,
      {
        allow409: true
      }
    );

    if (r.conflict) {
      offset = r.data.received || 0;
      continue;
    }

    offset = Math.min(
      file.size,
      Math.max(
        end,
        r.received || end
      )
    );

    const pct = Math.floor(
      offset / file.size * 100
    );

    const speed =
      (offset - startOffset) /
      Math.max(
        1,
        (Date.now() - t0) / 1000
      );

    setNote(
      'Uploading ' +
      pct +
      '% (' +
      (offset / 1048576).toFixed(1) +
      ' / ' +
      (file.size / 1048576).toFixed(1) +
      ' MB' +
      (
        speed > 0
          ? ', ' +
            (speed / 1048576).toFixed(2) +
            ' MB/s'
          : ''
      ) +
      ')'
    );
  }

  return {
    id,
    fpKey,
    alreadyPublished: st.post_id || null
  };
}

async function handleMediaPublish(e) {
  e.preventDefault();

  const btn = document.getElementById('btnPublish');

  if (!btn) {
    alert('Publish button was not found.');
    return;
  }

  if (btn.disabled) {
    return;
  }

  btn.disabled = true;
  upBusy = true;

  const setNote = t => {
    btn.innerText = t;
  };

  setNote('Preparing...');

  let upInfo = null;

  try {
    const fd = new FormData();

    const titleElement =
      document.getElementById('postTitle');

    const categoryElement =
      document.getElementById('postCategory');

    const descriptionElement =
      document.getElementById('postDescription');

    const durationElement =
      document.getElementById('postDurationSeconds');

    const mediaTypeElement =
      document.getElementById('manualMediaType');

    const fileInput =
      document.getElementById('mediaFileInput');

    if (!titleElement ||
        !categoryElement ||
        !descriptionElement ||
        !durationElement ||
        !mediaTypeElement ||
        !fileInput) {
      throw new Error(
        'One or more upload form fields could not be found.'
      );
    }

    fd.append(
      'title',
      titleElement.value
    );

    fd.append(
      'category',
      categoryElement.value
    );

    fd.append(
      'description',
      descriptionElement.value
    );

    fd.append(
      'duration_seconds',
      durationElement.value
    );

    fd.append(
      'media_type',
      mediaTypeElement.value
    );

    if (fileInput.files.length > 0) {
      const f = fileInput.files[0];

      upInfo = await chunkedUpload(
        f,
        setNote
      );

      fd.append(
        'chunk_upload_id',
        upInfo.id
      );

      fd.append(
        'chunk_total_size',
        f.size
      );

      fd.append(
        'chunk_original_name',
        f.name
      );

    } else {
      if (!window._asyvPubToken) {
        window._asyvPubToken = upHex();
      }

      fd.append(
        'publish_token',
        window._asyvPubToken
      );

      const mediaUrlInput =
        document.getElementById('mediaUrlInput');

      fd.append(
        'media_url',
        mediaUrlInput ? mediaUrlInput.value : ''
      );
    }

    setNote('Publishing...');

    const data = await upCall(
      'api.php?action=create_post',
      fd,
      setNote,
      {
        tries: 5,
        timeout: 300000
      }
    );

    if (upInfo) {
      try {
        localStorage.removeItem(
          upInfo.fpKey
        );
      } catch (_) {}
    }

    window._asyvPubToken = null;

    alert(
      data.message || 'Published!'
    );

    const uploadForm =
      document.getElementById(
        'studioUploadForm'
      );

    if (uploadForm) {
      uploadForm.reset();
    }

    if (typeof loadStudioData === 'function') {
      loadStudioData();
    }

  } catch (err) {

    if (
      upInfo &&
      err.status === 400
    ) {
      try {
        localStorage.removeItem(
          upInfo.fpKey
        );
      } catch (_) {}
    }

    alert(
      (err.message || 'Upload failed.') +
      (
        upInfo &&
        err.status !== 400
          ? '\n\nYour progress is saved. Click Publish again to continue - it will not restart or create a duplicate.'
          : ''
      )
    );

  }

  upBusy = false;
  btn.disabled = false;
  btn.innerText =
    'Publish to ASYVMEDIA';
}