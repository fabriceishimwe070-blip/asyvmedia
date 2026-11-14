<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

$currUser = getCurrentUser();
$roleParam = $_GET['role'] ?? 'member';
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sign In — ASYVMEDIA Studio</title>
  <link rel="stylesheet" href="style.css">
  <style>
    .auth-container {
      max-width: 480px;
      margin: 60px auto;
      padding: 0 20px;
    }
    .auth-card {
      background: #131520;
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 36px;
      box-shadow: var(--shadow-lg);
    }
    .role-switcher-grid {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 8px;
      margin-bottom: 24px;
    }
    .role-btn {
      padding: 10px 8px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid var(--border);
      color: var(--text-muted);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      text-align: center;
      transition: all 0.2s;
    }
    .role-btn.active {
      background: var(--ig-gradient);
      color: white;
      border-color: transparent;
    }
    .demo-creds-box {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px 14px;
      margin-bottom: 20px;
      font-size: 11px;
      color: var(--text-dim);
    }
    .demo-fill-btn {
      background: none;
      border: 1px dashed var(--ig-pink);
      color: var(--ig-pink);
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 700;
      cursor: pointer;
      margin-top: 6px;
    }
  </style>
  <?php require_once __DIR__ . '/theme_head.php'; ?>
</head>
<body>

  <!-- Top Header -->
  <header class="yt-header">
    <div class="header-left">
      <a href="index.php" class="brand-badge">
        <div class="brand-logo-icon">A</div>
        <div>
          <span class="brand-title">ASYVMEDIA</span>
          <span class="brand-region-tag">AUTHENTICATION</span>
        </div>
      </a>
    </div>

    <div class="header-right">
      <?php $asyvThemeUi = 'header'; require __DIR__ . '/theme_selector.php'; ?>
      <a href="index.php" class="icon-button">← Back to Feed</a>
    </div>
  </header>

  <div class="auth-container">
    <div class="auth-card">
      <div style="text-align: center; margin-bottom: 24px;">
        <h1 style="font-size: 24px; font-weight: 900; color: white;">Sign in to ASYVMEDIA</h1>
        <p style="font-size: 13px; color: var(--text-muted); margin-top: 4px;">Choose your role access level</p>
      </div>

      <div class="role-switcher-grid">
        <button class="role-btn <?php echo ($roleParam === 'member') ? 'active' : ''; ?>" id="tabRoleMember" onclick="switchLoginRole('member')">
          🎬 Media Creator
        </button>
        <button class="role-btn <?php echo ($roleParam === 'admin') ? 'active' : ''; ?>" id="tabRoleAdmin" onclick="switchLoginRole('admin')">
          🛡️ Admin
        </button>
        <button class="role-btn <?php echo ($roleParam === 'public') ? 'active' : ''; ?>" id="tabRolePublic" onclick="switchLoginRole('public')">
          👥 Viewer
        </button>
      </div>

      <!-- Quick Demo Credentials Box -->
      <div class="demo-creds-box" id="demoCredsBox">
        <div style="font-weight: 800; color: white; margin-bottom: 2px;">⚡ One-Click Demo Access</div>
        <div id="demoCredsLabel">Creator: Elena Vance (@elenavance) / Password: 123456</div>
        <button type="button" class="demo-fill-btn" onclick="fillDemoCreds()">Auto-Fill These Credentials</button>
      </div>

      <!-- Member & Admin Login Form -->
      <form id="authFormStandard" onsubmit="handleAuthSubmit(event)">
        <div class="form-group">
          <label class="form-label">Username or Email</label>
          <input type="text" id="loginUsername" class="form-input" placeholder="username or email" required>
        </div>
        <div class="form-group">
          <label class="form-label">Password</label>
          <input type="password" id="loginPassword" class="form-input" placeholder="••••••••" required>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; font-size: 12px;">
          <span style="color: var(--text-dim); font-size: 11px;">Password assistance</span>
          <a href="forgot-password.php" style="color: var(--ig-pink); font-weight: 700; text-decoration: none;">Forgot password?</a>
        </div>
        <button type="submit" id="btnSubmitAuth" class="btn-ig-gradient" style="width: 100%; justify-content: center; padding: 12px; margin-top: 4px;">
          Sign In
        </button>
      </form>

      <!-- Public Fast Login Form -->
      <form id="authFormPublic" style="display: none;" onsubmit="handlePublicAuthSubmit(event)">
        <div class="form-group">
          <label class="form-label">Your Name</label>
          <input type="text" id="publicNameInput" class="form-input" placeholder="e.g. Alex Rivera" required>
        </div>
        <p style="font-size: 11px; color: var(--text-dim); margin-bottom: 12px;">
          Public viewers only enter their name to like, comment, and save media.
        </p>
        <button type="submit" class="btn-ig-gradient" style="width: 100%; justify-content: center; padding: 12px;">
          Start Exploring as Viewer
        </button>
      </form>

      <div style="text-align: center; margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--border);">
        <span style="font-size: 12px; color: var(--text-dim);">Creator accounts are created by the administrator.</span>
      </div>
    </div>
  </div>

  <script>
    let currentRole = '<?php echo $roleParam; ?>';

    function switchLoginRole(role) {
      currentRole = role;
      document.getElementById('tabRoleMember').classList.toggle('active', role === 'member');
      document.getElementById('tabRoleAdmin').classList.toggle('active', role === 'admin');
      document.getElementById('tabRolePublic').classList.toggle('active', role === 'public');

      if (role === 'public') {
        document.getElementById('authFormStandard').style.display = 'none';
        document.getElementById('authFormPublic').style.display = 'block';
        document.getElementById('demoCredsBox').style.display = 'none';
      } else {
        document.getElementById('authFormStandard').style.display = 'block';
        document.getElementById('authFormPublic').style.display = 'none';
        document.getElementById('demoCredsBox').style.display = 'block';

        if (role === 'admin') {
          document.getElementById('demoCredsLabel').innerText = 'Admin: admin123 / Password: 123456';
        } else {
          document.getElementById('demoCredsLabel').innerText = 'Creator: Elena Vance (@elenavance) / Password: 123456';
        }
      }
    }

    function fillDemoCreds() {
      if (currentRole === 'admin') {
        document.getElementById('loginUsername').value = 'admin123';
        document.getElementById('loginPassword').value = '123456';
      } else {
        document.getElementById('loginUsername').value = 'elenavance';
        document.getElementById('loginPassword').value = '123456';
      }
    }

    async function handleAuthSubmit(e) {
      e.preventDefault();
      const u = document.getElementById('loginUsername').value.trim();
      const p = document.getElementById('loginPassword').value;

      const fd = new FormData();
      fd.append('username', u);
      fd.append('identifier', u);
      fd.append('password', p);

      const action = (currentRole === 'admin') ? 'admin_login' : 'login';
      const res = await fetch(`api.php?action=${action}`, { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        if (currentRole === 'admin') window.location.href = 'admin.php';
        else window.location.href = data.redirect || 'member.php';
      } else {
        alert(data.error || 'Authentication failed.');
      }
    }

    async function handlePublicAuthSubmit(e) {
      e.preventDefault();
      const name = document.getElementById('publicNameInput').value.trim();
      const fd = new FormData();
      fd.append('name', name);
      const res = await fetch('api.php?action=public_login', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        window.location.href = 'index.php';
      } else {
        alert(data.error || 'Failed to sign in.');
      }
    }

    document.addEventListener('DOMContentLoaded', () => {
      switchLoginRole(currentRole);
    });
  </script>
</body>
</html>