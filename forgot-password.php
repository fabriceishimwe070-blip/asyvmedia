<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

$pdo = DB::getConnection();
$message = '';
$error = '';
$step = 1;
$email = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';

    if ($action === 'request_code') {
        $identifier = trim($_POST['identifier'] ?? '');
        $stmt = $pdo->prepare("SELECT * FROM users WHERE (email = ? OR username = ?) AND role IN ('member', 'admin') LIMIT 1");
        $stmt->execute([strtolower($identifier), strtolower($identifier)]);
        $user = $stmt->fetch();

        if ($user) {
            $code = (string)rand(100000, 999999);
            $expires = date('Y-m-d H:i:s', strtotime('+1 hour'));
            $pdo->prepare("DELETE FROM password_resets WHERE email = ?")->execute([$user['email']]);
            $ins = $pdo->prepare("INSERT INTO password_resets (email, token, expires_at) VALUES (?, ?, ?)");
            $ins->execute([$user['email'], $code, $expires]);

            $step = 2;
            $email = $user['email'];
            $message = "Recovery verification code generated: <strong>" . e($code) . "</strong>";
        } else {
            $error = "No media creator found with that email or username.";
        }
    } elseif ($action === 'reset_pass') {
        $email = strtolower(trim($_POST['email'] ?? ''));
        $code = trim($_POST['code'] ?? '');
        $newPass = $_POST['new_password'] ?? '';

        if (strlen($newPass) < 6) {
            $error = "Password must be at least 6 characters.";
            $step = 2;
        } else {
            $stmt = $pdo->prepare("SELECT * FROM password_resets WHERE email = ? AND token = ? AND expires_at > NOW() LIMIT 1");
            $stmt->execute([$email, $code]);
            if ($stmt->fetch()) {
                $hash = password_hash($newPass, PASSWORD_DEFAULT);
                $pdo->prepare("UPDATE users SET password_hash = ? WHERE email = ?")->execute([$hash, $email]);
                $pdo->prepare("DELETE FROM password_resets WHERE email = ?")->execute([$email]);
                $message = "Your password has been updated! <a href='login.php?role=member' style='color: #e1306c; text-decoration: underline; font-weight: 700;'>Return to Login</a>";
                $step = 3;
            } else {
                $error = "Invalid or expired recovery code.";
                $step = 2;
            }
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Creator Password Recovery — ASYVMEDIA</title>
  <link rel="stylesheet" href="style.css">
  <style>
    body {
      background-color: var(--bg-main);
      color: var(--text-main);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 20px;
    }
    .auth-card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 36px;
      width: 100%;
      max-width: 440px;
      box-shadow: var(--shadow-lg);
    }
    .alert {
      padding: 12px 16px;
      border-radius: var(--radius-sm);
      margin-bottom: 16px;
      font-size: 13px;
    }
    .alert-error {
      background: rgba(220, 38, 38, 0.15);
      color: #fca5a5;
      border: 1px solid #7f1d1d;
    }
    .alert-success {
      background: rgba(16, 185, 129, 0.15);
      color: #86efac;
      border: 1px solid #065f46;
    }
  </style>
  <?php require_once __DIR__ . '/theme_head.php'; ?>
</head>
<body>
  <div class="auth-card">
    <div style="text-align: center; margin-bottom: 24px;">
      <div class="brand-logo-icon" style="margin: 0 auto 12px; width: 44px; height: 44px; font-size: 20px;">A</div>
      <h2 style="margin: 0; font-size: 22px; font-weight: 800;">Creator Password Recovery</h2>
      <p style="color: var(--text-muted); font-size: 13px; margin-top: 6px;">
        Recover access to your ASYVMEDIA creator channel
      </p>
    </div>

    <?php if ($error): ?>
      <div class="alert alert-error"><?= e($error) ?></div>
    <?php endif; ?>

    <?php if ($message): ?>
      <div class="alert alert-success"><?= $message ?></div>
    <?php endif; ?>

    <?php if ($step === 1): ?>
      <form method="POST" action="forgot-password.php">
        <input type="hidden" name="action" value="request_code">
        <div class="form-group">
          <label class="form-label">Username or Channel Email</label>
          <input type="text" name="identifier" class="form-input" placeholder="e.g. elenavance or elena@lens.com" required>
        </div>
        <button type="submit" class="btn-ig-gradient" style="width: 100%; justify-content: center; margin-top: 10px;">
          Generate Recovery Verification Code
        </button>
      </form>
    <?php elseif ($step === 2): ?>
      <form method="POST" action="forgot-password.php">
        <input type="hidden" name="action" value="reset_pass">
        <input type="hidden" name="email" value="<?= e($email) ?>">
        
        <div class="form-group">
          <label class="form-label">6-Digit Verification Code</label>
          <input type="text" name="code" class="form-input" placeholder="123456" required>
        </div>

        <div class="form-group">
          <label class="form-label">New Password</label>
          <input type="password" name="new_password" class="form-input" placeholder="Minimum 6 characters" required>
        </div>

        <button type="submit" class="btn-ig-gradient" style="width: 100%; justify-content: center; margin-top: 10px;">
          Update Password & Authenticate
        </button>
      </form>
    <?php endif; ?>

    <div style="text-align: center; margin-top: 24px; font-size: 12px;">
      <a href="login.php?role=member" style="color: var(--text-muted); text-decoration: none;">← Back to ASYVMEDIA Login</a>
    </div>
  </div>
</body>
</html>
