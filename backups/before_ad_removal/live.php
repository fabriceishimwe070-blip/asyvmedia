<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

$currentUser = getCurrentUser();
$pdo = DB::getConnection();

// Fetch requested stream or the most recent genuinely active stream
$requestedStreamId = (int)($_GET['stream_id'] ?? 0);

if ($requestedStreamId > 0) {
    $stmt = $pdo->prepare("
        SELECT ls.*, u.name AS creator_name, u.avatar AS creator_avatar, u.subscribers_count AS creator_subs
        FROM live_streams ls
        JOIN users u ON ls.creator_id = u.id
        WHERE ls.id = ? AND ls.moderation_status = 'active'
        LIMIT 1
    ");
    $stmt->execute([$requestedStreamId]);
    $currentStream = $stmt->fetch();
} else {
    $stmt = $pdo->query("
        SELECT ls.*, u.name AS creator_name, u.avatar AS creator_avatar, u.subscribers_count AS creator_subs
        FROM live_streams ls
        JOIN users u ON ls.creator_id = u.id
        WHERE ls.stream_status = 'live' AND ls.moderation_status = 'active'
        ORDER BY ls.id DESC
        LIMIT 1
    ");
    $currentStream = $stmt->fetch();
}

// Fetch all currently active live streams for the live selector tray
$activeStreamsStmt = $pdo->query("
    SELECT ls.*, u.name AS creator_name, u.avatar AS creator_avatar, u.subscribers_count AS creator_subs
    FROM live_streams ls
    JOIN users u ON ls.creator_id = u.id
    WHERE ls.stream_status = 'live' AND ls.moderation_status = 'active'
    ORDER BY ls.viewer_count DESC, ls.id DESC
");
$activeStreams = $activeStreamsStmt->fetchAll();

$isCreatorOfCurrent = ($currentUser && $currentStream && (int)$currentUser['id'] === (int)$currentStream['creator_id']);
$canBroadcast = ($currentUser && in_array($currentUser['role'], ['member', 'admin']));
$streamIsLive = ($currentStream && $currentStream['stream_status'] === 'live');
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ASYVMEDIA Live — Real-Time Video & Sound Streaming</title>
  <link rel="stylesheet" href="style.css">
  <style>
    .live-layout {
      display: grid;
      grid-template-columns: 1fr 380px;
      gap: 20px;
      max-width: 1540px;
      margin: 20px auto;
      padding: 0 20px;
    }
    @media (max-width: 1080px) {
      .live-layout { grid-template-columns: 1fr; }
    }
    .live-player-box {
      background: #000;
      border-radius: var(--radius-lg);
      overflow: hidden;
      aspect-ratio: 16 / 9;
      position: relative;
      border: 1px solid var(--border);
      box-shadow: var(--shadow-lg);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .live-badge {
      position: absolute;
      top: 14px;
      left: 14px;
      background: #dc2626;
      color: white;
      font-size: 11px;
      font-weight: 900;
      padding: 4px 10px;
      border-radius: 4px;
      display: flex;
      align-items: center;
      gap: 6px;
      z-index: 15;
      box-shadow: 0 2px 8px rgba(220, 38, 38, 0.6);
      animation: pulseLive 1.5s infinite;
    }
    .viewer-count-pill {
      position: absolute;
      top: 14px;
      right: 14px;
      background: rgba(0,0,0,0.75);
      backdrop-filter: blur(8px);
      color: white;
      font-size: 12px;
      font-weight: 700;
      padding: 4px 12px;
      border-radius: var(--radius-full);
      z-index: 15;
      border: 1px solid rgba(255,255,255,0.1);
    }
    .broadcaster-status-banner {
      position: absolute;
      top: 14px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(220, 38, 38, 0.9);
      color: white;
      font-size: 12px;
      font-weight: 800;
      padding: 5px 16px;
      border-radius: 9999px;
      z-index: 20;
      display: none;
      align-items: center;
      gap: 8px;
      box-shadow: 0 4px 14px rgba(220, 38, 38, 0.5);
    }
    .live-controls-overlay {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      background: linear-gradient(to top, rgba(0,0,0,0.9) 0%, transparent 100%);
      padding: 18px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      opacity: 0.92;
      transition: opacity 0.2s;
      z-index: 15;
    }
    .live-chat-panel {
      background: #131520;
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      display: flex;
      flex-direction: column;
      height: calc(100vh - 120px);
      min-height: 540px;
      overflow: hidden;
    }
    .chat-head-bar {
      padding: 14px 18px;
      border-bottom: 1px solid var(--border);
      background: var(--bg-sidebar);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .super-chat-pinned-tray {
      background: #1a1d2e;
      border-bottom: 1px solid var(--border);
      max-height: 140px;
      overflow-y: auto;
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .super-chat-pill {
      border-radius: 8px;
      padding: 8px 12px;
      color: white;
      font-size: 12px;
      box-shadow: 0 2px 6px rgba(0,0,0,0.4);
    }
    .sc-gold { background: linear-gradient(90deg, #d97706, #fbbf24); color: #000; font-weight: 700; }
    .chat-messages-stream {
      flex: 1;
      overflow-y: auto;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      font-size: 13px;
    }
    .chat-msg-row {
      display: flex;
      gap: 8px;
      line-height: 1.4;
    }
    .chat-msg-author {
      font-weight: 800;
      color: var(--text-muted);
      flex-shrink: 0;
    }
    .chat-input-box {
      padding: 12px 14px;
      border-top: 1px solid var(--border);
      background: var(--bg-card);
      display: flex;
      gap: 8px;
    }
    .streams-tray-bar {
      margin-bottom: 20px;
      display: flex;
      gap: 12px;
      overflow-x: auto;
      padding-bottom: 10px;
    }
    .stream-thumb-card {
      background: #131520;
      border: 1.5px solid var(--border);
      border-radius: var(--radius-md);
      padding: 8px 12px;
      min-width: 240px;
      cursor: pointer;
      display: flex;
      gap: 10px;
      align-items: center;
      transition: all 0.2s;
    }
    .stream-thumb-card:hover, .stream-thumb-card.active {
      border-color: #ef4444;
      background: rgba(220, 38, 38, 0.08);
    }
  </style>
</head>
<body>

  <!-- Top Header -->
  <header class="yt-header">
    <div class="header-left">
      <a href="index.php" class="brand-badge">
        <div class="brand-logo-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M4.93 4.93a10 10 0 0 0 0 14.14"/><path d="M19.07 4.93a10 10 0 0 0 0 14.14"/></svg></div>
        <div>
          <span class="brand-title">ASYVMEDIA</span>
          <span class="brand-region-tag">LIVE BROADCAST</span>
        </div>
      </a>
    </div>

    <div class="header-right">
      <a href="advertisements.php" class="icon-button" style="color: #fbbf24;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg> Marketplace</a>
      <?php if ($canBroadcast): ?>
        <button class="btn-ig-gradient" onclick="openBroadcasterModal()"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5a8 8 0 0 1 8 0M4 14.5a8 8 0 0 1 8 0"/><circle cx="12" cy="12" r="1.5"/><path d="m14 8 6-4"/><path d="M12 12 4 20"/></svg> Broadcast Studio</button>
      <?php else: ?>
        <a href="login.php?role=member" class="icon-button" style="color: var(--ig-pink);">Creator Live Login</a>
      <?php endif; ?>
      <a href="index.php" class="icon-button">← Back to Feed</a>
    </div>
  </header>

  <div class="live-layout">
    
    <!-- Left Column: Video, Controls & Multi-Stream Directory -->
    <div>

      <!-- Active Streams Carousel / Selector -->
      <?php if (count($activeStreams) > 0): ?>
        <div style="margin-bottom: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <div style="font-size: 11px; font-weight: 800; color: #ef4444; text-transform: uppercase;">
              <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M4.93 4.93a10 10 0 0 0 0 14.14"/><path d="M19.07 4.93a10 10 0 0 0 0 14.14"/></svg> Currently Live Streams (<?php echo count($activeStreams); ?>)
            </div>
            <span style="font-size: 11px; color: var(--text-dim);">Select a channel to switch</span>
          </div>

          <div class="streams-tray-bar">
            <?php foreach ($activeStreams as $as): ?>
              <div class="stream-thumb-card <?php echo ($currentStream && (int)$currentStream['id'] === (int)$as['id']) ? 'active' : ''; ?>" onclick="window.location.href='live.php?stream_id=<?php echo $as['id']; ?>'">
                <img src="<?php echo htmlspecialchars($as['creator_avatar']); ?>" class="story-avatar" style="width: 38px; height: 38px;" alt="">
                <div style="min-width: 0;">
                  <div style="font-size: 13px; font-weight: 800; color: white; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"><?php echo htmlspecialchars($as['title']); ?></div>
                  <div style="font-size: 11px; color: #ef4444; font-weight: 700;">● <?php echo number_format($as['viewer_count']); ?> watching</div>
                </div>
              </div>
            <?php endforeach; ?>
          </div>
        </div>
      <?php endif; ?>

      <?php if ($currentStream): ?>
        <div class="live-player-box" id="livePlayerContainer">
          <div class="live-badge" id="liveBadgeIndicator"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M4.93 4.93a10 10 0 0 0 0 14.14"/><path d="M19.07 4.93a10 10 0 0 0 0 14.14"/></svg> LIVE</div>
          <div class="viewer-count-pill" id="liveViewerCountDisplay"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> <?php echo number_format($currentStream['viewer_count']); ?> watching</div>
          <div class="broadcaster-status-banner" id="broadcasterActiveBanner">
            <span>● BROADCASTING LIVE FROM YOUR CAMERA & MIC</span>
            <span id="liveElapsedTimer">00:00</span>
          </div>

          <!-- The live player box now shows only one thing: the video stream itself (added) -->
          <video id="liveVideoPlayer" autoplay playsinline style="width: 100%; height: 100%; object-fit: cover;"></video>

          <!-- Modern Live Audio & Playback Controls Overlay -->
          <div class="live-controls-overlay">
            <div style="display: flex; align-items: center; gap: 14px; flex-wrap: wrap;">
              <button id="btnPlayPause" class="icon-button" style="padding: 6px 12px;" onclick="togglePlayPause()"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg> Pause</button>
              <button id="btnMuteUnmute" class="icon-button" style="padding: 6px 14px; background: var(--ig-gradient); color: white;" onclick="toggleAudioMute()">
                <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg> Unmute Sound
              </button>
              <div style="display: flex; align-items: center; gap: 6px;">
                <span style="font-size: 11px; color: var(--text-dim);">Vol:</span>
                <input type="range" id="volumeSlider" min="0" max="1" step="0.05" value="1" oninput="changeVolume(this.value)" style="width: 75px; accent-color: var(--ig-pink);">
              </div>
              <span id="audioStatusBadge" style="font-size: 11px; color: #34d399; font-weight: 700;">Audio Active</span>
            </div>

            <div style="display: flex; align-items: center; gap: 10px;">
              <span style="font-size: 11px; color: #38bdf8; font-weight: 700;" id="connectionStatusIndicator"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M4.93 4.93a10 10 0 0 0 0 14.14"/><path d="M19.07 4.93a10 10 0 0 0 0 14.14"/></svg> LIVE STREAMING</span>
              <button class="icon-button" style="padding: 6px 12px;" onclick="toggleFullscreen()"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg> Fullscreen</button>
            </div>
          </div>
        </div>

        <div style="margin-top: 18px;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap;">
            <div>
              <h1 style="font-size: 22px; font-weight: 900; color: white;" id="liveStreamTitle">
                <?php echo htmlspecialchars($currentStream['title']); ?>
              </h1>
              <div style="font-size: 12px; color: var(--text-dim); margin-top: 4px;">
                Category: <span style="color: white;"><?php echo htmlspecialchars($currentStream['category']); ?></span> &bull; 
                Hardware Input: <span style="color: #38bdf8;" id="displayHardwareDevice"><?php echo htmlspecialchars($currentStream['camera_device_name'] ?: 'Direct Camera & Microphone'); ?></span>
              </div>
            </div>

            <!-- Creator End Broadcast Control -->
            <?php if ($isCreatorOfCurrent || ($currentUser && $currentUser['role'] === 'admin')): ?>
              <button class="btn-danger-sm" style="padding: 9px 18px; font-size: 13px;" onclick="promptEndBroadcast(<?php echo $currentStream['id']; ?>)">
                ⏹ End Broadcast
              </button>
            <?php endif; ?>
          </div>
          
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border); padding: 14px 0; margin-bottom: 16px; flex-wrap: wrap; gap: 12px;">
            <div style="display: flex; align-items: center; gap: 12px;">
              <img src="<?php echo htmlspecialchars($currentStream['creator_avatar']); ?>" class="story-avatar" style="width: 44px; height: 44px;" alt="">
              <div>
                <div style="font-size: 14px; font-weight: 800; color: white;"><?php echo htmlspecialchars($currentStream['creator_name']); ?></div>
                <div style="font-size: 11px; color: var(--text-dim);"><?php echo number_format($currentStream['creator_subs']); ?> subscribers</div>
              </div>
              <button class="btn-ig-gradient" style="padding: 6px 16px; font-size: 12px; margin-left: 8px;">Subscribe</button>
            </div>

            <div style="display: flex; align-items: center; gap: 8px;">
              <button class="btn-ig-gradient" onclick="openSuperChatModal()"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg> Super Chat</button>
            </div>
          </div>

          <div style="background: #131520; border: 1px solid var(--border); border-radius: var(--radius-md); padding: 16px; font-size: 13px; color: var(--text-muted); line-height: 1.5;">
            <strong style="color: white;">Live Stream Information:</strong><br>
            <?php echo htmlspecialchars($currentStream['description'] ?: 'High-definition live video broadcast direct from Agahozo-Shalom Village Studio.'); ?>
          </div>
        </div>

      <?php else: ?>
        <div style="background: black; border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 60px 30px; text-align: center; height:80vh;">
          <div style="font-size: 48px; margin-bottom: 14px;">VIDEO</div>
          <h2 style="font-size: 22px; font-weight: 900; color: white;">No video Live</h2>
          
          <?php if ($canBroadcast): ?>
            <button class="btn-ig-gradient" onclick="openBroadcasterModal()">Start Live Broadcast</button>
          <?php else: ?>
            <a href="index.php" class="btn-ig-gradient">GO LIVE</a>
          <?php endif; ?>
        </div>
      <?php endif; ?>

    </div>

    <!-- Right Column: Real Live Chat & Super Chats -->
    <div>
      <div class="live-chat-panel">
        <div class="chat-head-bar">
          <span style="font-size: 13px; font-weight: 800; color: white;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg> Live Chat Stream</span>
          <button class="btn-ig-gradient" style="padding: 4px 10px; font-size: 11px;" onclick="openSuperChatModal()"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg> Super Chat</button>
        </div>

        <div class="super-chat-pinned-tray" id="superChatPinnedContainer"></div>

        <div class="chat-messages-stream" id="liveChatMessagesContainer">
          <div class="chat-msg-row">
            <span class="chat-msg-author" style="color: #fb7185;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg> System:</span>
            <span style="color: #f1f5f9;">TELL THE OTHERS TO SEE !!!!!!!</span>
          </div>
        </div>

        <div class="chat-input-box">
          <input type="text" id="liveChatInput" class="form-input" placeholder="Say something in live chat..." style="border-radius: var(--radius-full);" onkeydown="if(event.key==='Enter') sendLiveChat()">
          <button class="btn-ig-gradient" style="padding: 8px 16px;" onclick="sendLiveChat()">Chat</button>
        </div>
      </div>
    </div>

  </div>

  <!-- Hardware Broadcaster Studio Modal -->
  <div class="modal-backdrop" id="modalBroadcaster" style="display: none;">
    <div class="modal-dialog" style="max-width: 580px;">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: white;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5a8 8 0 0 1 8 0M4 14.5a8 8 0 0 1 8 0"/><circle cx="12" cy="12" r="1.5"/><path d="m14 8 6-4"/><path d="M12 12 4 20"/></svg> Broadcaster Studio: Audio &amp; Video Capture</span>
        <button onclick="closeBroadcasterModal()" style="background:none; border:none; color:var(--text-muted); font-size:18px; cursor:pointer;">✕</button>
      </div>
      <div style="padding: 24px; font-size: 13px; color: var(--text-muted);">
        <p>Grant camera and microphone permissions to start broadcasting. Your live camera and sound are delivered to public viewers in real time over LiveKit WebRTC.</p>
        
        <div class="form-group" style="margin-top: 14px;">
          <label class="form-label">Broadcast Title</label>
          <input type="text" id="liveInputTitle" class="form-input" placeholder="e.g. Live Q&A from the Cinema Village" value="WATCH LIVE">
        </div>

        <div class="form-group">
          <label class="form-label">Category</label>
          <select id="liveInputCategory" class="form-select">
            <option value="Live Streams" selected>Live Streams</option>
            <option value="Landscape">Landscape</option>
            <option value="Street">Street Cinema</option>
            <option value="Nature">Nature & Wildlife</option>
            <option value="Architectural">Architectural</option>
            <option value="Cinematic Reel">Cinematic Reel</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">Select Camera Input Device</label>
          <select id="cameraDeviceSelect" class="form-select"></select>
        </div>

        <div class="form-group">
          <label class="form-label">Select Microphone Input Device</label>
          <select id="micDeviceSelect" class="form-select"></select>
        </div>

        <div id="deviceErrorMessage" style="display: none; padding: 10px; background: rgba(239,68,68,0.15); border: 1px solid #ef4444; border-radius: 8px; color: #fca5a5; font-size: 12px; margin-top: 12px;"></div>

        <button class="btn-ig-gradient" id="btnLaunchLive" style="width: 100%; justify-content: center; margin-top: 18px; padding: 13px; font-size: 14px;" onclick="startLiveBroadcast()">
          Start Live Stream Broadcast
        </button>
      </div>
    </div>
  </div>

  <!-- End Stream Action Modal: Prompt to Save & Publish as Video Post -->
  <div class="modal-backdrop" id="modalEndStreamAction" style="display: none;">
    <div class="modal-dialog" style="max-width: 520px;">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: white;">⏹ End Live Broadcast</span>
        <button onclick="closeEndStreamModal()" style="background:none; border:none; color:var(--text-muted); font-size:18px; cursor:pointer;">✕</button>
      </div>
      <div style="padding: 24px; text-align: center;">
        <div style="font-size: 40px; margin-bottom: 12px;"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color: var(--ig-pink);"><path d="m23 7-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg></div>
        <h3 style="font-size: 18px; font-weight: 800; color: white; margin-bottom: 8px;">
          Do you want to make this live stream available on your public page after ending?
        </h3>
        <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 24px;">
          Choosing <strong>Save and Publish</strong> will save the recorded video, title, and audio to the database, making it available as a normal video on your channel and public feed.
        </p>

        <div style="display: flex; flex-direction: column; gap: 10px;">
          <button class="btn-ig-gradient" style="justify-content: center; padding: 12px; font-size: 14px;" onclick="confirmEndBroadcast(1)">
            ✔ Save and Publish as Video Post
          </button>
          <button class="icon-button" style="justify-content: center; padding: 12px; font-size: 13px; border-color: rgba(255,255,255,0.15);" onclick="confirmEndBroadcast(0)">
            ✖ Don't Save Publicly (End Stream Only)
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- Super Chat Modal -->
  <div class="modal-backdrop" id="modalSuperChat" style="display: none;">
    <div class="modal-dialog">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: #fbbf24;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg> Send Super Chat</span>
        <button onclick="closeSuperChatModal()" style="background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer;">✕</button>
      </div>
      <div style="padding: 20px;">
        <div class="form-group">
          <label class="form-label">Contribution Amount (USD)</label>
          <select id="scAmount" class="form-select">
            <option value="5">$5.00 USD — Blue Tier</option>
            <option value="10">$10.00 USD — Green Tier</option>
            <option value="25" selected>$25.00 USD — Gold Tier</option>
            <option value="50">$50.00 USD — Orange Tier</option>
            <option value="100">$100.00 USD — Magenta VIP Tier</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Message</label>
          <textarea id="scMsg" class="form-textarea" rows="3" placeholder="Message to be pinned in live stream..."></textarea>
        </div>
        <button class="btn-ig-gradient" style="width: 100%; justify-content: center;" onclick="submitSuperChat()">
          Confirm & Send Super Chat
        </button>
      </div>
    </div>
  </div>

  <!--
    LiveKit WebRTC client SDK (CDN). This is the real-time transport for public
    broadcasts. The member-to-member 1:1 calling system in livekit-handler.js is
    completely separate and untouched. Requires internet access to load the SDK,
    and a real LIVEKIT_HOST / API key / secret configured in config.php.
  -->
  <script src="https://cdn.jsdelivr.net/npm/livekit-client@2/dist/livekit-client.umd.min.js"></script>

  <script>
    const streamId = <?php echo (int)($currentStream['id'] ?? 0); ?>;
    const isCurrentCreator = <?php echo ($isCreatorOfCurrent ? 'true' : 'false'); ?>;
    const streamIsLive = <?php echo ($streamIsLive ? 'true' : 'false'); ?>;

    // ---- Broadcaster-side state (LiveKit publish + local replay recording) ----
    let localStream = null;            // getUserMedia camera+mic (preview + replay + publish source)
    let broadcastRoom = null;          // LiveKit Room the creator publishes into
    let liveMediaRecorder = null;      // LOCAL recording used only to build the replay file
    let frameUploadInterval = null;    // poster/thumbnail refresh only (NOT the video transport)
    let broadcastStartTime = null;
    let broadcastTimerInterval = null;
    let broadcasterCountInterval = null;
    let pendingEndingStreamId = null;

    // ---- Viewer-side state (LiveKit subscribe only) ----
    let viewerRoom = null;             // LiveKit Room the viewer subscribes to (never publishes)
    let viewerHeartbeatInterval = null;
    let viewerJoined = false;

    // Stable per-tab token so the backend can count real, distinct viewers.
    const viewerSessionToken = (function () {
      try {
        let t = sessionStorage.getItem('asyv_viewer_session_token');
        if (!t) {
          t = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
          sessionStorage.setItem('asyv_viewer_session_token', t);
        }
        return t;
      } catch (e) {
        return 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      }
    })();

    function livekitReady() {
      return typeof window.LivekitClient !== 'undefined' && !!window.LivekitClient.Room;
    }

    /* Inline SVG interface icons for the live player controls + status line (no emojis) */
    const LV_ICONS = {
      radio:  '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M4.93 4.93a10 10 0 0 0 0 14.14"/><path d="M19.07 4.93a10 10 0 0 0 0 14.14"/></svg>',
      refresh:'<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 19.49 15"/></svg>',
      warn:   '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
      power:  '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>',
      eye:    '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
      pause:  '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
      play:   '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
      volOn:  '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
      volOff: '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
    };

    function setConnectionStatus(text, color) {
      const el = document.getElementById('connectionStatusIndicator');
      if (el) {
        if (color) el.style.color = color;
        text = String(text).replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]\s*/gu, '');
        const t = text.toLowerCase();
        let icon = LV_ICONS.radio;
        if (t.indexOf('reconnect') === 0 || t.indexOf('connecting') === 0 || t.indexOf('requesting') === 0) icon = LV_ICONS.refresh;
        else if (t.indexOf('stream ended') === 0 || t.indexOf('disconnected') === 0) icon = LV_ICONS.power;
        else if (t.indexOf('livekit sdk') === 0 || t.indexOf('unable') === 0 || t.indexOf('broadcast failed') === 0 || t.indexOf('connection failed') === 0) icon = LV_ICONS.warn;
        else if (t.indexOf('weak') === 0) icon = LV_ICONS.warn;
        el.innerHTML = '';
        const ico = document.createElement('span');
        ico.innerHTML = icon;
        el.appendChild(ico);
        el.appendChild(document.createTextNode(' ' + text));
      }
    }

    function setViewerCount(n) {
      const el = document.getElementById('liveViewerCountDisplay');
      if (el) el.innerHTML = LV_ICONS.eye + ' ' + Number(n || 0).toLocaleString() + ' watching';
    }

    function markStreamEnded() {
      const badge = document.getElementById('liveBadgeIndicator');
      if (badge) { badge.innerText = 'ENDED'; badge.style.background = '#64748b'; }
      setConnectionStatus('⚪ STREAM ENDED', '#94a3b8');
    }

    // Real connection-quality label sourced from LiveKit's own RTT/packet-loss
    // metric — this is a genuine signal, not a fabricated bandwidth estimate.
    function qualityLabel(quality) {
      const CQ = window.LivekitClient.ConnectionQuality;
      if (quality === CQ.Excellent) return 'Excellent';
      if (quality === CQ.Good) return 'Good';
      if (quality === CQ.Poor) return 'Weak';
      if (quality === CQ.Lost) return 'Lost';
      return 'Measuring';
    }

    // Controls
    function togglePlayPause() {
      const v = document.getElementById('liveVideoPlayer');
      const btn = document.getElementById('btnPlayPause');

      // Viewer clicked play before media arrived — (re)attempt the LiveKit join now.
      if (!v.srcObject && streamId && !isCurrentCreator) {
        initViewerStreamReception();
        btn.innerHTML = LV_ICONS.pause + ' Pause';
        return;
      }

      if (v.paused) {
        v.play();
        btn.innerHTML = LV_ICONS.pause + ' Pause';
      } else {
        v.pause();
        btn.innerHTML = LV_ICONS.play + ' Play';
      }
    }

    function toggleAudioMute() {
      const v = document.getElementById('liveVideoPlayer');
      const btn = document.getElementById('btnMuteUnmute');
      const badge = document.getElementById('audioStatusBadge');
      
      const newMuted = !v.muted;
      v.muted = newMuted;

      if (!newMuted) {
        btn.innerHTML = LV_ICONS.volOff + ' Mute Sound';
        badge.innerText = 'Sound: ON';
        badge.style.color = '#34d399';
        v.play().catch(() => {});
      } else {
        btn.innerHTML = LV_ICONS.volOn + ' Unmute Sound';
        badge.innerText = 'Sound: MUTED';
        badge.style.color = '#f87171';
      }
    }

    function changeVolume(val) {
      const v = document.getElementById('liveVideoPlayer');
      const vol = parseFloat(val);
      v.volume = vol;
      if (vol > 0 && v.muted) {
        v.muted = false;
        document.getElementById('btnMuteUnmute').innerHTML = LV_ICONS.volOff + ' Mute Sound';
      }
    }

    function toggleFullscreen() {
      const container = document.getElementById('livePlayerContainer');
      if (!document.fullscreenElement) {
        container.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen();
      }
    }

    // ==========================================
    // CAMERA / MICROPHONE CAPTURE (capability-aware, safe fallback)
    // ==========================================
    function buildCameraConstraints(deviceId) {
      const video = {
        width: { ideal: 1920 },
        height: { ideal: 1080 },
        frameRate: { ideal: 30, max: 60 },
        aspectRatio: { ideal: 16 / 9 }
      };
      if (deviceId) video.deviceId = { exact: deviceId };
      return video;
    }

    function buildAudioConstraints(deviceId) {
      // "Stable audio over maximum video resolution": firm voice-processing flags.
      const audio = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1
      };
      if (deviceId) audio.deviceId = { exact: deviceId };
      return audio;
    }

    // Upgrade to 60fps / continuous autofocus ONLY where the device genuinely
    // reports support. Never requests impossible constraints; always safe to skip.
    async function enhanceCameraTrack(track) {
      try {
        if (!track || typeof track.getCapabilities !== 'function') return;
        const caps = track.getCapabilities() || {};
        const advanced = {};
        if (caps.frameRate && caps.frameRate.max >= 60) {
          advanced.frameRate = { ideal: 60, max: 60 };
        }
        if (Array.isArray(caps.focusMode) && caps.focusMode.indexOf('continuous') !== -1) {
          advanced.focusMode = 'continuous';
        }
        if (Object.keys(advanced).length && typeof track.applyConstraints === 'function') {
          await track.applyConstraints({ advanced: [advanced] });
        }
      } catch (e) {
        // Keep the working track as-is; enhancement is best-effort only.
      }
    }

    function readStoredDevices() {
      try {
        const raw = sessionStorage.getItem('asyv_bc_devices');
        if (!raw) return { cam: '', mic: '' };
        const o = JSON.parse(raw);
        return { cam: o.cam || '', mic: o.mic || '' };
      } catch (e) { return { cam: '', mic: '' }; }
    }

    async function acquireBroadcasterMedia() {
      const stored = readStoredDevices();
      const camSel = document.getElementById('cameraDeviceSelect');
      const micSel = document.getElementById('micDeviceSelect');
      const camId = (camSel && camSel.value) ? camSel.value : stored.cam;
      const micId = (micSel && micSel.value) ? micSel.value : stored.mic;

      const constraints = { video: buildCameraConstraints(camId), audio: buildAudioConstraints(micId) };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (e) {
        // Safe fallback: drop exact/advanced constraints, retry with plain defaults.
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      }
      const vt = stream.getVideoTracks()[0];
      if (vt) await enhanceCameraTrack(vt);
      return stream;
    }

    // ==========================================
    // STREAMER BROADCAST INGESTION (LiveKit publish)
    // ==========================================
    function openBroadcasterModal() {
      document.getElementById('modalBroadcaster').style.display = 'flex';
      const errBox = document.getElementById('deviceErrorMessage');
      if (errBox) errBox.style.display = 'none';

      if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
        navigator.mediaDevices.enumerateDevices().then(devices => {
          const camSelect = document.getElementById('cameraDeviceSelect');
          const micSelect = document.getElementById('micDeviceSelect');
          camSelect.innerHTML = '';
          micSelect.innerHTML = '';

          devices.forEach(d => {
            const opt = document.createElement('option');
            opt.value = d.deviceId;
            opt.text = d.label || `${d.kind} (${d.deviceId.slice(0,8)})`;
            if (d.kind === 'videoinput') camSelect.appendChild(opt);
            if (d.kind === 'audioinput') micSelect.appendChild(opt);
          });

          if (camSelect.options.length === 0) {
            camSelect.innerHTML = '<option value="">Default System Camera</option>';
          }
          if (micSelect.options.length === 0) {
            micSelect.innerHTML = '<option value="">Default Microphone</option>';
          }
        }).catch(err => {
          console.warn('Device enumeration error:', err);
        });
      }
    }

    function closeBroadcasterModal() {
      document.getElementById('modalBroadcaster').style.display = 'none';
    }

    function showDeviceError(msg) {
      const errBox = document.getElementById('deviceErrorMessage');
      if (errBox) { errBox.innerText = msg; errBox.style.display = 'block'; }
    }

    async function startLiveBroadcast() {
      const title = document.getElementById('liveInputTitle').value.trim() || 'Live Broadcast';
      const category = document.getElementById('liveInputCategory').value || 'Live Streams';
      const camId = document.getElementById('cameraDeviceSelect').value;
      const micId = document.getElementById('micDeviceSelect').value;
      const errBox = document.getElementById('deviceErrorMessage');
      const btn = document.getElementById('btnLaunchLive');

      errBox.style.display = 'none';
      btn.disabled = true;
      btn.innerText = 'Requesting Camera & Mic Access...';

      try {
        // Request real camera and microphone permission with track constraints
        localStream = await acquireBroadcasterMedia();

        // Preview in broadcaster's own monitor — attached the instant permission is granted
        const v = document.getElementById('liveVideoPlayer');
        if (v) {
          v.srcObject = localStream;
          v.muted = true; // prevent audio feedback loop on creator's own speaker
          v.play().catch(() => {});
        }

        btn.innerText = 'Initializing Live Stream in Database...';

        // Persist the chosen devices so capture survives the redirect below.
        try { sessionStorage.setItem('asyv_bc_devices', JSON.stringify({ cam: camId, mic: micId })); } catch (e) {}

        const fd = new FormData();
        fd.append('title', title);
        fd.append('category', category);
        fd.append('camera_device_name', camId ? 'Hardware Camera & Mic Ingest' : 'System Camera & Microphone');
        fd.append('stream_source_type', 'webcam');

        const res = await fetch('api.php?action=create_live_stream', { method: 'POST', body: fd });
        const data = await res.json();

        if (data.success) {
          closeBroadcasterModal();
          // Reload straight into this stream's live page so the server-rendered
          // player + End Broadcast controls exist. resumeBroadcasterCaptureOnLoad()
          // then re-acquires media and connects to LiveKit with a fresh token.
          window.location.href = 'live.php?stream_id=' + data.stream_id;
          return;
        } else {
          errBox.innerText = data.error || 'Failed to start live stream.';
          errBox.style.display = 'block';
        }
      } catch (err) {
        errBox.innerText = describeCaptureError(err);
        errBox.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.innerText = 'Start Live Stream Broadcast';
      }
    }

    function describeCaptureError(err) {
      let msg = 'Could not access camera or microphone: ' + (err && err.message ? err.message : 'unknown error');
      if (!err) return msg;
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        msg = 'Permission denied: Please allow camera and microphone access in your browser to broadcast live.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        msg = 'Device not found: No camera or microphone was detected on this device.';
      } else if (err.name === 'NotReadableError') {
        msg = 'Device in use: Your camera or microphone is already in use by another application.';
      }
      return msg;
    }

    function updateBroadcastTimer() {
      if (!broadcastStartTime) return;
      const elapsed = Math.floor((Date.now() - broadcastStartTime) / 1000);
      const m = Math.floor(elapsed / 60);
      const s = elapsed % 60;
      const el = document.getElementById('liveElapsedTimer');
      if (el) el.innerText = `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    }

    // Runs when the creator's browser lands on this page for a stream they already
    // started (right after the redirect from the Broadcaster Studio modal, or on a
    // manual refresh): re-acquires capture, connects to LiveKit, and publishes.
    async function resumeBroadcasterCaptureOnLoad() {
      const banner = document.getElementById('broadcasterActiveBanner');
      try {
        if (!livekitReady()) {
          setConnectionStatus('⚠️ LiveKit SDK unavailable — check connection', '#f87171');
          showDeviceError('The LiveKit WebRTC library could not be loaded. Check your internet connection and reload.');
          return;
        }

        setConnectionStatus('🟡 Requesting camera & microphone…', '#fbbf24');
        localStream = await acquireBroadcasterMedia();

        const v = document.getElementById('liveVideoPlayer');
        if (v) {
          v.srcObject = localStream;
          v.muted = true; // avoid feedback on the creator's own speakers
          v.play().catch(() => {});
        }

        setConnectionStatus('🟡 Connecting to broadcast room…', '#fbbf24');
        const tok = await fetchBroadcasterToken(streamId);
        await connectBroadcastRoom(tok.livekit_url, tok.token);

        // Only now — tracks genuinely published — do we declare ON AIR.
        if (banner) banner.style.display = 'flex';
        setConnectionStatus('🔴 ON AIR', '#ef4444');

        broadcastStartTime = Date.now();
        broadcastTimerInterval = setInterval(updateBroadcastTimer, 1000);

        startReplayRecorder(streamId);
        startPosterCapture(streamId);
      } catch (err) {
        setConnectionStatus('⚠️ ' + (err && err.message ? err.message : 'Broadcast failed'), '#f87171');
        showDeviceError(describeCaptureError(err));
      }
    }

    async function fetchBroadcasterToken(sId) {
      const res = await fetch(`api.php?action=get_broadcaster_token&stream_id=${sId}`);
      const data = await res.json();
      if (!data || !data.success || !data.token) {
        throw new Error((data && data.error) ? data.error : 'Unable to obtain broadcast token.');
      }
      return data;
    }

    async function connectBroadcastRoom(url, token) {
      await cleanupBroadcastRoom();
      const { VideoPresets } = window.LivekitClient;

      broadcastRoom = new window.LivekitClient.Room({
        // Broadcaster publishes; dynacast pauses simulcast layers nobody receives.
        dynacast: true,
        publishDefaults: {
          simulcast: true,
          videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360, VideoPresets.h720],
          videoCodec: 'vp8',
          dtx: true,
          red: true
        },
        reconnectPolicy: {
          nextRetryDelayInMs: (ctx) => (ctx.retryCount > 12 ? null : Math.min(1000 * Math.pow(1.5, ctx.retryCount), 10000))
        }
      });

      wireBroadcastRoomEvents(broadcastRoom);
      await broadcastRoom.connect(url, token);

      // Publish the exact tracks we already captured (honors device selection and
      // avoids opening the camera/mic a second time — no duplicate tracks).
      const vt = localStream ? localStream.getVideoTracks()[0] : null;
      const at = localStream ? localStream.getAudioTracks()[0] : null;
      if (vt) await broadcastRoom.localParticipant.publishTrack(vt, { source: 'camera' });
      if (at) await broadcastRoom.localParticipant.publishTrack(at, { source: 'microphone' });
    }

    function wireBroadcastRoomEvents(room) {
      const { RoomEvent } = window.LivekitClient;

      room.on(RoomEvent.Reconnecting, () => setConnectionStatus('🟡 Reconnecting…', '#fbbf24'));
      room.on(RoomEvent.Reconnected, () => setConnectionStatus('🔴 ON AIR', '#ef4444'));
      room.on(RoomEvent.Disconnected, () => setConnectionStatus('⚪ Disconnected', '#94a3b8'));
      room.on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
        if (!room.localParticipant || !participant) return;
        if (participant.identity !== room.localParticipant.identity) return;
        if (room.state === 'connected') setConnectionStatus('🔴 ON AIR • ' + qualityLabel(quality), '#ef4444');
      });
    }

    // LOCAL recording whose only purpose is to build the replay file for
    // "Save and Publish". It is NOT the live transport (that is LiveKit).
    function pickRecorderMime() {
      const candidates = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
      for (const m of candidates) {
        if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m;
      }
      return '';
    }

    function startReplayRecorder(sId) {
      if (!localStream || typeof MediaRecorder === 'undefined') return;
      try {
        const mime = pickRecorderMime();
        liveMediaRecorder = mime ? new MediaRecorder(localStream, { mimeType: mime }) : new MediaRecorder(localStream);
      } catch (e) {
        try { liveMediaRecorder = new MediaRecorder(localStream); } catch (e2) { liveMediaRecorder = null; }
      }
      if (!liveMediaRecorder) return;

      liveMediaRecorder.ondataavailable = function (e) {
        if (e.data && e.data.size > 0) {
          const fd = new FormData();
          fd.append('stream_id', sId);
          fd.append('video_chunk', e.data, 'chunk.webm');
          fd.append('is_append', '1');
          fetch('api.php?action=upload_live_chunk', { method: 'POST', body: fd }).catch(() => {});
        }
      };
      liveMediaRecorder.start(4000);
    }

    // Occasional still frame used only as the replay poster/thumbnail by
    // save_ended_live_stream. Deliberately low-frequency — it is not the stream.
    function startPosterCapture(sId) {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const v = document.getElementById('liveVideoPlayer');
      const grab = () => {
        if (v && v.readyState >= 2 && v.videoWidth) {
          canvas.width = v.videoWidth;
          canvas.height = v.videoHeight;
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const fd = new FormData();
          fd.append('stream_id', sId);
          fd.append('frame_data', canvas.toDataURL('image/jpeg', 0.7));
          fetch('api.php?action=upload_live_frame', { method: 'POST', body: fd }).catch(() => {});
        }
      };
      setTimeout(grab, 2500);
      frameUploadInterval = setInterval(grab, 30000);
    }

    async function cleanupBroadcastRoom() {
      if (broadcastRoom) {
        try { await broadcastRoom.disconnect(); } catch (e) {}
        broadcastRoom = null;
      }
    }

    // Read-only viewer-count refresh for the broadcaster (does not register presence).
    function refreshBroadcasterViewerCount() {
      fetch(`api.php?action=get_live_stream_details&stream_id=${streamId}`)
        .then(r => r.json())
        .then(d => {
          if (d && d.stream) {
            setViewerCount(d.stream.viewer_count);
            if (d.stream.stream_status === 'ended') markStreamEnded();
          }
        }).catch(() => {});
    }

    // ==========================================
    // PUBLIC VIEWER RECEPTION (LiveKit subscribe-only)
    // The viewer NEVER publishes camera or microphone tracks.
    // ==========================================
    async function initViewerStreamReception() {
      if (!streamId || isCurrentCreator || viewerJoined) return;

      if (!livekitReady()) {
        setConnectionStatus('⚠️ LiveKit SDK unavailable — check connection', '#f87171');
        return;
      }

      try {
        setConnectionStatus('🟡 Connecting to live stream…', '#fbbf24');
        const res = await fetch(`api.php?action=join_live_stream&stream_id=${streamId}&viewer_session_token=${encodeURIComponent(viewerSessionToken)}`);
        const data = await res.json();
        if (!data || !data.success) {
          setConnectionStatus('⚠️ ' + ((data && data.error) || 'Unable to join stream'), '#f87171');
          if (data && data.stream_status === 'ended') markStreamEnded();
          return;
        }
        if (data.stream_status !== 'live') { markStreamEnded(); return; }

        viewerJoined = true;
        await connectViewerRoom(data.livekit_url, data.token);
      } catch (err) {
        viewerJoined = false;
        setConnectionStatus('⚠️ ' + (err && err.message ? err.message : 'Connection failed'), '#f87171');
      }
    }

    async function connectViewerRoom(url, token) {
      await cleanupViewerRoom();

      viewerRoom = new window.LivekitClient.Room({
        // adaptiveStream gives each viewer a quality matched to their own
        // viewport/bandwidth — real per-viewer adaptivity, not a fake indicator.
        adaptiveStream: true,
        dynacast: false
      });

      wireViewerRoomEvents(viewerRoom);
      await viewerRoom.connect(url, token);

      // Attach any tracks already present (broadcaster may have published first).
      refreshViewerPlayback();
      setConnectionStatus('🟢 LIVE', '#38bdf8');
    }

    function wireViewerRoomEvents(room) {
      const { RoomEvent } = window.LivekitClient;

      room.on(RoomEvent.TrackSubscribed, () => { refreshViewerPlayback(); setConnectionStatus('🟢 LIVE', '#38bdf8'); });
      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        try { track.detach().forEach(el => el.remove()); } catch (e) {}
        refreshViewerPlayback();
      });
      room.on(RoomEvent.Reconnecting, () => setConnectionStatus('🟡 Reconnecting…', '#fbbf24'));
      room.on(RoomEvent.Reconnected, () => { setConnectionStatus('🟢 LIVE', '#38bdf8'); refreshViewerPlayback(); });
      room.on(RoomEvent.Disconnected, () => markStreamEnded());
      room.on(RoomEvent.ParticipantDisconnected, () => markStreamEnded());
      room.on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
        if (!participant || room.localParticipant && participant.identity === room.localParticipant.identity) return;
        if (room.state === 'connected') setConnectionStatus('🟢 LIVE • ' + qualityLabel(quality) + ' signal', '#38bdf8');
      });
    }

    // Combine the broadcaster's remote video + audio into the single existing
    // <video> element so the play/mute/volume controls keep working on one node.
    function refreshViewerPlayback() {
      const v = document.getElementById('liveVideoPlayer');
      if (!v || !viewerRoom) return;

      const combined = new MediaStream();
      viewerRoom.remoteParticipants.forEach(p => {
        p.videoTrackPublications.forEach(pub => {
          if (pub.track && pub.track.mediaStreamTrack) combined.addTrack(pub.track.mediaStreamTrack);
        });
        p.audioTrackPublications.forEach(pub => {
          if (pub.track && pub.track.mediaStreamTrack) combined.addTrack(pub.track.mediaStreamTrack);
        });
      });

      if (combined.getTracks().length === 0) return;

      if (v.srcObject !== combined) v.srcObject = combined;
      v.style.objectFit = 'cover';
      v.play().catch(() => {
        // Autoplay-with-sound blocked: show video muted; the sound button unmutes.
        v.muted = true;
        v.play().catch(() => {});
        const btn = document.getElementById('btnMuteUnmute');
        const badge = document.getElementById('audioStatusBadge');
        if (btn) btn.innerHTML = LV_ICONS.volOn + ' Unmute Sound';
        if (badge) { badge.innerText = 'Sound: MUTED'; badge.style.color = '#f87171'; }
      });
    }

    async function cleanupViewerRoom() {
      if (viewerRoom) {
        try { await viewerRoom.disconnect(); } catch (e) {}
        viewerRoom = null;
      }
      viewerJoined = false;
    }

    // Registers this tab's real presence and updates the on-screen viewer count.
    function startViewerHeartbeat() {
      const send = () => {
        const body = new URLSearchParams();
        body.append('stream_id', String(streamId));
        body.append('viewer_session_token', viewerSessionToken);
        fetch('api.php?action=heartbeat_live_viewer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString()
        }).then(r => r.json()).then(d => {
          if (d && typeof d.viewer_count !== 'undefined') setViewerCount(d.viewer_count);
        }).catch(() => {});
      };
      send();
      viewerHeartbeatInterval = setInterval(send, 8000);
    }

    // ==========================================
    // STREAM ENDING ACTIONS (SAVE & PUBLISH VS DON'T SAVE)
    // ==========================================
    function promptEndBroadcast(id) {
      pendingEndingStreamId = id;
      document.getElementById('modalEndStreamAction').style.display = 'flex';
    }

    function closeEndStreamModal() {
      document.getElementById('modalEndStreamAction').style.display = 'none';
    }

    async function confirmEndBroadcast(savePublicly) {
      const id = pendingEndingStreamId || streamId;
      if (!id) return;

      // Stop the local replay recording and hardware capture.
      if (liveMediaRecorder && liveMediaRecorder.state !== 'inactive') {
        try { liveMediaRecorder.stop(); } catch (e) {}
      }
      // Leave the LiveKit broadcast room before finalizing.
      await cleanupBroadcastRoom();
      if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
      }
      clearInterval(frameUploadInterval);
      clearInterval(broadcastTimerInterval);
      clearInterval(broadcasterCountInterval);

      const fd = new FormData();
      fd.append('stream_id', id);
      fd.append('save_publicly', savePublicly);

      try {
        // Small delay lets the final recorder chunk flush/upload before publish.
        await new Promise(r => setTimeout(r, 600));
        const res = await fetch('api.php?action=save_ended_live_stream', { method: 'POST', body: fd });
        const data = await res.json();
        closeEndStreamModal();

        if (data.success) {
          alert(data.message);
          window.location.href = savePublicly ? 'index.php' : 'live.php';
        } else {
          alert(data.error || 'Failed to finalize stream.');
        }
      } catch (err) {
        alert('Network error finalizing live stream.');
      }
    }

    // ==========================================
    // LIVE CHAT & SUPER CHATS
    // ==========================================
    async function loadLiveChat() {
      if (!streamId) return;
      try {
        const res = await fetch(`api.php?action=get_live_chat&stream_id=${streamId}`);
        const data = await res.json();
        const container = document.getElementById('liveChatMessagesContainer');
        if (data.chat && container) {
          container.innerHTML = data.chat.map(m => `
            <div class="chat-msg-row">
              <span class="chat-msg-author" style="color: ${m.author_role === 'admin' ? '#fb7185' : '#38bdf8'};">${escapeHtml(m.author_name)}:</span>
              <span style="color: white;">${escapeHtml(m.message_text)}</span>
            </div>
          `).join('');
          container.scrollTop = container.scrollHeight;
        }
      } catch (err) {}
    }

    async function sendLiveChat() {
      if (!streamId) return;
      const input = document.getElementById('liveChatInput');
      const text = input.value.trim();
      if (!text) return;

      const fd = new FormData();
      fd.append('stream_id', streamId);
      fd.append('message', text);
      const res = await fetch('api.php?action=send_live_chat', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        input.value = '';
        loadLiveChat();
      } else {
        alert(data.error || 'Please sign in to chat.');
      }
    }

    function openSuperChatModal() { document.getElementById('modalSuperChat').style.display = 'flex'; }
    function closeSuperChatModal() { document.getElementById('modalSuperChat').style.display = 'none'; }

    async function submitSuperChat() {
      if (!streamId) return;
      const amt = document.getElementById('scAmount').value;
      const msg = document.getElementById('scMsg').value;
      const fd = new FormData();
      fd.append('stream_id', streamId);
      fd.append('amount', amt);
      fd.append('message', msg);
      fd.append('color_tier', 'gold');

      const res = await fetch('api.php?action=send_super_chat', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        closeSuperChatModal();
        loadLiveChat();
      } else {
        alert(data.error || 'Super Chat failed.');
      }
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    document.addEventListener('DOMContentLoaded', () => {
      if (!streamId) return;

      loadLiveChat();
      setInterval(loadLiveChat, 3000);

      if (isCurrentCreator && streamIsLive) {
        // Broadcaster: publish camera+mic to LiveKit, record replay locally.
        resumeBroadcasterCaptureOnLoad();
        broadcasterCountInterval = setInterval(refreshBroadcasterViewerCount, 6000);
      } else if (streamIsLive) {
        // Viewer: subscribe to LiveKit (never publish) and register real presence.
        initViewerStreamReception();
        startViewerHeartbeat();
      } else {
        markStreamEnded();
      }
    });

    // Clean disconnect on tab close so presence drops and hardware lights turn off.
    window.addEventListener('beforeunload', () => {
      try { if (broadcastRoom) broadcastRoom.disconnect(); } catch (e) {}
      try { if (viewerRoom) viewerRoom.disconnect(); } catch (e) {}
      try { if (localStream) localStream.getTracks().forEach(t => t.stop()); } catch (e) {}
    });
  </script>
</body>
</html>
