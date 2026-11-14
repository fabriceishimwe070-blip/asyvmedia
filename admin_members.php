<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

// Administrator only
if (!isAdmin()) {
  header('Location: login.php');
  exit;
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Register Members — ASYVMEDIA Admin</title>
  <link rel="stylesheet" href="style.css">
  <style>
    .am-wrap { max-width: 980px; margin: 0 auto; padding: 24px 16px 60px; }
    .am-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; gap: 12px; flex-wrap: wrap; }
    .am-title { font-size: 22px; font-weight: 800; color: #fff; }
    .am-card { background: var(--bg-card); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 20px; margin-bottom: 24px; }
    .am-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
    .am-msg { font-size: 13px; margin-top: 12px; }
    .am-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .am-table th { text-align: left; color: var(--text-dim); font-size: 11px; text-transform: uppercase; padding: 8px 10px; border-bottom: 1px solid var(--border); }
    .am-table td { padding: 10px; border-bottom: 1px solid rgba(255,255,255,.05); color: var(--text-main); }
    .am-scroll { overflow-x: auto; }
  </style>
  <?php require_once __DIR__ . '/theme_head.php'; ?>
</head>
<body>
  <div class="am-wrap">
    <div class="am-top">
      <h1 class="am-title">Register Members</h1>
      <div style="display:flex; gap:8px; align-items:center;">
        <?php $asyvThemeUi = 'header'; require __DIR__ . '/theme_selector.php'; ?>
        <a href="admin.php" class="icon-button">← Admin Center</a>
        <a href="index.php" class="icon-button">Home</a>
      </div>
    </div>

    <div class="am-card">
      <p style="font-size:12px; color: var(--text-muted); margin-bottom:14px;">
        Only you can create member accounts. A registered member can sign in at the member login, upload and publish media, chat, go live and use all member features.
      </p>
      <form id="createMemberForm" onsubmit="createMember(event)">
        <div class="am-grid">
          <div class="form-group"><label class="form-label">Full name</label><input class="form-input" name="name" required></div>
          <div class="form-group"><label class="form-label">Username</label><input class="form-input" name="username" placeholder="letters, numbers, . _ -" required></div>
          <div class="form-group"><label class="form-label">Email</label><input class="form-input" type="email" name="email" required></div>
          <div class="form-group"><label class="form-label">Password (min 6)</label><input class="form-input" type="text" name="password" minlength="6" required></div>
          <div class="form-group"><label class="form-label">Specialty</label>
            <select class="form-select" name="specialty">
              <option>Cinematographer</option><option>Photographer</option><option>Director</option>
              <option>Editor</option><option>Drone Pilot</option><option>Producer</option>
            </select>
          </div>
        </div>
        <button type="submit" class="btn-ig-gradient" id="createBtn">Register Member</button>
        <div class="am-msg" id="createMsg"></div>
      </form>
    </div>

    <div class="am-card">
      <h2 style="font-size:16px; font-weight:800; color:#fff; margin-bottom:12px;">Registered members</h2>
      <div class="am-scroll">
        <table class="am-table">
          <thead><tr><th>Name</th><th>Username</th><th>Email</th><th>Role</th><th>Posts</th><th></th></tr></thead>
          <tbody id="memberRows"><tr><td colspan="6" style="color: var(--text-dim);">Loading...</td></tr></tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    function esc(s) { return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

    async function loadMembers() {
      const body = document.getElementById('memberRows');
      try {
        const res = await fetch('api.php?action=admin_get_users');
        const data = await res.json();
        const users = (data.users || []).filter(u => u.role === 'member' || u.role === 'admin');
        if (!users.length) { body.innerHTML = '<tr><td colspan="6" style="color: var(--text-dim);">No members yet.</td></tr>'; return; }
        body.innerHTML = users.map(u => `
          <tr>
            <td>${esc(u.name)}</td><td>${esc(u.username)}</td><td>${esc(u.email)}</td>
            <td>${esc(u.role)}</td><td>${Number(u.posts_count || 0)}</td>
            <td>${u.role === 'member' ? `<button class="btn-danger-sm" onclick="removeMember(${Number(u.id)})">Remove</button>` : ''}</td>
          </tr>`).join('');
      } catch (err) {
        body.innerHTML = '<tr><td colspan="6" style="color:#fca5a5;">Failed to load members.</td></tr>';
      }
    }

    async function createMember(e) {
      e.preventDefault();
      const btn = document.getElementById('createBtn');
      const msg = document.getElementById('createMsg');
      btn.disabled = true; msg.textContent = '';
      try {
        const res = await fetch('api.php?action=admin_create_member', { method: 'POST', body: new FormData(e.target) });
        const data = await res.json();
        if (data.success) {
          msg.style.color = '#4ade80';
          msg.textContent = data.message;
          e.target.reset();
          loadMembers();
        } else {
          msg.style.color = '#fca5a5';
          msg.textContent = data.error || 'Could not register member.';
        }
      } catch (err) {
        msg.style.color = '#fca5a5';
        msg.textContent = 'Network error.';
      } finally { btn.disabled = false; }
    }

    async function removeMember(id) {
      if (!confirm('Remove this member account?')) return;
      const fd = new FormData(); fd.append('user_id', id);
      const res = await fetch('api.php?action=admin_delete_user', { method: 'POST', body: fd });
      const data = await res.json();
      if (!data.success) alert(data.error || 'Could not remove member.');
      loadMembers();
    }

    loadMembers();
  </script>
</body>
</html>