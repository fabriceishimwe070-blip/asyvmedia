<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

$currUser = getCurrentUser();
if (!$currUser || !in_array($currUser['role'], ['member', 'admin'])) {
    header('Location: login.php?role=member');
    exit;
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ASYVMEDIA Creator Studio & Monetization — <?php echo htmlspecialchars($currUser['name']); ?></title>
  <link rel="stylesheet" href="style.css">
  <style>
    .studio-container {
      max-width: 1400px;
      margin: 28px auto;
      padding: 0 24px;
    }
    .creator-banner-card {
      background: #131520;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: var(--radius-lg);
      overflow: hidden;
      margin-bottom: 28px;
      box-shadow: var(--shadow-md);
    }
    .creator-cover {
      height: 140px;
      background: linear-gradient(135deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%);
      position: relative;
    }
    .creator-header-content {
      padding: 0 28px 24px;
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 20px;
      margin-top: -50px;
      position: relative;
    }
    .creator-avatar-wrap {
      display: flex;
      align-items: flex-end;
      gap: 20px;
    }
    .creator-avatar-img {
      width: 100px;
      height: 100px;
      border-radius: 50%;
      border: 4px solid #131520;
      object-fit: cover;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
    }
    .studio-tab-bar {
      display: flex;
      gap: 10px;
      margin-bottom: 24px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 12px;
    }
    .studio-tab-btn {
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
    .studio-tab-btn.active {
      background: var(--ig-pink);
      color: white;
      border-color: var(--ig-pink);
    }
    .studio-stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 16px;
      margin-bottom: 28px;
    }
    .studio-stat-card {
      background: #131520;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: var(--radius-md);
      padding: 18px 20px;
    }
    .studio-stat-title {
      font-size: 11px;
      font-weight: 800;
      color: var(--text-dim);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .studio-stat-val {
      font-size: 26px;
      font-weight: 900;
      color: white;
      margin-top: 6px;
    }
    .section-card {
      background: #131520;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: var(--radius-lg);
      padding: 24px;
      margin-bottom: 24px;
    }
    .media-table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
      font-size: 13px;
    }
    .media-table th, .media-table td {
      padding: 12px 16px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.04);
    }
    .media-table th {
      background: rgba(255, 255, 255, 0.02);
      color: var(--text-dim);
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .progress-bar-bg {
      background: rgba(255, 255, 255, 0.05);
      border-radius: 9999px;
      height: 8px;
      overflow: hidden;
      margin-top: 6px;
    }
    .progress-bar-fill {
      background: var(--ig-gradient);
      height: 100%;
      border-radius: 9999px;
    }
    .btn-danger-sm {
      background: rgba(239, 68, 68, 0.2);
      color: #f87171;
      border: 1px solid rgba(239, 68, 68, 0.4);
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-danger-sm:hover {
      background: #ef4444;
      color: white;
    }
  </style>
  <?php require_once __DIR__ . '/theme_head.php'; ?>
</head>
<body>

  <!-- Studio Top Navigation -->
  <header class="yt-header">
    <div class="header-left">
      <a href="index.php" class="brand-badge">
        <div class="brand-logo-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg></div>
        <div>
          <span class="brand-title">ASYVMEDIA</span>
          <span class="brand-region-tag">CREATOR STUDIO</span>
        </div>
      </a>
    </div>
    <div class="header-right">
      <?php $asyvThemeUi = 'header'; require __DIR__ . '/theme_selector.php'; ?>
      <a href="live.php" class="icon-button" style="color: #f87171;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M4.93 4.93a10 10 0 0 0 0 14.14"/><path d="M19.07 4.93a10 10 0 0 0 0 14.14"/></svg> Go Live</a>
      <a href="index.php" class="icon-button">← Back to Feed</a>
      <?php if ($currUser['role'] === 'admin'): ?>
        <a href="admin.php" class="icon-button" style="color: #fb7185;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg> Admin Control</a>
      <?php endif; ?>
      <button class="icon-button" onclick="handleLogout()">Sign Out</button>
    </div>
  </header>

  <div class="studio-container">

    <!-- Creator Channel Profile Card -->
    <div >
      <div ></div>
      <div >
        <div >
          
          <div>
            <div>
              
            </div> 
          </div>
        </div>
        
      </div>
    </div>

    <!-- Appearance controls (additive - light / dark / system + accent) -->
    <div style="margin-bottom: 20px;">
      <?php $asyvThemeUi = 'settings'; require __DIR__ . '/theme_selector.php'; ?>
    </div>

    <!-- Navigation Tabs -->
    <div class="studio-tab-bar">
      <button class="studio-tab-btn active" id="tabBtnContent" onclick="switchStudioTab('content')">
        <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg> Content &amp; Uploads
      </button>
      <button class="studio-tab-btn" id="tabBtnMonetization" onclick="switchStudioTab('monetization')" style="color: #fbbf24;">
        <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1v22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg> Monetization &amp; Earnings
      </button>
      <button class="studio-tab-btn" id="tabBtnAnalytics" onclick="switchStudioTab('analytics')">
        <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/></svg> Channel Analytics
      </button>
    </div>

    <!-- TAB 1: CONTENT & PRODUCTIONS MANAGEMENT -->
    <div id="sectionContent">
      
      <!-- Creator Stats Bar -->
      <div class="studio-stats-grid">
        <div class="studio-stat-card">
          <div class="studio-stat-title">My Productions</div>
          <div class="studio-stat-val" id="myTotalPosts">...</div>
        </div>
        <div class="studio-stat-card">
          <div class="studio-stat-title" style="color: #38bdf8;">Total Channel Views</div>
          <div class="studio-stat-val" style="color: #38bdf8;" id="myTotalViews">...</div>
        </div>
        <div class="studio-stat-card">
          <div class="studio-stat-title" style="color: var(--ig-pink);">Community Likes</div>
          <div class="studio-stat-val" style="color: var(--ig-pink);" id="myTotalLikes">...</div>
        </div>
        <div class="studio-stat-card">
          <div class="studio-stat-title">Channel Subscribers</div>
          <div class="studio-stat-val" id="mySubscribers">...</div>
        </div>
      </div>

      <!-- Layout: Left (Upload form) + Right (Published Media Archive) -->
      <div style="display: grid; grid-template-columns: 380px 1fr; gap: 24px;">
        
        <!-- Left: Upload Form -->
        <div class="section-card">
          <div style="margin-bottom: 20px;">
            <div style="font-size: 11px; font-weight: 800; color: var(--ig-pink); text-transform: uppercase;">Media Member Exclusive</div>
            <h2 style="font-size: 18px; font-weight: 800; color: white; margin-top: 2px;">Publish New Media</h2>
            <p style="font-size: 12px; color: var(--text-dim); margin-top: 4px;">
              Only Media Members can publish. Photos, shorts (&le; 60s), and cinema features (&gt; 60s) are automatically organized.
            </p>
          </div>

          <form id="studioUploadForm" onsubmit="handleMediaPublish(event)">
            <div class="form-group">
              <label class="form-label">Select File (JPG, PNG, WEBP, MP4, MOV)</label>
              <input type="file" id="mediaFileInput" name="media_file" class="form-input" accept="image/*,video/*" onchange="detectFileDetails(this)">
            </div>
            <div class="form-group">
              <label class="form-label">Or External Media URL</label>
              <input type="url" id="mediaUrlInput" name="media_url" class="form-input" placeholder="https://...mp4 or image url" oninput="detectUrlDetails(this.value)">
            </div>
            <div class="form-group">
              <label class="form-label">Production Title</label>
              <input type="text" id="postTitle" name="title" class="form-input" placeholder="e.g. Sunset Drone Flight Over Hills" required>
            </div>
            <div class="form-group">
              <label class="form-label">Category</label>
              <select id="postCategory" name="category" class="form-select">
                <option value="Landscape">Landscape</option>
                <option value="Street">Street Cinema</option>
                <option value="Nature">Nature & Wildlife</option>
                <option value="Architectural">Architectural</option>
                <option value="Cinematic Reel">Cinematic Reel</option>
                <option value="Commercial">Commercial</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Manual Media Format (Optional Override)</label>
              <select id="manualMediaType" name="media_type" class="form-select">
                <option value="">Auto-Detect from duration/file</option>
                <option value="short_video">Short Video (&le; 60s)</option>
                <option value="long_video">Long Video (&gt; 60s)</option>
                <option value="image">Still Photo Exhibition</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Video Duration in Seconds (0 for photos)</label>
              <input type="number" id="postDurationSeconds" name="duration_seconds" class="form-input" value="0">
            </div>
            <div class="form-group">
              <label class="form-label">Description / Equipment Details</label>
              <textarea id="postDescription" name="description" class="form-textarea" rows="3" placeholder="Tell the visual story..."></textarea>
            </div>
            <div style="display: flex; gap: 10px; margin-top: 10px;">
              <button type="submit" id="btnPublish" class="btn-ig-gradient" style="flex: 2; justify-content: center;">
                Publish to ASYVMEDIA
              </button>
              <button type="button" id="btnSaveDraft" class="icon-button" onclick="saveStudioAsDraft()" style="flex: 1; justify-content: center;" title="Save privately - only you can see it until you publish it">
                Save as Draft
              </button>
            </div>
            <div id="publishProgressWrap" style="display: none; margin-top: 14px;">
              <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: 700; color: var(--text-dim); margin-bottom: 4px;">
                <span style="display: inline-flex; align-items: center; gap: 5px;">
                  <span id="publishProgressIcon" aria-hidden="true" style="display: inline-flex; align-items: center;"></span>
                  <span id="publishProgressState">Uploading</span>
                </span>
                <span id="publishProgressPct">0%</span>
              </div>
              <div class="progress-bar-bg"><div class="progress-bar-fill" id="publishProgressFill" style="width: 0%;"></div></div>
              <div id="publishProgressBytes" style="font-size: 10px; color: var(--text-dim); margin-top: 4px;"></div>
            </div>
          </form>
        </div>

        <!-- Right: Published Media Table -->
        <div class="section-card">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px;">
            <div>
              <div style="font-size: 11px; font-weight: 800; color: var(--text-dim); text-transform: uppercase;">Channel Archive</div>
              <h2 style="font-size: 18px; font-weight: 800; color: white;">My Published Productions</h2>
            </div>
            <span style="font-size: 12px; color: var(--text-muted);" id="postCountBadge">0 productions</span>
          </div>

          <div style="overflow-x: auto;">
            <table class="media-table">
              <thead>
                <tr>
                  <th>Thumbnail & Title</th>
                  <th>Format</th>
                  <th>Category</th>
                  <th>Stats</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody id="myPostsTbody">
                <tr><td colspan="5" style="text-align: center; color: var(--text-dim);">Loading productions...</td></tr>
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>

    <!-- TAB 2: CREATOR MONETIZATION & PARTNER PROGRAM -->
    <div id="sectionMonetization" style="display: none;">
      
      <!-- Earnings Financial Grid -->
      <div class="studio-stats-grid">
        <div class="studio-stat-card">
          <div class="studio-stat-title" style="color: #fbbf24;">Total Confirmed Earnings</div>
          <div class="studio-stat-val" style="color: #fbbf24;" id="monetizationConfirmedEarnings">$0.00 USD</div>
        </div>
        <div class="studio-stat-card">
          <div class="studio-stat-title" style="color: #34d399;">Available Payout Balance</div>
          <div class="studio-stat-val" style="color: #34d399;" id="monetizationAvailablePayout">$0.00 USD</div>
        </div>
        <div class="studio-stat-card">
          <div class="studio-stat-title">Total Paid Out</div>
          <div class="studio-stat-val" id="monetizationTotalPaidOut">$0.00 USD</div>
        </div>
        <div class="studio-stat-card" style="display: flex; flex-direction: column; justify-content: center;">
          <button class="btn-ig-gradient" onclick="openPayoutModal()" style="width: 100%; justify-content: center; padding: 12px; font-size: 13px;">
            <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1v22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg> Request Payout
          </button>
        </div>
      </div>

      <!-- Eligibility Meter Card -->
      <div class="section-card" id="cardEligibilityMeter">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; flex-wrap: wrap; gap: 12px;">
          <div>
            <div style="font-size: 11px; font-weight: 800; color: var(--ig-pink); text-transform: uppercase;">Partner Program Criteria</div>
            <h2 style="font-size: 20px; font-weight: 900; color: white;">Monetization Eligibility Progress</h2>
            <p style="font-size: 12px; color: var(--text-dim); margin-top: 2px;">
              Requirements are verified automatically against authentic database metrics.
            </p>
          </div>
          <button id="btnApplyMonetization" class="btn-ig-gradient" onclick="applyForPartnerProgram()">
            Apply for Monetization Partner Status
          </button>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 20px;">
          <div style="background: rgba(255, 255, 255, 0.02); padding: 16px; border-radius: 12px; border: 1px solid var(--border);">
            <div style="display: flex; justify-content: space-between; font-size: 13px; font-weight: 700; color: white;">
              <span>Subscribers</span>
              <span id="meterSubsText">0 / 500</span>
            </div>
            <div class="progress-bar-bg">
              <div class="progress-bar-fill" id="meterSubsBar" style="width: 0%;"></div>
            </div>
          </div>

          <div style="background: rgba(255, 255, 255, 0.02); padding: 16px; border-radius: 12px; border: 1px solid var(--border);">
            <div style="display: flex; justify-content: space-between; font-size: 13px; font-weight: 700; color: white;">
              <span>Valid Watch Hours</span>
              <span id="meterHoursText">0 / 3,000 hrs</span>
            </div>
            <div class="progress-bar-bg">
              <div class="progress-bar-fill" id="meterHoursBar" style="width: 0%; background: #38bdf8;"></div>
            </div>
          </div>

          <div style="background: rgba(255, 255, 255, 0.02); padding: 16px; border-radius: 12px; border: 1px solid var(--border);">
            <div style="display: flex; justify-content: space-between; font-size: 13px; font-weight: 700; color: white;">
              <span>Shorts Views (90 Days)</span>
              <span id="meterShortsText">0 / 3M</span>
            </div>
            <div class="progress-bar-bg">
              <div class="progress-bar-fill" id="meterShortsBar" style="width: 0%; background: #f43f5e;"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Revenue Breakdown by Content Stream -->
      <div class="section-card">
        <h3 style="font-size: 16px; font-weight: 800; color: white; margin-bottom: 16px;">
          Earnings Breakdown by Revenue Stream
        </h3>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px;">
          <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid var(--border); border-radius: 10px; padding: 14px;">
            <div style="font-size: 11px; color: var(--text-dim); font-weight: 800; text-transform: uppercase;">Live Super Chats</div>
            <div style="font-size: 20px; font-weight: 900; color: white; margin-top: 4px;" id="streamRevSuperChats">$0.00</div>
            <span style="font-size: 10px; color: #10b981;">70% Creator Share</span>
          </div>

          <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid var(--border); border-radius: 10px; padding: 14px;">
            <div style="font-size: 11px; color: var(--text-dim); font-weight: 800; text-transform: uppercase;">Super Thanks</div>
            <div style="font-size: 20px; font-weight: 900; color: white; margin-top: 4px;" id="streamRevSuperThanks">$0.00</div>
            <span style="font-size: 10px; color: #10b981;">70% Creator Share</span>
          </div>

          <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid var(--border); border-radius: 10px; padding: 14px;">
            <div style="font-size: 11px; color: var(--text-dim); font-weight: 800; text-transform: uppercase;">Channel Memberships</div>
            <div style="font-size: 20px; font-weight: 900; color: white; margin-top: 4px;" id="streamRevMemberships">$0.00</div>
            <span style="font-size: 10px; color: #10b981;">70% Creator Share</span>
          </div>
        </div>
      </div>

      <!-- Immutable Revenue Ledger Table -->
      <div class="section-card">
        <h3 style="font-size: 16px; font-weight: 800; color: white; margin-bottom: 14px;">
          Audited Financial Revenue Ledger
        </h3>
        <div style="overflow-x: auto;">
          <table class="media-table">
            <thead>
              <tr>
                <th>Event UUID</th>
                <th>Stream / Source</th>
                <th>Gross</th>
                <th>Creator Cut (%)</th>
                <th>Net Credited</th>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody id="creatorLedgerTbody">
              <tr><td colspan="7" style="text-align: center; color: var(--text-dim);">Loading ledger...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

    </div>

    <!-- TAB 3: CHANNEL ANALYTICS -->
    <div id="sectionAnalytics" style="display: none;">
      <div class="section-card">
        <h3 style="font-size: 16px; font-weight: 800; color: white; margin-bottom: 16px;">Audience Feedback & Comments</h3>
        <div id="recentCommentsList" style="display: flex; flex-direction: column; gap: 12px;"></div>
      </div>
      <div class="section-card">
        <h3 style="font-size: 16px; font-weight: 800; color: white; margin-bottom: 16px;">Channel Subscribers</h3>
        <div id="subscribersList" style="display: flex; flex-wrap: wrap; gap: 10px;"></div>
      </div>
    </div>

  </div>

  <!-- Payout Request Modal -->
  <div class="modal-backdrop" id="modalPayoutRequest" style="display: none;">
    <div class="modal-dialog">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: white;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1v22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg> Request Creator Earnings Payout</span>
        <button onclick="closePayoutModal()" style="background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer;">✕</button>
      </div>
      <form onsubmit="handlePayoutSubmit(event)" style="padding: 24px;">
        <div class="form-group">
          <label class="form-label">Available Balance</label>
          <input type="text" id="payoutAvailableDisplay" class="form-input" readonly value="$0.00 USD">
        </div>
        <div class="form-group">
          <label class="form-label">Disbursement Amount (USD, Min $50.00)</label>
          <input type="number" step="0.01" id="payoutAmountInput" class="form-input" min="50" placeholder="50.00" required>
        </div>
        <div class="form-group">
          <label class="form-label">Payout Method & Account Details</label>
          <textarea id="payoutAccountInfo" class="form-textarea" rows="3" placeholder="e.g. MTN Mobile Money: +250 788 123 456 (Jean Habimana) or Bank of Kigali Account #000123456" required></textarea>
        </div>
        <button type="submit" class="btn-ig-gradient" style="width: 100%; justify-content: center; margin-top: 10px;">
          Submit Payout Request
        </button>
      </form>
    </div>
  </div>

  <!-- Profile Edit Modal -->
  <div class="modal-backdrop" id="modalProfile" style="display: none;">
    <div class="modal-dialog">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: white;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg> Update Creator Profile</span>
        <button onclick="closeProfileModal()" style="background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer;">✕</button>
      </div>
      <form onsubmit="handleProfileUpdate(event)" style="padding: 24px;">
        <div class="form-group">
          <label class="form-label">Display Name</label>
          <input type="text" id="editName" class="form-input" value="<?php echo htmlspecialchars($currUser['name']); ?>" required>
        </div>
        <div class="form-group">
          <label class="form-label">Specialty / Role Tag</label>
          <input type="text" id="editSpecialty" class="form-input" value="<?php echo htmlspecialchars($currUser['specialty'] ?? ''); ?>">
        </div>
        <div class="form-group">
          <label class="form-label">Gear & Equipment</label>
          <input type="text" id="editGear" class="form-input" value="<?php echo htmlspecialchars($currUser['gear'] ?? ''); ?>">
        </div>
        <div class="form-group">
          <label class="form-label">Bio</label>
          <textarea id="editBio" class="form-textarea" rows="3"><?php echo htmlspecialchars($currUser['bio'] ?? ''); ?></textarea>
        </div>
        <button type="submit" class="btn-ig-gradient" style="width: 100%; justify-content: center; margin-top: 10px;">Save Changes</button>
      </form>
    </div>
  </div>

  <script>
    let monetizationData = null;

    function switchStudioTab(tab) {
      document.getElementById('tabBtnContent').classList.toggle('active', tab === 'content');
      document.getElementById('tabBtnMonetization').classList.toggle('active', tab === 'monetization');
      document.getElementById('tabBtnAnalytics').classList.toggle('active', tab === 'analytics');

      document.getElementById('sectionContent').style.display = (tab === 'content') ? 'block' : 'none';
      document.getElementById('sectionMonetization').style.display = (tab === 'monetization') ? 'block' : 'none';
      document.getElementById('sectionAnalytics').style.display = (tab === 'analytics') ? 'block' : 'none';

      if (tab === 'monetization') loadMonetizationData();
    }

    async function loadStudioData() {
      try {
        const res = await fetch('api.php?action=get_member_dashboard_data');
        const data = await res.json();
        if (data.stats) {
          document.getElementById('myTotalPosts').innerText = data.stats.total_posts;
          document.getElementById('myTotalViews').innerText = Number(data.stats.total_views).toLocaleString();
          document.getElementById('myTotalLikes').innerText = Number(data.stats.total_likes).toLocaleString();
          document.getElementById('mySubscribers').innerText = data.stats.subscribers_count;
          const drafts = Number(data.stats.draft_posts || 0);
          const pubCount = Number(data.stats.published_posts != null ? data.stats.published_posts : data.stats.total_posts);
          document.getElementById('postCountBadge').innerText = `${pubCount} public${drafts ? ` • ${drafts} draft${drafts > 1 ? 's' : ''}` : ''}`;
        }

        const tbody = document.getElementById('myPostsTbody');
        if (data.posts && data.posts.length > 0) {
          tbody.innerHTML = data.posts.map(p => {
            const isDraft = (p.visibility || 'published') === 'draft';
            const statusPill = isDraft
              ? '<span style="font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 999px; background: rgba(148,163,184,0.15); color: #94a3b8; border: 1px solid rgba(148,163,184,0.4);">DRAFT · private</span>'
              : '<span style="font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 999px; background: rgba(52,211,153,0.12); color: #34d399; border: 1px solid rgba(52,211,153,0.4);">PUBLISHED · public</span>';
            const visibilityBtn = isDraft
              ? `<button class="btn-ig-gradient" style="padding: 4px 10px; font-size: 11px;" onclick="togglePostVisibility(${p.id}, 'published')">Publish</button>`
              : `<button class="icon-button" style="padding: 4px 10px; font-size: 11px;" onclick="togglePostVisibility(${p.id}, 'draft')" title="Hide from the public feed (keeps the file)">Unpublish</button>`;
            return `
            <tr>
              <td>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <img src="${escapeHtml(p.thumbnail_url || p.media_url)}" style="width: 48px; height: 32px; border-radius: 6px; object-fit: cover;" onerror="this.src='https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800'">
                  <div style="min-width: 0;">
                    <span style="font-weight: 700; color: white; display: block;">${escapeHtml(p.title)}</span>
                    ${statusPill}
                  </div>
                </div>
              </td>
              <td><span style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: ${p.media_type === 'short_video' ? '#f43f5e' : (p.media_type === 'image' ? '#38bdf8' : '#a855f7')};">${p.media_type.replace('_', ' ')}</span></td>
              <td style="color: var(--text-muted);">${escapeHtml(p.category)}</td>
              <td>${Number(p.views || 0).toLocaleString()} views • ♥ ${Number(p.likes_count || 0).toLocaleString()}</td>
              <td>
                <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                  ${visibilityBtn}
                  <button class="btn-danger-sm" onclick="handleDeletePost(${p.id})">Delete</button>
                </div>
              </td>
            </tr>
          `; }).join('');
        } else {
          tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-dim); padding: 30px;">No productions published yet. Use the form on the left to upload your first video or exhibition!</td></tr>`;
        }

        // Render analytics comments & subscribers
        const cContainer = document.getElementById('recentCommentsList');
        if (cContainer && data.recent_comments) {
          if (data.recent_comments.length === 0) {
            cContainer.innerHTML = `<div style="color: var(--text-dim); font-size: 13px;">No comments yet.</div>`;
          } else {
            cContainer.innerHTML = data.recent_comments.map(c => `
              <div style="background: rgba(255,255,255,0.02); padding: 12px 16px; border-radius: 8px; border: 1px solid var(--border);">
                <div style="font-weight: 700; color: white; font-size: 13px;">${escapeHtml(c.commenter_name)} on <em style="color: var(--ig-pink);">${escapeHtml(c.post_title)}</em></div>
                <div style="color: var(--text-muted); font-size: 13px; margin-top: 4px;">${escapeHtml(c.comment_text)}</div>
              </div>
            `).join('');
          }
        }

        const sContainer = document.getElementById('subscribersList');
        if (sContainer && data.subscribers) {
          if (data.subscribers.length === 0) {
            sContainer.innerHTML = `<div style="color: var(--text-dim); font-size: 13px;">No subscribers yet. Share your channel productions!</div>`;
          } else {
            sContainer.innerHTML = data.subscribers.map(s => `
              <div style="display: flex; align-items: center; gap: 8px; background: rgba(255,255,255,0.02); padding: 8px 12px; border-radius: 20px; border: 1px solid var(--border);">
                <img src="${escapeHtml(s.avatar)}" class="story-avatar" style="width: 24px; height: 24px;">
                <span style="font-size: 12px; font-weight: 700; color: white;">${escapeHtml(s.name)}</span>
              </div>
            `).join('');
          }
        }

      } catch (err) {
        console.error(err);
      }
    }

    async function loadMonetizationData() {
      try {
        const res = await fetch('api.php?action=get_creator_monetization_overview');
        const data = await res.json();
        if (!data.success) return;
        monetizationData = data;

        const m = data.monetization;
        document.getElementById('monetizationConfirmedEarnings').innerText = `$${Number(m.confirmed_earnings).toFixed(2)} USD`;
        document.getElementById('monetizationAvailablePayout').innerText = `$${Number(m.available_payout).toFixed(2)} USD`;
        document.getElementById('monetizationTotalPaidOut').innerText = `$${Number(m.total_paid_out).toFixed(2)} USD`;
        document.getElementById('payoutAvailableDisplay').value = `$${Number(m.available_payout).toFixed(2)} USD`;

        const badge = document.getElementById('monetizationBadge');
        if (m.status === 'approved') {
          badge.innerText = '✔ MONETIZED PARTNER';
          badge.style.background = 'rgba(16, 185, 129, 0.2)';
          badge.style.color = '#34d399';
          document.getElementById('btnApplyMonetization').style.display = 'none';
        } else if (m.status === 'pending_review') {
          badge.innerText = '⏳ APPLICATION PENDING';
          badge.style.background = 'rgba(245, 158, 11, 0.2)';
          badge.style.color = '#fbbf24';
          document.getElementById('btnApplyMonetization').innerText = 'Application Under Review';
          document.getElementById('btnApplyMonetization').disabled = true;
        } else {
          badge.innerText = 'NOT MONETIZED';
          badge.style.background = 'rgba(148, 163, 184, 0.2)';
          badge.style.color = '#94a3b8';
        }

        const reqs = data.requirements;
        const metrics = data.metrics;

        const subPct = Math.min(100, Math.round((metrics.current_subscribers / reqs.min_subscribers) * 100));
        const hourPct = Math.min(100, Math.round((metrics.current_watch_hours / reqs.min_watch_hours) * 100));
        const shortPct = Math.min(100, Math.round((metrics.current_shorts_views / reqs.min_shorts_views) * 100));

        document.getElementById('meterSubsText').innerText = `${metrics.current_subscribers} / ${reqs.min_subscribers}`;
        document.getElementById('meterSubsBar').style.width = `${subPct}%`;

        document.getElementById('meterHoursText').innerText = `${metrics.current_watch_hours.toFixed(0)} / ${reqs.min_watch_hours.toLocaleString()} hrs`;
        document.getElementById('meterHoursBar').style.width = `${hourPct}%`;

        document.getElementById('meterShortsText').innerText = `${(metrics.current_shorts_views / 1000000).toFixed(1)}M / ${(reqs.min_shorts_views / 1000000).toFixed(0)}M`;
        document.getElementById('meterShortsBar').style.width = `${shortPct}%`;

        const rev = data.revenue_by_stream;
        document.getElementById('streamRevSuperChats').innerText = `$${Number(rev.super_chat || 0).toFixed(2)}`;
        document.getElementById('streamRevSuperThanks').innerText = `$${Number(rev.super_thanks || 0).toFixed(2)}`;
        document.getElementById('streamRevMemberships').innerText = `$${Number(rev.channel_membership || 0).toFixed(2)}`;

        const ledgerTbody = document.getElementById('creatorLedgerTbody');
        if (data.ledger_events && data.ledger_events.length > 0) {
          ledgerTbody.innerHTML = data.ledger_events.map(ev => `
            <tr>
              <td style="font-family: monospace; font-size: 11px; color: var(--text-dim);">${escapeHtml(ev.event_uuid.substring(0, 13))}...</td>
              <td style="font-weight: 700; color: white; text-transform: uppercase; font-size: 11px;">${escapeHtml(ev.content_type.replace('_', ' '))}</td>
              <td>$${Number(ev.gross_amount).toFixed(2)}</td>
              <td style="color: #10b981; font-weight: 800;">${ev.creator_share_percentage}%</td>
              <td style="color: #34d399; font-weight: 900;">+$${Number(ev.net_creator_amount).toFixed(2)} USD</td>
              <td style="color: var(--text-dim); font-size: 11px;">${escapeHtml(ev.created_at)}</td>
              <td><span style="color: #34d399; font-size: 10px; font-weight: 800; text-transform: uppercase;">${escapeHtml(ev.status)}</span></td>
            </tr>
          `).join('');
        } else {
          ledgerTbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-dim); padding: 24px;">No ledger transactions recorded yet.</td></tr>`;
        }

      } catch (err) {
        console.error(err);
      }
    }

    async function applyForPartnerProgram() {
      const fd = new FormData();
      const res = await fetch('api.php?action=apply_for_monetization', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        loadMonetizationData();
      } else {
        alert(data.error || 'Failed to submit application.');
      }
    }

    function openPayoutModal() { document.getElementById('modalPayoutRequest').style.display = 'flex'; }
    function closePayoutModal() { document.getElementById('modalPayoutRequest').style.display = 'none'; }

    async function handlePayoutSubmit(e) {
      e.preventDefault();
      const amt = document.getElementById('payoutAmountInput').value;
      const details = document.getElementById('payoutAccountInfo').value;

      const fd = new FormData();
      fd.append('amount', amt);
      fd.append('payout_account_details', details);

      const res = await fetch('api.php?action=request_creator_payout', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        closePayoutModal();
        loadMonetizationData();
      } else {
        alert(data.error || 'Payout request failed.');
      }
    }

    // ================= Resumable publishing: chunked files + URL import =================
    // Large videos are split into small pieces in the browser and each piece is
    // confirmed by the server before progress advances. Temporary network failures
    // retry with exponential backoff; after a refresh the same upload id is found
    // again (localStorage fingerprint) and the server reports how much it already
    // holds, so nothing restarts or duplicates.
    const UP_RETRY_STATUS = [408, 425, 429, 500, 502, 503, 504];
    const upSleep = ms => new Promise(r => setTimeout(r, ms));
    const upOnline = () => navigator.onLine ? Promise.resolve() : new Promise(r => window.addEventListener('online', r, { once: true }));
    const upHex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    let upBusy = false;
    window.addEventListener('beforeunload', e => { if (upBusy) { e.preventDefault(); e.returnValue = ''; } });

    // Consistent inline SVG status icons for the upload progress indicator (no emojis).
    const UP_ICONS = {
      upload:   '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/><path d="M4 21h16"/></svg>',
      pause:    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M8 5v14"/><path d="M16 5v14"/></svg>',
      retry:    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>',
      finalize: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg>',
      error:    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5v.5"/></svg>'
    };
    function upIconForState(state) {
      const s = String(state || '').toLowerCase();
      if (s.indexOf('retry') === 0 || s.indexOf('connection') === 0) return UP_ICONS.retry;
      if (s.indexOf('paused') === 0 || s.indexOf('waiting') === 0) return UP_ICONS.pause;
      if (s.indexOf('finaliz') === 0 || s.indexOf('publish') === 0 || s.indexOf('assembl') === 0 || s.indexOf('import') === 0 || s.indexOf('download') === 0) return UP_ICONS.finalize;
      if (s.indexOf('fail') === 0 || s.indexOf('error') === 0) return UP_ICONS.error;
      return UP_ICONS.upload;
    }

    function setPublishProgress(pct, state, bytesText) {
      const wrap = document.getElementById('publishProgressWrap');
      if (!wrap) return;
      if (pct === null) { wrap.style.display = 'none'; return; }
      wrap.style.display = 'block';
      if (typeof pct === 'number') {
        document.getElementById('publishProgressFill').style.width = pct + '%';
        document.getElementById('publishProgressPct').innerText = pct + '%';
      }
      document.getElementById('publishProgressState').innerText = state || 'Uploading';
      const iconEl = document.getElementById('publishProgressIcon');
      if (iconEl) iconEl.innerHTML = upIconForState(state);
      if (bytesText !== undefined) document.getElementById('publishProgressBytes').innerText = bytesText || '';
    }

    // Calls api.php with timeout, exponential backoff and retry only for temporary errors.
    async function upCall(url, fd, setNote, opts = {}) {
      const maxTries = opts.tries || 8;
      for (let attempt = 0; ; attempt++) {
        if (!navigator.onLine) {
          setPublishProgress(undefined, 'Paused - offline');
          setNote('Waiting for connection...');
        }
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
        const permanent = data && data.permanent;
        if (!retryable || permanent || attempt >= maxTries) {
          const err = new Error((data && data.error) || (netErr ? 'Network error - connection lost.' : 'Request failed (HTTP ' + (res && res.status) + ').'));
          err.status = res && res.status; err.data = data;
          throw err;
        }
        const delay = Math.min(30000, 1000 * Math.pow(2, attempt)) + Math.random() * 500;
        setPublishProgress(undefined, 'Retrying (attempt ' + (attempt + 1) + '/' + maxTries + ')');
        setNote('Connection issue - retrying in ' + Math.round(delay / 1000) + 's (attempt ' + (attempt + 1) + '/' + maxTries + ')...');
        await upSleep(delay);
      }
    }

    // Uploads a local file in small pieces; resumes from whatever the server already holds.
    async function chunkedUpload(file, setNote) {
      const fpKey = 'asyv_up:' + file.name + '|' + file.size + '|' + file.lastModified;
      let id = null;
      try { id = localStorage.getItem(fpKey); } catch (_) {}
      if (!id || !/^[a-f0-9]{32}$/.test(id)) {
        id = upHex();
        try { localStorage.setItem(fpKey, id); } catch (_) {}
      }
      const info = await upCall('api.php?action=upload_info', null, setNote);
      const csz = Math.max(262144, Math.min(info.max_chunk_bytes || 1048576, 4 * 1048576));

      const sfd = new FormData(); sfd.append('upload_id', id);
      const st = await upCall('api.php?action=upload_status', sfd, setNote);
      let offset = st.received || 0;
      if (offset > file.size) {            // server copy does not belong to this file: start fresh
        id = upHex(); offset = 0;
        try { localStorage.setItem(fpKey, id); } catch (_) {}
      }
      const t0 = Date.now(), startOffset = offset;
      while (offset < file.size) {
        const end = Math.min(file.size, offset + csz);
        const cfd = new FormData();
        cfd.append('upload_id', id);
        cfd.append('offset', offset);
        cfd.append('total_size', file.size);
        cfd.append('chunk', file.slice(offset, end), 'chunk.bin');
        const r = await upCall('api.php?action=upload_chunk', cfd, setNote, { allow409: true });
        if (r.conflict) { offset = r.data.received || 0; continue; }   // server ahead/behind: resync
        offset = Math.min(file.size, Math.max(end, r.received || end));
        const pct = Math.floor(offset / file.size * 100);
        const speed = (offset - startOffset) / Math.max(1, (Date.now() - t0) / 1000);
        setPublishProgress(pct, 'Uploading',
          (offset / 1048576).toFixed(1) + ' / ' + (file.size / 1048576).toFixed(1) + ' MB' +
          (speed > 0 ? ' — ' + (speed / 1048576).toFixed(2) + ' MB/s' : ''));
        setNote('Uploading ' + pct + '% (' + (offset / 1048576).toFixed(1) + ' / ' + (file.size / 1048576).toFixed(1) + ' MB' +
                (speed > 0 ? ', ' + (speed / 1048576).toFixed(2) + ' MB/s' : '') + ')');
      }
      return { id, fpKey, alreadyPublished: st.post_id || null };
    }

    // Imports an online video/image from a direct URL link; each request continues
    // where the previous one stopped, so flaky links or long files never restart.
    async function urlImport(url, setNote) {
      const fpKey = 'asyv_up:url|' + url;
      let id = null;
      try { id = localStorage.getItem(fpKey); } catch (_) {}
      if (!id || !/^[a-f0-9]{32}$/.test(id)) {
        id = upHex();
        try { localStorage.setItem(fpKey, id); } catch (_) {}
      }
      let res = null, total = 0;
      for (;;) {
        const fd = new FormData();
        fd.append('upload_id', id);
        fd.append('media_url', url);
        res = await upCall('api.php?action=import_media_url', fd, setNote, { timeout: 180000 });
        total = res.total || total;
        const received = res.received || 0;
        const pct = total > 0 ? Math.min(99, Math.floor(received / total * 100)) : 0;
        setPublishProgress(pct, res.complete ? 'Downloaded' : 'Importing from URL',
          (received / 1048576).toFixed(1) + ' MB' + (total > 0 ? ' / ' + (total / 1048576).toFixed(1) + ' MB' : '') + ' from URL');
        setNote('Importing from URL... ' + (received / 1048576).toFixed(1) + ' MB');
        if (res.complete) break;
      }
      return { id, fpKey, total: res.received || total, filename: res.filename || 'media_import.bin' };
    }

    // Collects the form and publishes it. 'draft' keeps the media private to the
    // creator; only 'published' content ever reaches the public feed.
    async function submitStudioUpload(e, visibility) {
      e.preventDefault();
      const btn = document.getElementById('btnPublish');
      const draftBtn = document.getElementById('btnSaveDraft');
      if (upBusy) return;                         // blocks double-click submit
      upBusy = true;
      const setNote = t => { btn.innerText = t; };
      btn.disabled = true; draftBtn.disabled = true;
      setNote('Preparing...');
      let upInfo = null;
      try {
        const fd = new FormData();
        fd.append('title', document.getElementById('postTitle').value);
        fd.append('category', document.getElementById('postCategory').value);
        fd.append('description', document.getElementById('postDescription').value);
        fd.append('duration_seconds', document.getElementById('postDurationSeconds').value);
        fd.append('media_type', document.getElementById('manualMediaType').value);
        fd.append('visibility', visibility || 'published');

        const fileInput = document.getElementById('mediaFileInput');
        const urlVal = (document.getElementById('mediaUrlInput').value || '').trim();
        if (fileInput.files.length > 0) {
          const f = fileInput.files[0];
          upInfo = await chunkedUpload(f, setNote);
          fd.append('chunk_upload_id', upInfo.id);
          fd.append('chunk_total_size', f.size);
          fd.append('chunk_original_name', f.name);
        } else if (urlVal) {
          upInfo = await urlImport(urlVal, setNote);
          fd.append('chunk_upload_id', upInfo.id);
          fd.append('chunk_total_size', upInfo.total);
          fd.append('chunk_original_name', upInfo.filename);
        } else {
          if (!window._asyvPubToken) window._asyvPubToken = upHex();
          fd.append('publish_token', window._asyvPubToken);
          fd.append('media_url', urlVal);
        }

        setPublishProgress(100, 'Finalizing', visibility === 'draft' ? 'Saving as draft...' : 'Assembling and publishing...');
        setNote(visibility === 'draft' ? 'Saving draft...' : 'Publishing...');
        // Safe to retry: the server publishes each upload/token only once and keeps the saved file.
        const data = await upCall('api.php?action=create_post', fd, setNote, { tries: 5, timeout: 300000 });
        if (upInfo) { try { localStorage.removeItem(upInfo.fpKey); } catch (_) {} }
        window._asyvPubToken = null;
        setPublishProgress(null);
        alert(data.message || (visibility === 'draft' ? 'Saved as draft!' : 'Published!'));
        document.getElementById('studioUploadForm').reset();
        loadStudioData();
      } catch (err) {
        setPublishProgress(undefined, 'Failed');
        if (upInfo && err.status === 400) { try { localStorage.removeItem(upInfo.fpKey); } catch (_) {} }
        alert((err.message || 'Upload failed.') + (upInfo && err.status !== 400 ? '\n\nYour progress is saved. Click Publish again to resume - it will not restart or create a duplicate.' : ''));
      }
      upBusy = false; btn.disabled = false; draftBtn.disabled = false;
      btn.innerText = 'Publish to ASYVMEDIA';
      draftBtn.innerText = 'Save as Draft';
    }

    // Form "Publish" button -> public feed.
    function handleMediaPublish(e) { submitStudioUpload(e, 'published'); }

    // "Save as Draft" button -> private to the creator only.
    function saveStudioAsDraft() {
      const form = document.getElementById('studioUploadForm');
      const title = document.getElementById('postTitle').value.trim();
      const hasFile = document.getElementById('mediaFileInput').files.length > 0;
      const hasUrl = (document.getElementById('mediaUrlInput').value || '').trim();
      if (!title) { alert('Please give the production a title first.'); return; }
      if (!hasFile && !hasUrl) { alert('Please choose a media file or paste a media URL first.'); return; }
      // Run the same submit path but as a draft (synthetic submit event).
      submitStudioUpload({ preventDefault() {} }, 'draft');
    }

    // Publish or un-publish an existing production straight from the archive table.
    async function togglePostVisibility(id, want) {
      const fd = new FormData();
      fd.append('post_id', id);
      fd.append('visibility', want);
      const res = await fetch('api.php?action=set_post_visibility', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) loadStudioData();
      else alert(data.error || 'Could not change the visibility.');
    }

    function detectFileDetails(input) {
      if (input.files && input.files[0]) {
        const file = input.files[0];
        if (file.type.startsWith('video/')) {
          const v = document.createElement('video');
          v.preload = 'metadata';
          v.onloadedmetadata = function() {
            const dur = Math.round(v.duration);
            document.getElementById('postDurationSeconds').value = dur;
            document.getElementById('manualMediaType').value = (dur <= 60) ? 'short_video' : 'long_video';
          };
          v.src = URL.createObjectURL(file);
        } else if (file.type.startsWith('image/')) {
          document.getElementById('manualMediaType').value = 'image';
          document.getElementById('postDurationSeconds').value = 0;
        }
      }
    }

    function detectUrlDetails(url) {
      if (!url) return;
      const lower = url.toLowerCase();
      if (lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.mov')) {
        if (parseInt(document.getElementById('postDurationSeconds').value) === 0) {
          document.getElementById('postDurationSeconds').value = 18;
          document.getElementById('manualMediaType').value = 'short_video';
        }
      } else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png') || lower.endsWith('.webp')) {
        document.getElementById('manualMediaType').value = 'image';
        document.getElementById('postDurationSeconds').value = 0;
      }
    }

    async function handleDeletePost(id) {
      if (!confirm('Permanently delete this production?')) return;
      const fd = new FormData();
      fd.append('post_id', id);
      const res = await fetch('api.php?action=delete_post', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) loadStudioData();
      else alert(data.error || 'Failed to delete');
    }

    function openProfileModal() { document.getElementById('modalProfile').style.display = 'flex'; }
    function closeProfileModal() { document.getElementById('modalProfile').style.display = 'none'; }

    async function handleProfileUpdate(e) {
      e.preventDefault();
      const fd = new FormData();
      fd.append('name', document.getElementById('editName').value);
      fd.append('specialty', document.getElementById('editSpecialty').value);
      fd.append('gear', document.getElementById('editGear').value);
      fd.append('bio', document.getElementById('editBio').value);
      const res = await fetch('api.php?action=update_member_profile', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        alert('Updated!');
        closeProfileModal();
        window.location.reload();
      }
    }

    async function handleLogout() {
      await fetch('api.php?action=logout');
      window.location.href = 'index.php';
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    document.addEventListener('DOMContentLoaded', () => {
      loadStudioData();
      if (typeof checkIncomingLiveKitCalls === 'function') {
        setInterval(checkIncomingLiveKitCalls, 3500);
      }
    });
  </script>

  <!-- LiveKit Incoming Call Notification Modal -->
  <div class="incoming-call-overlay" id="incomingCallModal" style="display: none;">
    <div class="incoming-call-box">
      <div class="caller-avatar-ring">
        <div class="ring-pulse-wave"></div>
        <div class="ring-pulse-wave"></div>
        <img id="incomingCallerAvatar" src="https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200" alt="Caller" class="caller-avatar-img">
      </div>
      <div class="call-type-tag" id="incomingCallTypeTag">
        <span id="incomingCallTypeIcon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg></span>
        <span id="incomingCallTypeLabel">Incoming Video Call</span>
      </div>
      <h3 id="incomingCallerName" style="font-size: 18px; font-weight: 800; color: white; margin: 0 0 4px 0;">Caller</h3>
      <p style="font-size: 12px; color: var(--text-muted); margin: 0;">ASYVMEDIA Member Calling...</p>
      
      <div class="incoming-actions-grid">
        <button class="btn-call-decline" onclick="rejectCurrentIncomingCall()">
          <span>✕</span>
          <span>Decline</span>
        </button>
        <button class="btn-call-accept" onclick="acceptCurrentIncomingCall()">
          <span id="incomingAcceptIcon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg></span>
          <span>Accept</span>
        </button>
      </div>
    </div>
  </div>

  <!-- LiveKit Active Call Modal (Voice & Video) -->
  <div class="livekit-call-modal" id="activeCallModal" style="display: none;">
    <div class="livekit-call-header">
      <div class="call-partner-info">
        <img id="activeCallPartnerAvatar" src="https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200" style="width: 38px; height: 38px; border-radius: 50%; object-fit: cover; border: 2px solid var(--border);" alt="">
        <div>
          <div id="activeCallPartnerName" style="font-size: 14px; font-weight: 800; color: white;">Connecting...</div>
          <div id="activeCallStatusLabel" style="font-size: 11px; color: #38bdf8;">Connecting to LiveKit WebRTC...</div>
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 10px;">
        <span class="call-timer-badge" id="activeCallTimer">00:00</span>
        <button onclick="endActiveLiveKitCall()" style="background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer; padding: 4px 8px;">✕</button>
      </div>
    </div>

    <div class="livekit-call-body">
      <!-- Remote Video Container -->
      <div class="remote-video-container" id="remoteVideoContainer">
        <div class="voice-call-display" id="voiceCallDisplay" style="display: none;">
          <div class="voice-wave-ring">
            <img id="activeCallVoiceAvatar" src="https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200" style="width: 90px; height: 90px; border-radius: 50%; object-fit: cover;" alt="">
          </div>
          <div id="activeCallVoiceName" style="font-size: 18px; font-weight: 800; color: white;">Participant</div>
          <div style="font-size: 12px; color: var(--text-dim);">LiveKit High-Definition Voice Audio Active</div>
        </div>
      </div>

      <!-- Local PiP Camera Preview -->
      <div class="local-pip-container" id="localPipContainer" style="display: none;"></div>
    </div>

    <!-- LiveKit Call Controls Toolbar -->
    <div class="livekit-call-controls">
      <button class="call-ctrl-btn" id="callMicBtn" onclick="toggleCallMicrophone()" title="Mute / Unmute Microphone"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/></svg></button>
      <button class="call-ctrl-btn" id="callCamBtn" onclick="toggleCallCamera()" title="Enable / Disable Camera"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg></button>
      <button class="call-ctrl-btn" id="callSpeakerBtn" onclick="toggleCallSpeaker()" title="Mute / Unmute Speaker Audio"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg></button>
      <button class="call-ctrl-btn end-btn" onclick="endActiveLiveKitCall()" title="End Call"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg></button>
    </div>
  </div>

  <!-- LiveKit Client SDK & Handler -->
  <script src="livekit-client.umd.min.js"></script>
  <script src="livekit-handler.js"></script>
</body>
</html>