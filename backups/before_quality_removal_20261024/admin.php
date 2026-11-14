<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

$currUser = getCurrentUser();
if (!$currUser || $currUser['role'] !== 'admin') {
    header('Location: login.php?role=admin');
    exit;
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Admin Super-Control Center — ASYVMEDIA</title>
  <link rel="stylesheet" href="style.css">
  <style>
    .admin-container {
      max-width: 1440px;
      margin: 28px auto;
      padding: 0 24px;
    }
    .admin-stat-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 28px;
    }
    .admin-stat-card {
      background: #131520;
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 18px 20px;
    }
    .admin-stat-title {
      font-size: 11px;
      font-weight: 800;
      color: var(--text-dim);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .admin-stat-num {
      font-size: 26px;
      font-weight: 900;
      color: white;
      margin-top: 6px;
    }
    .admin-tabs-bar {
      display: flex;
      gap: 10px;
      margin-bottom: 24px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 12px;
    }
    .admin-tab-btn {
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: var(--text-muted);
      padding: 9px 20px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
    }
    .admin-tab-btn.active {
      background: var(--ig-pink);
      color: white;
      border-color: var(--ig-pink);
    }
    .admin-section {
      background: #131520;
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 24px;
      margin-bottom: 24px;
    }
  </style>
</head>
<body>

  <!-- Top Header -->
  <header class="yt-header">
    <div class="header-left">
      <a href="index.php" class="brand-badge">
        <div class="brand-logo-icon">🛡️</div>
        <div>
          <span class="brand-title">ASYVMEDIA</span>
          <span class="brand-region-tag">ADMIN SUPER-CONTROL</span>
        </div>
      </a>
    </div>

    <div class="header-right">
      <a href="live.php" class="icon-button" style="color: #ef4444;">🔴 Live Console</a>
      <a href="admin_members.php" class="icon-button" style="color: #38bdf8;">➕ Register Members</a>
      <a href="member.php" class="icon-button">🎬 Creator Studio</a>
      <a href="index.php" class="icon-button">← Back to Feed</a>
      <button class="icon-button" onclick="handleAdminLogout()">Sign Out</button>
    </div>
  </header>

  <div class="admin-container">
    
    <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 24px; flex-wrap: wrap; gap: 14px;">
      <div>
        <div style="font-size: 11px; font-weight: 800; color: #fb7185; text-transform: uppercase;">Super-Administrator Operations</div>
        <h1 style="font-size: 26px; font-weight: 900; color: white;">Executive Oversight & Financial Control</h1>
      </div>
      <div style="display: flex; gap: 10px;">
        <button class="btn-ig-gradient" onclick="openBroadcastModal()">📢 Global Announcement</button>
      </div>
    </div>

    <!-- Analytics Dashboard Cards -->
    <div class="admin-stat-grid">
      <div class="admin-stat-card">
        <div class="admin-stat-title">Total Users</div>
        <div class="admin-stat-num" id="statTotalUsers">...</div>
      </div>
      <div class="admin-stat-card">
        <div class="admin-stat-title" style="color: #38bdf8;">Media Members</div>
        <div class="admin-stat-num" style="color: #38bdf8;" id="statMemberUsers">...</div>
      </div>
      <div class="admin-stat-card">
        <div class="admin-stat-title">Total Productions</div>
        <div class="admin-stat-num" id="statTotalPosts">...</div>
      </div>
      <div class="admin-stat-card">
        <div class="admin-stat-title" style="color: #34d399;">Creator Net Earnings</div>
        <div class="admin-stat-num" style="color: #34d399;" id="statCreatorEarnings">$0.00</div>
      </div>
      <div class="admin-stat-card">
        <div class="admin-stat-title" style="color: #f43f5e;">Platform Net Profit</div>
        <div class="admin-stat-num" style="color: #f43f5e;" id="statPlatformProfit">$0.00</div>
      </div>
    </div>

    <!-- Admin Tabs -->
    <div class="admin-tabs-bar">
      <button class="admin-tab-btn active" id="tabMonetization" onclick="switchAdminTab('monetization')">💰 Payouts & Monetization</button>
      <button class="admin-tab-btn" id="tabUsers" onclick="switchAdminTab('users')">👥 User Directory</button>
      <button class="admin-tab-btn" id="tabAudit" onclick="switchAdminTab('audit')">📜 Financial Audit Logs</button>
      <button class="admin-tab-btn" id="tabEngine" onclick="switchAdminTab('engine')"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg> Quality Engine</button>
      <button class="admin-tab-btn" id="tabDownloads" onclick="switchAdminTab('downloads')"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg> Download Access</button>
    </div>

    <!-- Engine requirement banner (only shown when FFmpeg is missing) -->
    <div id="engineBanner" style="display: none;"></div>

    <!-- TAB 1: MONETIZATION & PAYOUTS -->
    <div class="admin-section" id="secMonetization">
      <h3 style="font-size: 16px; font-weight: 800; color: white; margin-bottom: 16px;">Pending Creator Payout Requests (Min $50.00)</h3>
      <div style="overflow-x: auto;">
        <table class="media-table">
          <thead>
            <tr>
              <th>Ref</th>
              <th>Creator</th>
              <th>Amount</th>
              <th>Account Details</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="adminPayoutsTbody">
            <tr><td colspan="6" style="text-align: center; color: var(--text-dim); padding: 30px;">Loading payouts...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- TAB 2: USERS -->
    <div class="admin-section" id="secUsers" style="display: none;">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 16px;">
        <h3 style="font-size: 16px; font-weight: 800; color: white;">Platform User Accounts</h3>
        <a href="admin_members.php" class="btn-ig-gradient" style="padding: 7px 16px; font-size: 12px;">➕ Register New Member</a>
      </div>
      <div style="overflow-x: auto;">
        <table class="media-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Username</th>
              <th>Role</th>
              <th>Subscribers</th>
              <th>Posts</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="adminUsersTbody">
            <tr><td colspan="6" style="text-align: center; color: var(--text-dim); padding: 30px;">Loading users...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- TAB 3: AUDIT LOGS -->
    <div class="admin-section" id="secAudit" style="display: none;">
      <h3 style="font-size: 16px; font-weight: 800; color: white; margin-bottom: 16px;">Financial & Admin Action Audit Trail</h3>
      <div style="overflow-x: auto;">
        <table class="media-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Admin</th>
              <th>Action</th>
              <th>Target</th>
              <th>IP Address</th>
              <th>Timestamp</th>
            </tr>
          </thead>
          <tbody id="adminAuditTbody">
            <tr><td colspan="6" style="text-align: center; color: var(--text-dim); padding: 30px;">Loading audit trail...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- TAB 5: QUALITY ENGINE -->
    <div class="admin-section" id="secEngine" style="display: none;">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px;">
        <h3 style="font-size: 16px; font-weight: 800; color: white;">Video Quality Engine (FFmpeg)</h3>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <button class="btn-ig-gradient" style="padding: 6px 14px; font-size: 12px;" onclick="refreshEngineStatus(true)">Re-check FFmpeg</button>
          <button class="btn-ig-gradient" style="padding: 6px 14px; font-size: 12px;" onclick="backfillQualityQueue()">Register older videos</button>
          <button class="btn-ig-gradient" style="padding: 6px 14px; font-size: 12px;" onclick="processQualityQueue()">Process queue now</button>
        </div>
      </div>
      <div id="engineStatusBox" style="font-size: 12px; color: var(--text-muted); line-height: 1.6;"></div>
      <div style="overflow-x: auto; margin-top: 18px;">
        <table class="media-table">
          <thead>
            <tr>
              <th>Job</th>
              <th>Production</th>
              <th>Source measured</th>
              <th>Status</th>
              <th>Progress</th>
              <th>Ready</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody id="engineQueueTbody">
            <tr><td colspan="7" style="text-align: center; color: var(--text-dim); padding: 30px;">Loading transcode queue...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- TAB 6: DOWNLOAD ACCESS & ACTIVITY -->
    <div class="admin-section" id="secDownloads" style="display: none;">
      <h3 style="font-size: 16px; font-weight: 800; color: white; margin-bottom: 6px;">Subscription requests for download access</h3>
      <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 16px;">Only viewers you accept here can download productions. Your message is delivered to them as a notification.</p>
      <div style="overflow-x: auto;">
        <table class="media-table">
          <thead>
            <tr>
              <th>Name / Email</th>
              <th>Account</th>
              <th>Status</th>
              <th>Downloads</th>
              <th>Requested</th>
              <th>Decision</th>
            </tr>
          </thead>
          <tbody id="dlRequestsTbody">
            <tr><td colspan="6" style="text-align: center; color: var(--text-dim); padding: 30px;">Loading requests...</td></tr>
          </tbody>
        </table>
      </div>

      <h3 style="font-size: 16px; font-weight: 800; color: white; margin: 26px 0 6px;">Download activity</h3>
      <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 16px;">Every file that left the platform, with who took it and which quality.</p>
      <div style="overflow-x: auto;">
        <table class="media-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>Production</th>
              <th>Quality</th>
              <th>File</th>
              <th>Size</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody id="dlLogsTbody">
            <tr><td colspan="7" style="text-align: center; color: var(--text-dim); padding: 30px;">Loading downloads...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

  </div>
  <script>
    function switchAdminTab(tab) {
      document.getElementById('tabMonetization').classList.toggle('active', tab === 'monetization');
      document.getElementById('tabUsers').classList.toggle('active', tab === 'users');
      document.getElementById('tabAudit').classList.toggle('active', tab === 'audit');
      document.getElementById('tabEngine').classList.toggle('active', tab === 'engine');
      document.getElementById('tabDownloads').classList.toggle('active', tab === 'downloads');

      document.getElementById('secMonetization').style.display = (tab === 'monetization') ? 'block' : 'none';
      document.getElementById('secUsers').style.display = (tab === 'users') ? 'block' : 'none';
      document.getElementById('secAudit').style.display = (tab === 'audit') ? 'block' : 'none';
      document.getElementById('secEngine').style.display = (tab === 'engine') ? 'block' : 'none';
      document.getElementById('secDownloads').style.display = (tab === 'downloads') ? 'block' : 'none';

      if (tab === 'monetization') loadAdminFinancials();
      if (tab === 'users') loadAdminUsers();
      if (tab === 'audit') loadAdminAudit();
      if (tab === 'engine') { refreshEngineStatus(false); loadTranscodeQueue(); }
      if (tab === 'downloads') { loadDownloadRequests(); loadDownloadLogs(); }
    }

    // One visible warning at the top of the console when FFmpeg is missing,
    // so nobody assumes the quality versions were produced.
    async function checkEngineBanner() {
      try {
        const res = await fetch('api.php?action=media_engine_status');
        const data = await res.json();
        const e = data.engine || {};
        const banner = document.getElementById('engineBanner');
        if (!banner) return;
        if (e.available) {
          banner.style.display = 'none';
          return;
        }
        banner.style.display = 'block';
        banner.innerHTML = `
          <div style="padding: 12px 16px; border: 1px solid rgba(251,191,36,0.5); border-radius: 10px; background: rgba(251,191,36,0.08); color: #fcd34d; font-size: 12px; line-height: 1.6; margin-bottom: 20px;">
            <strong>Video quality processing is not running: FFmpeg is not installed on this server.</strong>
            Players only offer the original master - no resolution is claimed that was never generated.<br>
            ${escapeHtml(e.requirement || '')}
            <button class="btn-ig-gradient" style="margin-left: 10px; padding: 4px 12px; font-size: 11px;" onclick="checkEngineBanner()">Re-check</button>
          </div>`;
      } catch (err) {}
    }

    async function loadAdminStats() {
      try {
        const res = await fetch('api.php?action=admin_get_stats');
        const data = await res.json();
        const s = data.stats;
        if (s) {
          document.getElementById('statTotalUsers').innerText = s.total_users;
          document.getElementById('statMemberUsers').innerText = s.member_users;
          document.getElementById('statTotalPosts').innerText = s.total_posts;
          document.getElementById('statCreatorEarnings').innerText = `$${Number(s.creator_total_earnings).toLocaleString()} USD`;
          document.getElementById('statPlatformProfit').innerText = `$${Number(s.net_platform_revenue).toLocaleString()} USD`;
        }
      } catch (err) {}
    }

    async function loadAdminFinancials() {
      try {
        const res = await fetch('api.php?action=admin_get_financial_overview');
        const data = await res.json();
        const tbody = document.getElementById('adminPayoutsTbody');
        const payouts = data.payout_requests || [];
        if (payouts.length === 0) {
          tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-dim); padding: 30px;">No payout requests.</td></tr>`;
          return;
        }
        tbody.innerHTML = payouts.map(p => `
          <tr>
            <td style="font-family: monospace;">${escapeHtml(p.request_ref)}</td>
            <td><strong>${escapeHtml(p.creator_name)}</strong></td>
            <td><strong>$${Number(p.amount).toFixed(2)} USD</strong></td>
            <td><span style="font-size: 12px; color: var(--text-muted);">${escapeHtml(p.admin_notes || 'Direct details')}</span></td>
            <td><span class="badge-status ${p.status === 'completed' ? 'status-active' : 'status-pending'}">${p.status.toUpperCase()}</span></td>
            <td>
              ${p.status === 'requested' ? `
                <button class="btn-ig-gradient" style="padding: 4px 8px; font-size: 11px;" onclick="processPayout(${p.id}, 'completed')">Disburse</button>
                <button class="btn-danger-sm" onclick="processPayout(${p.id}, 'rejected')">Decline</button>
              ` : `<span style="font-size: 11px; color: var(--text-dim);">Processed</span>`}
            </td>
          </tr>
        `).join('');
      } catch (err) {}
    }

    async function processPayout(id, status) {
      const notes = prompt(`Notes for payout (${status}):`, `Disbursed via bank transfer.`);
      const fd = new FormData();
      fd.append('request_id', id);
      fd.append('status', status);
      fd.append('notes', notes || '');
      await fetch('api.php?action=admin_process_payout', { method: 'POST', body: fd });
      loadAdminFinancials();
      loadAdminStats();
    }

    async function loadAdminUsers() {
      try {
        const res = await fetch('api.php?action=admin_get_users');
        const data = await res.json();
        const tbody = document.getElementById('adminUsersTbody');
        const users = data.users || [];
        tbody.innerHTML = users.map(u => `
          <tr>
            <td><strong>${escapeHtml(u.name)}</strong></td>
            <td>@${escapeHtml(u.username || 'user')}</td>
            <td><span class="badge-status ${u.role === 'admin' ? 'status-expired' : 'status-active'}">${u.role.toUpperCase()}</span></td>
            <td>${Number(u.subscribers_count || 0).toLocaleString()}</td>
            <td>${u.posts_count || 0}</td>
            <td>
              ${u.role !== 'admin' ? `<button class="btn-danger-sm" onclick="deleteUser(${u.id})">Remove</button>` : `<span style="font-size: 11px; color: var(--text-dim);">Super Admin</span>`}
            </td>
          </tr>
        `).join('');
      } catch (err) {}
    }

    async function deleteUser(id) {
      if (!confirm('Permanently remove user?')) return;
      const fd = new FormData();
      fd.append('user_id', id);
      await fetch('api.php?action=admin_delete_user', { method: 'POST', body: fd });
      loadAdminUsers();
      loadAdminStats();
    }

    async function loadAdminAudit() {
      try {
        const res = await fetch('api.php?action=admin_get_audit_logs');
        const data = await res.json();
        const tbody = document.getElementById('adminAuditTbody');
        const logs = data.logs || [];
        if (logs.length === 0) {
          tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-dim); padding: 30px;">No audit logs.</td></tr>`;
          return;
        }
        tbody.innerHTML = logs.map(l => `
          <tr>
            <td>#${l.id}</td>
            <td>${escapeHtml(l.admin_name || 'System / Automated')}</td>
            <td><strong>${escapeHtml(l.action)}</strong></td>
            <td>${escapeHtml(l.target_type)} #${escapeHtml(l.target_id)}</td>
            <td style="font-family: monospace;">${escapeHtml(l.ip_address)}</td>
            <td style="font-size: 11px; color: var(--text-dim);">${escapeHtml(l.created_at)}</td>
          </tr>
        `).join('');
      } catch (err) {}
    }

    async function openBroadcastModal() {
      const title = prompt('Broadcast Title:', '🛡️ Official ASYVMEDIA Announcement');
      if (!title) return;
      const msg = prompt('Broadcast Message Body:');
      if (!msg) return;

      const fd = new FormData();
      fd.append('title', title);
      fd.append('message', msg);
      const res = await fetch('api.php?action=admin_send_broadcast', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        alert(`Announcement delivered to ${data.recipients_count} users.`);
      }
    }

    async function handleAdminLogout() {
      await fetch('api.php?action=logout');
      window.location.href = 'index.php';
    }

    // ================= QUALITY ENGINE (FFmpeg transcode queue) =================
    function adminBytes(n) {
      n = Number(n || 0);
      if (n >= 1073741824) return (n / 1073741824).toFixed(2) + ' GB';
      if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
      return (n / 1024).toFixed(0) + ' KB';
    }

    async function refreshEngineStatus(fresh) {
      const box = document.getElementById('engineStatusBox');
      box.innerHTML = 'Checking the server for FFmpeg...';
      try {
        const res = await fetch('api.php?action=media_engine_status' + (fresh ? '&fresh=1' : ''));
        const data = await res.json();
        const e = data.engine || {};
        if (e.available) {
          box.innerHTML = `
            <div style="padding: 12px 14px; border: 1px solid rgba(34,197,94,0.5); border-radius: 8px; background: rgba(34,197,94,0.08);">
              <strong style="color: #34d399;">FFmpeg detected - quality renditions can be generated.</strong><br>
              ffmpeg: ${escapeHtml(e.ffmpeg_version || '')}<br>
              ffprobe: ${escapeHtml(e.ffprobe_version || '')}<br>
              ffmpeg path: <code style="font-size: 11px;">${escapeHtml(e.ffmpeg_path || '')}</code><br>
              ffprobe path: <code style="font-size: 11px;">${escapeHtml(e.ffprobe_path || '')}</code><br>
              Output folder: <code style="font-size: 11px;">${escapeHtml(e.rendition_dir || '')}</code><br>
              Quality ladder: ${(e.tiers || []).map(t => escapeHtml(t) + 'p').join(' / ')} - produced only when the master is genuinely larger than the tier.
            </div>`;
        } else {
          box.innerHTML = `
            <div style="padding: 12px 14px; border: 1px solid rgba(251,191,36,0.5); border-radius: 8px; background: rgba(251,191,36,0.08); color: #fcd34d;">
              <strong>FFmpeg is NOT available on this server.</strong> No 1080p / 720p / 480p / 360p versions can be produced right now, and the player will only offer the original master - nothing is mislabelled.<br><br>
              ${escapeHtml(e.requirement || '')}<br><br>
              ffmpeg found: ${e.ffmpeg_found ? 'yes' : 'no'} | ffprobe found: ${e.ffprobe_found ? 'yes' : 'no'} | process control (proc_open/exec): ${e.exec_enabled ? 'allowed' : 'BLOCKED by the host'}
            </div>`;
        }
      } catch (err) {
        box.innerHTML = 'The engine status could not be read.';
      }
    }

    async function loadTranscodeQueue() {
      const tbody = document.getElementById('engineQueueTbody');
      try {
        const res = await fetch('api.php?action=admin_get_transcode_queue');
        const data = await res.json();
        const jobs = data.jobs || [];
        if (!jobs.length) {
          tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-dim); padding: 30px;">No video has been registered for quality processing yet. "Register older videos" queues the existing uploads.</td></tr>`;
          return;
        }
        tbody.innerHTML = jobs.map(j => {
          const src = (j.source_width && j.source_height) ? `${j.source_width}x${j.source_height}` : 'not measured';
          const done = (j.done_profiles || '').split(',').filter(Boolean).length;
          const want = (j.wanted_profiles || '').split(',').filter(Boolean).length;
          const pct = Number(j.progress_percent || 0);
          return `
            <tr>
              <td>#${j.id}</td>
              <td><strong>${escapeHtml(j.title)}</strong><br><span style="font-size: 11px; color: var(--text-dim);">post #${j.post_id} - ${escapeHtml(j.creator_name)}</span></td>
              <td>${escapeHtml(src)}<br><span style="font-size: 11px; color: var(--text-dim);">${Number(j.source_duration_seconds || 0).toFixed(0)}s</span></td>
              <td><span class="badge-status ${j.status === 'completed' ? 'status-active' : (j.status === 'failed' || j.status === 'awaiting_ffmpeg' ? 'status-expired' : 'status-pending')}">${escapeHtml(String(j.status).toUpperCase())}</span></td>
              <td><div style="min-width: 90px;"><div style="height: 5px; border-radius: 999px; background: rgba(255,255,255,0.14); overflow: hidden;"><div style="height: 100%; width: ${Math.min(100, Math.max(0, pct))}%; background: linear-gradient(90deg,#38bdf8,#8b5cf6);"></div></div><span style="font-size: 11px; color: var(--text-dim);">${done}/${want} tiers - ${pct}%</span></div></td>
              <td>${Number(j.renditions_ready || 0)}</td>
              <td style="font-size: 11px; color: var(--text-dim); max-width: 320px;">${escapeHtml((j.error_message || j.step_label || '').toString().slice(0, 200))}</td>
            </tr>`;
        }).join('');
      } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-dim); padding: 30px;">The queue could not be read.</td></tr>`;
      }
    }

    async function backfillQualityQueue() {
      const box = document.getElementById('engineStatusBox');
      box.innerHTML = 'Registering existing videos in the queue...';
      const res = await fetch('api.php?action=admin_transcode_backfill', { method: 'POST' });
      const data = await res.json();
      alert(data.message || data.error || 'The queue could not be updated.');
      refreshEngineStatus(true);
      loadTranscodeQueue();
    }

    async function processQualityQueue() {
      const box = document.getElementById('engineStatusBox');
      box.innerHTML = 'Processing queued jobs... this can take a while per video.';
      const res = await fetch('api.php?action=admin_process_transcode_queue', { method: 'POST' });
      const data = await res.json();
      alert(data.message || data.error || 'The queue could not be processed.');
      refreshEngineStatus(false);
      loadTranscodeQueue();
    }

    // ================= DOWNLOAD ACCESS & ACTIVITY =================
    async function loadDownloadRequests() {
      const tbody = document.getElementById('dlRequestsTbody');
      try {
        const res = await fetch('api.php?action=admin_list_download_requests');
        const data = await res.json();
        const rows = data.requests || [];
        if (!rows.length) {
          tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-dim); padding: 30px;">Nobody has asked for download access yet.</td></tr>`;
          return;
        }
        tbody.innerHTML = rows.map(r => `
          <tr>
            <td><strong>${escapeHtml(r.subscriber_name)}</strong><br><span style="font-size: 11px; color: var(--text-muted);">${escapeHtml(r.subscriber_email)}</span></td>
            <td>${escapeHtml(r.account_name)}<br><span style="font-size: 11px; color: var(--text-dim);">@${escapeHtml(r.account_username || 'user')} - ${escapeHtml(r.account_role)}</span></td>
            <td><span class="badge-status ${r.status === 'accepted' ? 'status-active' : (r.status === 'rejected' ? 'status-expired' : 'status-pending')}">${escapeHtml(String(r.status).toUpperCase())}</span>${r.admin_note ? `<br><span style="font-size: 11px; color: var(--text-dim);">Note: ${escapeHtml(r.admin_note)}</span>` : ''}</td>
            <td>${Number(r.downloads_count || 0)}</td>
            <td style="font-size: 11px; color: var(--text-dim);">${escapeHtml(r.requested_at || '')}</td>
            <td>
              <input type="text" id="dlNote-${r.id}" class="form-input" placeholder="Message sent back to the viewer" style="font-size: 12px; margin-bottom: 6px;">
              <button class="btn-ig-gradient" style="padding: 4px 10px; font-size: 11px;" onclick="decideDownloadRequest(${r.id}, 'accepted')">Accept</button>
              <button class="btn-danger-sm" onclick="decideDownloadRequest(${r.id}, 'rejected')">Reject</button>
            </td>
          </tr>`).join('');
      } catch (err) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-dim); padding: 30px;">Requests could not be read.</td></tr>`;
      }
    }

    async function decideDownloadRequest(id, decision) {
      const noteEl = document.getElementById(`dlNote-${id}`);
      const fd = new FormData();
      fd.append('request_id', id);
      fd.append('decision', decision);
      fd.append('message', noteEl ? noteEl.value.trim() : '');
      const res = await fetch('api.php?action=admin_decide_download_request', { method: 'POST', body: fd });
      const data = await res.json();
      if (!data.success) alert(data.error || 'The decision could not be saved.');
      loadDownloadRequests();
    }

    async function loadDownloadLogs() {
      const tbody = document.getElementById('dlLogsTbody');
      try {
        const res = await fetch('api.php?action=admin_download_logs');
        const data = await res.json();
        const rows = data.downloads || [];
        if (!rows.length) {
          tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-dim); padding: 30px;">Nothing has been downloaded yet.</td></tr>`;
          return;
        }
        tbody.innerHTML = rows.map(d => `
          <tr>
            <td style="font-size: 11px; color: var(--text-dim);">${escapeHtml(d.created_at || '')}</td>
            <td><strong>${escapeHtml(d.downloader_name || 'deleted user')}</strong><br><span style="font-size: 11px; color: var(--text-dim);">${escapeHtml(d.downloader_email || '')}</span></td>
            <td>${escapeHtml(d.post_title || 'deleted production')}<br><span style="font-size: 11px; color: var(--text-dim);">by ${escapeHtml(d.creator_name || '-')}</span></td>
            <td>${escapeHtml(d.quality_label || 'Original')}</td>
            <td style="font-family: monospace; font-size: 11px;">${escapeHtml(d.file_name || '')}</td>
            <td>${adminBytes(d.filesize_bytes)}</td>
            <td style="font-family: monospace; font-size: 11px;">${escapeHtml(d.ip_address || '')}</td>
          </tr>`).join('');
      } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-dim); padding: 30px;">Download activity could not be read.</td></tr>`;
      }
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    document.addEventListener('DOMContentLoaded', () => {
      loadAdminStats();
      loadAdminFinancials();
      checkEngineBanner();
    });
  </script>
</body>
</html>