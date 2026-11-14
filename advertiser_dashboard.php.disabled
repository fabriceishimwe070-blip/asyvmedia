<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

$currentUser = getCurrentUser();
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Advertiser Campaign Control — ASYVMEDIA</title>
  <link rel="stylesheet" href="style.css">
  <style>
    .dashboard-container {
      max-width: 1300px;
      margin: 30px auto;
      padding: 0 24px;
    }
    .ad-card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 28px;
    }
    .ad-stat-box {
      background: #131520;
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 20px;
    }
    .ad-stat-title {
      font-size: 11px;
      font-weight: 800;
      color: var(--text-dim);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .ad-stat-num {
      font-size: 28px;
      font-weight: 900;
      color: white;
      margin-top: 6px;
    }
    .campaign-table-card {
      background: #131520;
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      overflow: hidden;
      box-shadow: var(--shadow-sm);
    }
    .campaign-table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
      font-size: 13px;
    }
    .campaign-table th, .campaign-table td {
      padding: 14px 18px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.04);
    }
    .campaign-table th {
      background: var(--bg-sidebar);
      color: var(--text-dim);
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .badge-status {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .status-active { background: rgba(16, 185, 129, 0.2); color: #34d399; }
    .status-pending { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
    .status-expired { background: rgba(239, 68, 68, 0.2); color: #f87171; }
    .btn-renew {
      background: var(--ig-gradient);
      border: none;
      color: white;
      padding: 6px 14px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 800;
      cursor: pointer;
      transition: all 0.2s;
    }
    .btn-renew:hover {
      box-shadow: 0 4px 12px rgba(220, 39, 67, 0.4);
      transform: translateY(-1px);
    }
  </style>
</head>
<body>

  <!-- Top Header -->
  <header class="yt-header">
    <div class="header-left">
      <a href="index.php" class="brand-badge">
        <div class="brand-logo-icon">📊</div>
        <div>
          <span class="brand-title">ASYVMEDIA</span>
          <span class="brand-region-tag">ADVERTISER PORTAL</span>
        </div>
      </a>
    </div>

    <div class="header-right">
      <a href="advertisements.php" class="icon-button" style="color: #fbbf24;">📢 Marketplace</a>
      <a href="advertise.php" class="btn-ig-gradient" style="padding: 6px 16px; font-size: 12px;">+ New Campaign</a>
      <a href="index.php" class="icon-button">← Back to Feed</a>
    </div>
  </header>

  <div class="dashboard-container">
    
    <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 24px; flex-wrap: wrap; gap: 14px;">
      <div>
        <div style="font-size: 11px; font-weight: 800; color: var(--ig-pink); text-transform: uppercase;">Campaign Performance Directory</div>
        <h1 style="font-size: 26px; font-weight: 900; color: white;">Advertising Management & Renewals</h1>
      </div>
      <div style="display: flex; gap: 10px;">
        <a href="advertisements.php" class="icon-button">Browse Public Marketplace</a>
        <a href="advertise.php" class="btn-ig-gradient">Launch $300/Wk Campaign</a>
      </div>
    </div>

    <!-- Analytics Cards -->
    <div class="ad-card-grid">
      <div class="ad-stat-box">
        <div class="ad-stat-title">Total Campaigns</div>
        <div class="ad-stat-num" id="totalCampaignsNum">...</div>
      </div>
      <div class="ad-stat-box">
        <div class="ad-stat-title" style="color: #34d399;">Active Live Campaigns</div>
        <div class="ad-stat-num" style="color: #34d399;" id="activeCampaignsNum">...</div>
      </div>
      <div class="ad-stat-box">
        <div class="ad-stat-title" style="color: #38bdf8;">Total Ad Impressions</div>
        <div class="ad-stat-num" style="color: #38bdf8;" id="totalImpressionsNum">...</div>
      </div>
      <div class="ad-stat-box">
        <div class="ad-stat-title" style="color: #f43f5e;">Verified Clicks</div>
        <div class="ad-stat-num" style="color: #f43f5e;" id="totalClicksNum">...</div>
      </div>
      <div class="ad-stat-box">
        <div class="ad-stat-title" style="color: #f87171;">Expired Campaigns</div>
        <div class="ad-stat-num" style="color: #f87171;" id="expiredCampaignsNum">...</div>
      </div>
    </div>

    <!-- Campaigns Table -->
    <div class="campaign-table-card">
      <div style="padding: 16px 20px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; background: var(--bg-sidebar);">
        <h3 style="font-size: 14px; font-weight: 800; color: white;">Campaign Performance & Status Log</h3>
        <span style="font-size: 11px; color: var(--text-dim);">Live Database Engine</span>
      </div>

      <div style="overflow-x: auto;">
        <table class="campaign-table">
          <thead>
            <tr>
              <th>ID & Creative</th>
              <th>Campaign Title</th>
              <th>Duration</th>
              <th>Investment</th>
              <th>Impressions & Clicks</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="advertiserCampaignsTbody">
            <tr><td colspan="7" style="text-align: center; color: var(--text-dim); padding: 30px;">Loading campaigns...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

  </div>

  <!-- Renewal Modal -->
  <div class="modal-backdrop" id="modalRenewCampaign" style="display: none;">
    <div class="modal-dialog">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: white;">🔄 Renew Advertising Campaign</span>
        <button onclick="closeRenewModal()" style="background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer;">✕</button>
      </div>
      <form onsubmit="handleConfirmRenewal(event)" style="padding: 24px;">
        <input type="hidden" id="renewCampaignId" value="">
        <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 14px;">
          Renewing this campaign will grant it an immediate new advertising duration and reactivate it on the public platform.
        </p>

        <div class="form-group">
          <label class="form-label">Select Extension Duration ($300 / 7 Days)</label>
          <select id="renewDurationWeeks" class="form-select" onchange="updateRenewTotal(this.value)">
            <option value="1">1 Week (7 Days) — $300 USD</option>
            <option value="2">2 Weeks (14 Days) — $600 USD</option>
            <option value="3">3 Weeks (21 Days) — $900 USD</option>
            <option value="4">4 Weeks (28 Days) — $1,200 USD</option>
          </select>
        </div>

        <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid var(--border); border-radius: 8px; padding: 14px; margin: 16px 0;">
          <div style="font-size: 11px; font-weight: 800; color: var(--ig-pink); text-transform: uppercase;">Renewal Total:</div>
          <div style="font-size: 24px; font-weight: 900; color: white;" id="renewTotalDisplay">$300 USD</div>
        </div>

        <button type="submit" class="btn-ig-gradient" style="width: 100%; justify-content: center; margin-top: 10px;">
          Confirm Payment & Renew Campaign
        </button>
      </form>
    </div>
  </div>

  <script>
    let myCampaigns = [];

    async function loadCampaigns() {
      try {
        const res = await fetch('api.php?action=get_advertiser_campaigns');
        const data = await res.json();
        myCampaigns = data.campaigns || [];

        let totalImpr = 0;
        let totalClicks = 0;
        let activeCount = 0;
        let expiredCount = 0;

        myCampaigns.forEach(c => {
          totalImpr += parseInt(c.impressions_count || 0);
          totalClicks += parseInt(c.clicks_count || 0);
          if (c.campaign_status === 'active') activeCount++;
          if (c.campaign_status === 'expired' || c.is_expired) expiredCount++;
        });

        document.getElementById('totalCampaignsNum').innerText = myCampaigns.length;
        document.getElementById('activeCampaignsNum').innerText = activeCount;
        document.getElementById('totalImpressionsNum').innerText = totalImpr.toLocaleString();
        document.getElementById('totalClicksNum').innerText = totalClicks.toLocaleString();
        document.getElementById('expiredCampaignsNum').innerText = expiredCount;

        const tbody = document.getElementById('advertiserCampaignsTbody');
        if (myCampaigns.length === 0) {
          tbody.innerHTML = `
            <tr>
              <td colspan="7" style="text-align: center; color: var(--text-dim); padding: 40px;">
                No campaigns registered yet. <a href="advertise.php" style="color: var(--ig-pink); font-weight: 700;">Launch your first ad</a>.
              </td>
            </tr>
          `;
          return;
        }

        tbody.innerHTML = myCampaigns.map(c => {
          const isExp = (c.campaign_status === 'expired' || c.is_expired);
          const statusClass = isExp ? 'status-expired' : (c.campaign_status === 'active' ? 'status-active' : 'status-pending');
          const statusText = isExp ? 'EXPIRED' : c.campaign_status.toUpperCase();

          return `
            <tr>
              <td>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <img src="${escapeHtml(c.image_url)}" style="width: 50px; height: 35px; border-radius: 6px; object-fit: cover;" onerror="this.src='https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1200'">
                  <span style="font-family: monospace; color: var(--text-dim);">#${c.id}</span>
                </div>
              </td>
              <td>
                <div style="font-weight: 700; color: white;">${escapeHtml(c.campaign_title)}</div>
                <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(c.product_name)} &bull; ${escapeHtml(c.country_name || '')}</div>
              </td>
              <td>
                <div style="color: white; font-weight: 700;">${c.duration_weeks} Week(s)</div>
                <div style="font-size: 11px; color: var(--text-dim);">Ends: ${escapeHtml(c.end_date)}</div>
              </td>
              <td>
                <div style="font-weight: 800; color: white;">$${Number(c.total_amount).toLocaleString()} USD</div>
                <div style="font-size: 10px; color: #10b981;">$300 / week rate</div>
              </td>
              <td>
                <div style="font-size: 12px; color: white;">👁 ${Number(c.impressions_count).toLocaleString()} &bull; 👆 ${Number(c.clicks_count).toLocaleString()}</div>
                <div style="font-size: 11px; color: var(--text-dim);">CTR: ${c.ctr || 0}%</div>
              </td>
              <td>
                <span class="badge-status ${statusClass}">${statusText}</span>
              </td>
              <td>
                ${isExp ? `<button class="btn-renew" onclick="openRenewModal(${c.id})">🔄 Renew Now</button>` : `<span style="font-size: 11px; color: #34d399; font-weight: 700;">Active</span>`}
              </td>
            </tr>
          `;
        }).join('');

      } catch (err) {
        console.error(err);
      }
    }

    function openRenewModal(id) {
      document.getElementById('renewCampaignId').value = id;
      document.getElementById('modalRenewCampaign').style.display = 'flex';
    }

    function closeRenewModal() {
      document.getElementById('modalRenewCampaign').style.display = 'none';
    }

    function updateRenewTotal(weeks) {
      const total = parseInt(weeks) * 300;
      document.getElementById('renewTotalDisplay').innerText = `$${total} USD`;
    }

    async function handleConfirmRenewal(e) {
      e.preventDefault();
      const id = document.getElementById('renewCampaignId').value;
      const weeks = document.getElementById('renewDurationWeeks').value;

      const fd = new FormData();
      fd.append('campaign_id', id);
      fd.append('duration_weeks', weeks);

      try {
        const res = await fetch('api.php?action=renew_ad_campaign', { method: 'POST', body: fd });
        const data = await res.json();
        if (data.success) {
          alert(`🎉 Campaign #${id} successfully renewed!\nReceipt: ${data.renewal_receipt}`);
          closeRenewModal();
          loadCampaigns();
        } else {
          alert(data.error || 'Failed to renew campaign.');
        }
      } catch (err) {
        alert('Network error during renewal.');
      }
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    document.addEventListener('DOMContentLoaded', loadCampaigns);
  </script>
</body>
</html>
