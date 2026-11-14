/**
 * ASYVMEDIA STUDIO - Client JavaScript Engine
 * Language: Pure Vanilla JavaScript (ES6+)
 * 
 * Features:
 * - YouTube-Style Video Discovery & Thumbnails (16:9 ratio, play hover overlay, fallback handlers)
 * - LIVE stream integration with 🔴 LIVE badges and viewer count
 * - Real-time categories & search filtering without page reloads
 * - Resilient error handling (replaces missing/broken images with stylized gradient fallback)
 */

let activeFeedView = 'all';
let activeCategory = 'All';
let activeTheaterPost = null;

// Escapes HTML to prevent XSS
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Fallback thumbnail generator
function handleThumbError(imgEl, title) {
  imgEl.onerror = null;
  imgEl.src = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800';
}

/**
 * YouTube-Style Video Card Renderer
 * Enforces 16:9 aspect ratio, cover object-fit, play hover overlay,
 * LIVE badge, duration tag, creator avatar, and metadata.
 */
function renderYouTubeVideoCard(post) {
  const isLive = Boolean(post.is_live || post.duration_formatted === 'LIVE');
  const thumbUrl = post.thumbnail_url || post.media_url || 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800';

  return `
    <div class="yt-video-card" onclick="handleCardClick(${JSON.stringify(post).replace(/"/g, '&quot;')})">
      <div class="yt-thumb-container">
        <img 
          class="yt-thumb-img" 
          src="${escapeHtml(thumbUrl)}" 
          alt="${escapeHtml(post.title)}" 
          loading="lazy" 
          onerror="handleThumbError(this, '${escapeHtml(post.title)}')"
        >
        
        <!-- Live Badge or Duration Badge -->
        ${isLive ? `
          <div class="yt-live-badge">
            <span style="width: 6px; height: 6px; border-radius: 50%; background: white;"></span>
            <span>LIVE</span>
          </div>
          <span class="yt-duration-badge" style="background: rgba(0,0,0,0.85);">${(post.viewer_count || 312).toLocaleString()} watching</span>
        ` : `
          <span class="yt-duration-badge">${escapeHtml(post.duration_formatted || (post.media_type === 'image' ? 'Exhibition' : '00:00'))}</span>
        `}

        <!-- Hover / Focus Play Button Overlay -->
        <div class="yt-play-hover-overlay">
          <div class="yt-play-icon">▶</div>
        </div>
      </div>

      <!-- Metadata Section -->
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

/**
 * Loads video feed dynamically from backend API
 */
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

    // Sponsored ad card
    if (sponsoredAd) {
      html += `
        <div style="background: linear-gradient(135deg, rgba(240, 148, 51, 0.1) 0%, rgba(204, 35, 102, 0.15) 100%), #131520; border: 1px solid rgba(220, 39, 67, 0.3); border-radius: var(--radius-md); padding: 16px 20px; margin-bottom: 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 14px;">
            <span style="background: var(--ig-gradient); color: white; font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 4px;">SPONSORED</span>
            <div>
              <h4 style="font-size: 14px; font-weight: 800; color: white;">${escapeHtml(sponsoredAd.campaign_title)}</h4>
              <p style="font-size: 12px; color: var(--text-muted);">${escapeHtml(sponsoredAd.campaign_description)}</p>
            </div>
          </div>
          <a href="${escapeHtml(sponsoredAd.destination_url)}" target="_blank" rel="noopener noreferrer" class="btn-ig-gradient" style="padding: 6px 14px; font-size: 11px;">Visit Sponsor ↗</a>
        </div>
      `;
    }

    if (posts.length === 0 && !activeLive) {
      mainArea.innerHTML = `<div style="padding: 60px; text-align: center; color: var(--text-dim);">No productions found.</div>`;
      return;
    }

    html += `<div class="video-grid">`;

    // Render active live stream at the top of feed if applicable
    if (activeLive && (activeCategory === 'All' || activeCategory === 'Live Streams')) {
      const liveCard = {
        id: activeLive.id,
        user_id: activeLive.creator_id,
        title: activeLive.title,
        description: activeLive.description,
        category: 'Live Streams',
        media_type: 'long_video',
        media_url: activeLive.playback_url,
        thumbnail_url: activeLive.thumbnail_url,
        duration_formatted: 'LIVE',
        views: activeLive.viewer_count * 12,
        viewer_count: activeLive.viewer_count,
        is_live: true,
        creator_name: activeLive.creator_name,
        creator_avatar: activeLive.creator_avatar
      };
      html += renderYouTubeVideoCard(liveCard);
    }

    // Render all regular posts using standard 16:9 YouTube video card
    posts.forEach(p => {
      html += renderYouTubeVideoCard(p);
    });

    html += `</div>`;
    mainArea.innerHTML = html;

  } catch (err) {
    mainArea.innerHTML = `<div style="padding: 40px; text-align: center; color: #fca5a5;">Failed to load feed. Please check database connection.</div>`;
  }
}

function handleCardClick(post) {
  if (post.is_live || post.duration_formatted === 'LIVE') {
    window.location.href = 'live.php';
  } else {
    openVideoTheaterModal(post.id);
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

document.addEventListener('DOMContentLoaded', () => {
  loadFeed();
});
