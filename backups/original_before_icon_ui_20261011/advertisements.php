<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

$currentUser = getCurrentUser();
$pdo = DB::getConnection();
$unreadMessageCount = $currentUser ? getUnreadMessagesCount($pdo, (int)$currentUser['id']) : 0;
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Advertised Products & Services — ASYVMEDIA Marketplace</title>
  <meta name="description" content="Discover verified camera gear, cinema masterclasses, optics, and visual storytelling products advertised across ASYVMEDIA.">
  <link rel="stylesheet" href="style.css">
  <style>
    .ad-market-container {
      max-width: 1440px;
      margin: 24px auto 40px;
      padding: 0 24px;
    }
    .ad-market-hero {
      background: linear-gradient(135deg, rgba(240, 148, 51, 0.12) 0%, rgba(204, 35, 102, 0.22) 100%), #131520;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: var(--radius-lg);
      padding: 32px 36px;
      margin-bottom: 28px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 20px;
      flex-wrap: wrap;
      box-shadow: var(--shadow-md);
    }
    .ad-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 24px;
    }
    .ad-card {
      background: #131520;
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      transition: transform 0.2s, border-color 0.2s;
      box-shadow: var(--shadow-sm);
    }
    .ad-card:hover {
      transform: translateY(-4px);
      border-color: var(--ig-pink);
    }
    .ad-card-media {
      position: relative;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      background: #000;
    }
    .ad-card-media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 0.3s;
    }
    .ad-card:hover .ad-card-media img {
      transform: scale(1.04);
    }
    .ad-sponsored-tag {
      position: absolute;
      top: 10px;
      left: 10px;
      background: var(--ig-gradient);
      color: white;
      font-size: 10px;
      font-weight: 900;
      padding: 3px 8px;
      border-radius: 4px;
      letter-spacing: 0.5px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.5);
    }
    .ad-card-content {
      padding: 18px;
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .ad-product-name {
      font-size: 11px;
      font-weight: 800;
      color: var(--ig-coral);
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 4px;
    }
    .ad-title {
      font-size: 16px;
      font-weight: 800;
      color: white;
      line-height: 1.35;
      margin-bottom: 8px;
    }
    .ad-desc {
      font-size: 13px;
      color: var(--text-muted);
      line-height: 1.45;
      margin-bottom: 14px;
      flex: 1;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .ad-meta-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-top: 1px solid rgba(255, 255, 255, 0.05);
      padding-top: 12px;
      margin-top: auto;
      font-size: 12px;
    }
    .ad-business-name {
      color: white;
      font-weight: 700;
    }
  </style>
</head>
<body>

  <!-- Top Header -->
  <header class="yt-header">
    <div class="header-left">
      <a href="index.php" class="brand-badge">
        <div class="brand-logo-icon">📢</div>
        <div>
          <span class="brand-title">ASYVMEDIA</span>
          <span class="brand-region-tag">MARKETPLACE</span>
        </div>
      </a>
    </div>

    <!-- Centered Search Form -->
    <div class="header-center">
      <div class="yt-search-form">
        <input type="text" id="adSearchInput" class="yt-search-input" placeholder="Search advertised gear, services, cameras, masterclasses..." oninput="handleAdSearch(this.value)">
        <button class="yt-search-btn">🔍</button>
      </div>
    </div>

    <div class="header-right">
      <a href="advertise.php" class="btn-ig-gradient" style="padding: 7px 16px; font-size: 12px;">+ Launch $300/Wk Ad</a>
      <a href="advertiser_dashboard.php" class="icon-button">📊 Advertiser Portal</a>
      <a href="index.php" class="icon-button">← Back to Feed</a>
    </div>
  </header>

  <div class="ad-market-container">
    
    <!-- Hero Header -->
    <div class="ad-market-hero">
      <div>
        <div style="font-size: 11px; font-weight: 800; color: #fbbf24; text-transform: uppercase;">Verified Platform Advertisements</div>
        <h1 style="font-size: 26px; font-weight: 900; color: white; margin-top: 2px;">Cinema & Creative Marketplace</h1>
        <p style="font-size: 13px; color: var(--text-muted); max-width: 640px; margin-top: 4px;">
          Explore active commercial campaigns, film masterclasses, camera optics, and cinema gear published directly through the ASYVMEDIA $300/week advertising engine.
        </p>
      </div>
      <div style="display: flex; gap: 10px;">
        <a href="advertise.php" class="btn-ig-gradient">Promote Your Brand ($300/Wk)</a>
      </div>
    </div>

    <!-- Category Chips Filter -->
    <div class="category-chips-bar" id="adCategoryChips">
      <button class="cat-chip active" onclick="filterAdCategory('All', this)">All Categories</button>
      <button class="cat-chip" onclick="filterAdCategory('Landscape', this)">Landscape & Drone</button>
      <button class="cat-chip" onclick="filterAdCategory('Street', this)">Street & Documentary</button>
      <button class="cat-chip" onclick="filterAdCategory('Nature', this)">Nature & Optics</button>
      <button class="cat-chip" onclick="filterAdCategory('Architectural', this)">Architectural</button>
      <button class="cat-chip" onclick="filterAdCategory('Commercial', this)">Commercial Products</button>
    </div>

    <!-- Advertisements Grid -->
    <div id="advertisementsGrid" class="ad-grid">
      <div style="padding: 40px; text-align: center; color: var(--text-dim); grid-column: 1 / -1;">
        Loading verified platform advertisements...
      </div>
    </div>

  </div>

  <script>
    let activeAdCategory = 'All';
    let adSearchQuery = '';

    async function loadAdvertisements() {
      const container = document.getElementById('advertisementsGrid');
      let url = `api.php?action=get_public_advertisements&category=${encodeURIComponent(activeAdCategory)}`;
      if (adSearchQuery) {
        url += `&search=${encodeURIComponent(adSearchQuery)}`;
      }

      try {
        const res = await fetch(url);
        const data = await res.json();
        const ads = data.advertisements || [];

        if (ads.length === 0) {
          container.innerHTML = `
            <div style="padding: 60px 20px; text-align: center; color: var(--text-dim); grid-column: 1 / -1; background: #131520; border-radius: var(--radius-lg); border: 1px solid var(--border);">
              <div style="font-size: 38px; margin-bottom: 12px;">📢</div>
              <h3 style="font-size: 18px; font-weight: 800; color: white;">No Active Advertisements in this Category</h3>
              <p style="font-size: 13px; color: var(--text-muted); max-width: 500px; margin: 6px auto 18px;">
                Be the first to promote your cinema optics, gear, or services to visual storytellers!
              </p>
              <a href="advertise.php" class="btn-ig-gradient">Launch a $300/Wk Campaign</a>
            </div>
          `;
          return;
        }

        container.innerHTML = ads.map(ad => `
          <div class="ad-card">
            <div class="ad-card-media">
              <span class="ad-sponsored-tag">SPONSORED</span>
              <img src="${escapeHtml(ad.image_url)}" alt="${escapeHtml(ad.campaign_title)}" onerror="this.src='https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1200'">
            </div>
            <div class="ad-card-content">
              <div class="ad-product-name">${escapeHtml(ad.product_name)} &bull; ${escapeHtml(ad.country_name || 'Global')}</div>
              <h3 class="ad-title">${escapeHtml(ad.campaign_title)}</h3>
              <p class="ad-desc">${escapeHtml(ad.campaign_description)}</p>
              
              <div style="margin-bottom: 14px;">
                <button class="btn-ig-gradient" style="width: 100%; justify-content: center; padding: 10px; font-size: 13px;" onclick="handleAdClick(${ad.id}, '${escapeHtml(ad.destination_url)}')">
                  Learn More / Visit Offer ↗
                </button>
              </div>

              <div class="ad-meta-row">
                <span class="ad-business-name">🏢 ${escapeHtml(ad.business_name || ad.contact_name)}</span>
                <span style="color: var(--text-dim); font-size: 11px;">Category: ${escapeHtml(ad.target_category)}</span>
              </div>
            </div>
          </div>
        `).join('');

      } catch (err) {
        container.innerHTML = `<div style="padding: 40px; text-align: center; color: #fca5a5; grid-column: 1 / -1;">Failed to load advertisements.</div>`;
      }
    }

    function filterAdCategory(cat, btn) {
      activeAdCategory = cat;
      document.querySelectorAll('#adCategoryChips .cat-chip').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      loadAdvertisements();
    }

    function handleAdSearch(query) {
      adSearchQuery = query.trim();
      loadAdvertisements();
    }

    function handleAdClick(adId, destUrl) {
      // Record verified click in database
      const fd = new FormData();
      fd.append('ad_id', adId);
      fetch('api.php?action=record_ad_click', { method: 'POST', body: fd }).catch(() => {});
      
      // Open destination URL in new tab
      window.open(destUrl, '_blank', 'noopener,noreferrer');
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    document.addEventListener('DOMContentLoaded', loadAdvertisements);
  </script>
</body>
</html>
