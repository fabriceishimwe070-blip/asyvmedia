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
  <title>ASYVMEDIA — Village Cinema, Vertical Shorts & Monetization</title>
  <meta name="description" content="YouTube-style media platform with Instagram-inspired visual styling, vertical shorts, widescreen cinema features, photography exhibitions, live streaming, and monetization.">
  <link rel="stylesheet" href="style.css">
  <link rel="stylesheet" href="asyv_slideshow.css">
  <style>
    /* YouTube-Shorts-style vertical scrolling feed */
    .shorts-scroll-container {
      height: min(86vh, calc(100vh - 110px));
      max-width: 420px;
      width: 100%;
      overflow-y: scroll;
      scroll-snap-type: y mandatory;
      scrollbar-width: none;
      -ms-overflow-style: none;
      border-radius: 36px;
      overscroll-behavior-y: contain;
      -webkit-overflow-scrolling: touch;
    }
    .shorts-scroll-container::-webkit-scrollbar { display: none; }
    .shorts-scroll-item {
      height: min(86vh, calc(100vh - 110px));
      max-width: 420px;
      width: 100%;
      scroll-snap-align: start;
      scroll-snap-stop: always;
      position: relative;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    /* Video Theater overlay + responsive two-column layout (page-scoped) */
    .theater-modal-wrapper {
      position: fixed;
      inset: 0;
      z-index: 1000;
      background: rgba(0, 0, 0, 0.92);
      backdrop-filter: blur(6px);
      overflow-y: auto;
      padding: 24px;
    }
    .theater-main-stage {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 360px;
      gap: 24px;
      max-width: 1400px;
      margin: 0 auto;
      align-items: start;
    }
    @media (max-width: 980px) {
      .theater-main-stage { grid-template-columns: minmax(0, 1fr); }
    }
    .theater-video-column { min-width: 0; }
    .theater-player-frame {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      background: #000;
      border-radius: var(--radius-lg);
      overflow: hidden;
      border: 1px solid var(--border);
    }
    .theater-info-pane { padding: 16px 0; }
    .theater-sidebar-column {
      position: sticky;
      top: 0;
      max-height: calc(100vh - 48px);
      overflow-y: auto;
    }
    .theater-related-card {
      display: flex;
      gap: 10px;
      cursor: pointer;
      padding: 6px;
      border-radius: var(--radius-md);
      transition: background 0.15s;
    }
    .theater-related-card:hover { background: rgba(255, 255, 255, 0.05); }
    .theater-related-thumb {
      width: 132px;
      height: 74px;
      flex-shrink: 0;
      border-radius: 8px;
      object-fit: cover;
      background: #000;
    }

    /* On small screens the fullscreen frame should breathe without wasting edge padding */
    @media (max-width: 640px) {
      #shortsTheaterModal.theater-modal-wrapper { padding: 8px; }
      .shorts-scroll-container, .shorts-scroll-item, .shorts-frame { max-width: 100%; }
      .shorts-scroll-container, .shorts-scroll-item {
        height: min(86vh, calc(100dvh - 76px));
      }
    }

    /* Shorts interaction rail + metadata overlay (page-scoped) */
    .shorts-frame {
      position: relative;
      height: 100%;
      width: 100%;
      max-width: 420px;
      aspect-ratio: 9 / 16;
      margin: 0 auto;
      border-radius: 28px;
      overflow: hidden;
      background: #000;
      box-shadow: 0 8px 40px rgba(0, 0, 0, 0.6);
    }
    .shorts-frame video { width: 100%; height: 100%; object-fit: cover; }
    .shorts-meta-overlay {
      position: absolute;
      left: 0; right: 68px; bottom: 0;
      padding: 64px 22px 26px 22px;
      background: linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.35) 55%, transparent 100%);
      color: #fff;
      pointer-events: none;
    }
    .shorts-meta-overlay .shorts-desc {
      font-size: 12px;
      color: #e2e8f0;
      margin-top: 4px;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .shorts-action-rail {
      position: absolute;
      right: 14px;
      bottom: 30px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
      z-index: 20;
    }
    .shorts-rail-btn {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      background: none;
      border: none;
      cursor: pointer;
      color: #fff;
      font-size: 22px;
      line-height: 1;
      text-shadow: 0 1px 4px rgba(0,0,0,0.7);
      padding: 0;
    }
    .shorts-rail-btn .rail-count { font-size: 11px; font-weight: 700; }
    .shorts-rail-btn.active { color: #f43f5e; }
    .shorts-rail-btn.follow-active { color: #38bdf8; }
    /* Polished frosted-glass icon tokens for every action in the shorts rail */
    .shorts-rail-btn > span:first-child {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.12);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
      transition: transform 0.15s ease, background 0.15s ease;
    }
    .shorts-rail-btn:hover > span:first-child { background: rgba(255, 255, 255, 0.18); transform: translateY(-2px); }
    .shorts-rail-btn:active > span:first-child { transform: scale(0.93); }
    .shorts-rail-btn:focus-visible { outline: 2px solid #f472b6; outline-offset: 2px; border-radius: 10px; }
    .shorts-rail-btn.active > span:first-child svg { fill: currentColor; }
    .shorts-comment-panel {
      position: absolute;
      left: 50%;
      transform: translateX(-50%);
      bottom: 0;
      width: 100%;
      max-width: 420px;
      height: 62%;
      margin-bottom: 14px;
      background: #131520;
      border-top-left-radius: 18px;
      border-top-right-radius: 18px;
      border: 1px solid var(--border);
      z-index: 60;
      display: none;
      flex-direction: column;
    }
    .liked-state { color: #f43f5e !important; }
    .subscribed-state { background: #334155 !important; color: #cbd5e1 !important; }

    /* Public feed Shorts shelf (page-scoped; required for the Shorts section) */
    .shorts-shelf-container { margin-bottom: 24px; }
    .shelf-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
    .shelf-title-group { display: flex; align-items: center; gap: 10px; }
    .shelf-icon { font-size: 20px; }
    .shelf-title { font-size: 18px; font-weight: 800; color: #fff; }
    .shorts-grid { display: flex; flex-wrap: wrap; gap: 14px; overflow-x: visible; padding-bottom: 10px; }
    .shorts-grid .iphone-frame {
      position: relative;
      flex: 0 0 auto;
      width: 190px;
      aspect-ratio: 9 / 16;
      border-radius: 24px;
      overflow: hidden;
      background: #000;
      cursor: pointer;
      border: 1px solid var(--border);
      box-shadow: var(--shadow-lg);
    }
    .shorts-grid .iphone-screen { position: absolute; inset: 0; }
    .shorts-grid .iphone-thumb-img { width: 100%; height: 100%; object-fit: cover; }
    .shorts-grid .dynamic-island {
      position: absolute; top: 10px; left: 50%; transform: translateX(-50%);
      width: 68px; height: 18px; background: #000; border-radius: 12px; z-index: 5;
      display: flex; align-items: center; justify-content: center;
    }
    .shorts-grid .dynamic-lens { width: 6px; height: 6px; border-radius: 50%; background: #1e293b; }
    .shorts-grid .iphone-bottom-overlay {
      position: absolute; left: 0; right: 0; bottom: 0; padding: 34px 12px 12px;
      background: linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.35) 55%, transparent 100%);
    }
    .shorts-grid .iphone-creator-tag { display: flex; align-items: center; gap: 6px; }
    .shorts-grid .iphone-creator-name { font-size: 11px; font-weight: 700; color: #fff; }
    .shorts-grid .iphone-short-title {
      font-size: 12px; font-weight: 700; color: #fff; margin-top: 4px;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    /* ===== Messaging: Instagram-style DM (scoped to #modalChatWindow only) ===== */
    #modalChatWindow .ig-dialog { max-width: 900px; width: 100%; height: min(640px, 88vh); display: flex; flex-direction: column; border-radius: 18px; overflow: hidden; padding: 0; }
    #modalChatWindow .ig-modal-bar { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--border); background: var(--bg-sidebar); }
    #modalChatWindow .ig-modal-title { font-size: 15px; font-weight: 800; color: #fff; }
    #modalChatWindow .ig-close-btn { background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer; }
    #modalChatWindow .chat-drawer-container { display: grid; grid-template-columns: 310px minmax(0, 1fr); flex: 1; min-height: 0; border: none; border-radius: 0; }
    #modalChatWindow .chat-contacts-sidebar { display: flex; flex-direction: column; min-height: 0; min-width: 0; border-right: 1px solid var(--border); background: var(--bg-card); }
    #modalChatWindow .chat-active-window { display: flex; flex-direction: column; min-height: 0; min-width: 0; background: var(--bg-main); }
    #modalChatWindow .ig-side-head { padding: 14px 16px 4px; font-size: 17px; font-weight: 800; color: #fff; }
    #modalChatWindow .ig-chat-search { margin: 8px 14px 10px; padding: 9px 14px; border-radius: 10px; border: none; background: rgba(255,255,255,.08); color: #fff; font-size: 13px; outline: none; }
    #modalChatWindow .ig-contact-list { overflow-y: auto; flex: 1; min-height: 0; }
    #modalChatWindow .ig-contact { display: flex; align-items: center; gap: 12px; padding: 9px 16px; cursor: pointer; }
    #modalChatWindow .ig-contact:hover, #modalChatWindow .ig-contact.active { background: rgba(255,255,255,.07); }
    #modalChatWindow .ig-contact-avatar { width: 48px; height: 48px; border-radius: 50%; object-fit: cover; flex-shrink: 0; background: #1e293b; }
    #modalChatWindow .ig-contact-text { flex: 1; min-width: 0; }
    #modalChatWindow .ig-contact-name { font-size: 14px; font-weight: 600; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #modalChatWindow .ig-contact-last { font-size: 12px; color: var(--text-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #modalChatWindow .ig-contact.unread .ig-contact-name, #modalChatWindow .ig-contact.unread .ig-contact-last { font-weight: 800; color: #fff; }
    #modalChatWindow .ig-unread-dot { width: 10px; height: 10px; border-radius: 50%; background: #3b82f6; flex-shrink: 0; }
    #modalChatWindow .ig-conv-head { display: flex; align-items: center; gap: 10px; padding: 10px 16px; border-bottom: 1px solid var(--border); background: var(--bg-sidebar); }
    #modalChatWindow .ig-head-avatar { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; }
    #modalChatWindow #chatActiveMemberName { font-size: 14px; font-weight: 800; color: #fff; line-height: 1.2; }
    #modalChatWindow #chatActiveMemberRole { font-size: 11px; color: var(--text-dim); }
    #modalChatWindow .ig-back-btn { display: none; background: none; border: none; color: #fff; font-size: 28px; cursor: pointer; line-height: 1; padding: 0 6px 0 0; }
    #modalChatWindow .chat-messages-container { display: flex; flex-direction: column; gap: 2px; padding: 16px; overflow-y: auto; flex: 1; min-height: 0; }
    #modalChatWindow .chat-bubble { max-width: 70%; padding: 9px 14px; border-radius: 20px; font-size: 14px; line-height: 1.35; color: #fff; word-wrap: break-word; overflow-wrap: anywhere; }
    #modalChatWindow .chat-bubble.incoming { align-self: flex-start; background: #262a36; }
    #modalChatWindow .chat-bubble.outgoing { align-self: flex-end; background: linear-gradient(135deg, #7c3aed, #db2777); }
    #modalChatWindow .chat-bubble.gap-top { margin-top: 10px; }
    #modalChatWindow .ig-day-divider { align-self: center; font-size: 11px; color: var(--text-dim); margin: 12px 0 6px; }
    #modalChatWindow .ig-msg-time { font-size: 10px; color: rgba(255,255,255,.55); margin-top: 3px; text-align: right; }
    #modalChatWindow .ig-empty { margin: auto; color: var(--text-dim); font-size: 12px; text-align: center; padding: 20px; }
    #modalChatWindow .voice-note-player { display: flex; align-items: center; gap: 10px; min-width: 170px; }
    #modalChatWindow .voice-play-btn { width: 30px; height: 30px; border-radius: 50%; border: none; background: rgba(255,255,255,.22); color: #fff; cursor: pointer; font-size: 12px; flex-shrink: 0; }
    #modalChatWindow .voice-waveform-visual { display: flex; align-items: center; gap: 3px; flex: 1; }
    #modalChatWindow .wave-bar { width: 3px; border-radius: 2px; background: rgba(255,255,255,.75); }
    #modalChatWindow .voice-duration-label { font-size: 11px; color: rgba(255,255,255,.8); }
    #modalChatWindow .chat-input-controls { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-top: 1px solid var(--border); background: var(--bg-sidebar); }
    #modalChatWindow .chat-input-controls .form-input { flex: 1; min-width: 0; }
    #modalChatWindow .mic-record-btn { width: 38px; height: 38px; border-radius: 50%; border: 1px solid var(--border); background: var(--bg-card); color: #fff; cursor: pointer; font-size: 17px; flex-shrink: 0; }
    #modalChatWindow .mic-record-btn.recording { background: #dc2626; border-color: #dc2626; animation: pulseLive 1s infinite; }
    #modalChatWindow .ig-send-btn { background: none; border: none; color: #3b82f6; font-size: 14px; font-weight: 800; cursor: pointer; padding: 8px 6px; }
    #modalChatWindow .ig-send-btn:hover { color: #60a5fa; }
    @media (max-width: 700px) {
      #modalChatWindow .chat-drawer-container { grid-template-columns: 1fr; }
      #modalChatWindow .chat-active-window { display: none; }
      #modalChatWindow #igChatShell.ig-chat-open .chat-active-window { display: flex; }
      #modalChatWindow #igChatShell.ig-chat-open .chat-contacts-sidebar { display: none; }
      #modalChatWindow .ig-back-btn { display: block; }
    }

    /* ===== Photography: small thumbnails, full size opens in the lightbox ===== */
    #mainContentArea .photo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 6px; }
    #mainContentArea .photo-exhibition-card { cursor: pointer; background: none; border: none; box-shadow: none; }
    #mainContentArea .photo-exhibition-card .photo-frame { position: relative; aspect-ratio: 1 / 1; border-radius: 8px; overflow: hidden; background: #0a0c14; }
    #mainContentArea .photo-exhibition-card .photo-img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .2s; }
    #mainContentArea .photo-exhibition-card:hover .photo-img { transform: scale(1.06); }
    #mainContentArea .photo-exhibition-card .photo-details,
    #mainContentArea .photo-exhibition-card .photo-badge { display: none; }
    /* ===== Notification popups ===== */
    #notifToastStack { position: fixed; top: 70px; right: 16px; z-index: 3000; display: flex; flex-direction: column; gap: 10px; width: min(360px, calc(100vw - 32px)); pointer-events: none; }
    .notif-toast { pointer-events: auto; display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px; background: var(--bg-card); border: 1px solid var(--border); border-left: 3px solid var(--ig-pink); border-radius: 14px; box-shadow: var(--shadow-lg); cursor: pointer; animation: notifToastIn .3s ease; }
    .notif-toast.leaving { opacity: 0; transform: translateX(30px); transition: all .25s ease; }
    .notif-toast-icon { font-size: 18px; line-height: 1.2; }
    .notif-toast-body { flex: 1; min-width: 0; }
    .notif-toast-title { font-size: 13px; font-weight: 800; color: #fff; }
    .notif-toast-msg { font-size: 12px; color: var(--text-muted); margin-top: 2px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .notif-toast-close { background: none; border: none; color: var(--text-dim); font-size: 14px; cursor: pointer; }
    @keyframes notifToastIn { from { opacity: 0; transform: translateX(30px); } to { opacity: 1; transform: translateX(0); } }

    /* ===== Live button vibration ===== */
    @keyframes liveVibrate {
      0%, 60%, 100% { transform: translateX(0) rotate(0); }
      5%, 15%, 25%, 35%, 45% { transform: translateX(-3px) rotate(-1.5deg); }
      10%, 20%, 30%, 40%, 50% { transform: translateX(3px) rotate(1.5deg); }
    }
    a.live-vibrate { animation: liveVibrate 1.6s infinite; }

    /* ===== Shorts: YouTube-style round up/down navigation buttons ===== */
    .shorts-nav-arrows {
      position: absolute;
      left: calc(50% + 210px + 20px);
      top: 50%;
      transform: translateY(-50%);
      display: flex;
      flex-direction: column;
      gap: 14px;
      z-index: 20;
    }
    .shorts-nav-btn {
      width: 48px; height: 48px;
      border-radius: 50%;
      border: none;
      background: rgba(255, 255, 255, 0.12);
      color: #fff;
      display: flex; align-items: center; justify-content: center;
      cursor: pointer;
      transition: background 0.15s ease, transform 0.1s ease, opacity 0.15s ease;
    }
    .shorts-nav-btn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.24); }
    .shorts-nav-btn:active:not(:disabled) { transform: scale(0.92); }
    .shorts-nav-btn:disabled { opacity: 0.3; cursor: default; }
    .shorts-nav-btn svg { width: 24px; height: 24px; }
    @media (max-width: 640px) { .shorts-nav-arrows { display: none; } }

    /* ===== Hamburger menu: YouTube-style behaviour ===== */
    #sidebarScrim { display: none; }
    .yt-drawer-head { display: none; }

    /* Desktop: ☰ toggles between full sidebar and the slim icon rail */
    @media (min-width: 901px) {
      .yt-sidebar.collapsed {
        width: 72px !important; min-width: 72px !important; max-width: 72px !important;
        flex: 0 0 72px !important; overflow-x: hidden;
      }
      .yt-layout:has(> .yt-sidebar.collapsed) { grid-template-columns: 72px minmax(0, 1fr) !important; }
      .yt-sidebar.collapsed .sidebar-section-title,
      .yt-sidebar.collapsed .sidebar-divider { display: none !important; }
      .yt-sidebar.collapsed .sidebar-nav-item {
        position: relative; width: 100%;
        flex-direction: column; align-items: center; justify-content: center;
        gap: 4px; padding: 14px 2px 12px; text-align: center;
      }
      .yt-sidebar.collapsed .sidebar-nav-item .nav-icon { margin: 0; font-size: 20px; }
      .yt-sidebar.collapsed .sidebar-nav-item > span:not(.nav-icon):not(.unread-bubble-badge) {
        display: block !important; font-size: 10px; line-height: 1.2;
        max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      .yt-sidebar.collapsed .unread-bubble-badge { position: absolute; top: 6px; right: 12px; margin: 0 !important; }
    }

    /* Tablet / phone: ☰ opens a slide-in drawer over the page with a dark backdrop */
    @media (max-width: 900px) {
      .yt-layout { grid-template-columns: minmax(0, 1fr) !important; }
      .yt-layout > .yt-content-stage { margin-left: 0 !important; min-width: 0; }
      .yt-sidebar, .yt-sidebar.collapsed {
        position: fixed !important; top: 0; left: 0; bottom: 0;
        height: 100% !important;
        width: 240px !important; min-width: 240px !important; max-width: 85vw !important;
        display: flex !important; flex-direction: column;
        overflow-y: auto; overflow-x: hidden;
        margin: 0 !important;
        z-index: 2500 !important;
        background: var(--bg-sidebar, #0f1117);
        transform: translateX(-100%);
        transition: transform 0.25s ease;
      }
      .yt-sidebar.drawer-open { transform: translateX(0); box-shadow: 0 0 40px rgba(0, 0, 0, 0.6); }
      .yt-drawer-head {
        display: flex; align-items: center; gap: 8px;
        height: 56px; padding: 0 12px; flex-shrink: 0;
        position: sticky; top: 0; z-index: 1;
        background: var(--bg-sidebar, #0f1117);
      }
      #sidebarScrim {
        display: block; position: fixed; inset: 0; z-index: 2400;
        background: rgba(0, 0, 0, 0.6);
        opacity: 0; pointer-events: none;
        transition: opacity 0.25s ease;
      }
      #sidebarScrim.show { opacity: 1; pointer-events: auto; }
      body.sidebar-drawer-open { overflow: hidden; }
    }

    /* ===== Thin, transparent blue line scrollbar (page-wide) ===== */
    @supports (-moz-appearance: none) { * { scrollbar-width: thin; scrollbar-color: rgba(56, 189, 248, 0.55) transparent; } }
    *::-webkit-scrollbar { width: 8px; height: 8px; background: transparent; }
    *::-webkit-scrollbar-track { background: transparent; }
    *::-webkit-scrollbar-corner { background: transparent; }
    *::-webkit-scrollbar-thumb {
      background-color: rgba(56, 189, 248, 0.55);
      border: 3px solid transparent;
      background-clip: padding-box;
      border-radius: 999px;
      transition: background-color 0.15s ease;
    }
    *::-webkit-scrollbar-thumb:hover {
      background-color: rgba(56, 189, 248, 0.95);
      border-width: 2px;
    }
    /* keep the Shorts feed scrollbar hidden, like real YouTube */
    .shorts-scroll-container::-webkit-scrollbar { display: none; }

    /* ===== Quality Engine: player controls, honest quality menu, download ===== */
    .asyv-player-toolbar {
      position: absolute;
      right: 12px;
      bottom: 78px;
      display: flex;
      gap: 8px;
      z-index: 6;
    }
    .asyv-tool-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 12px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.28);
      background: rgba(8, 10, 16, 0.72);
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      backdrop-filter: blur(6px);
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .asyv-tool-chip:hover { background: rgba(17, 22, 33, 0.9); border-color: rgba(56, 189, 248, 0.8); }
    .asyv-tool-chip[disabled] { opacity: 0.55; cursor: not-allowed; }
    .asyv-popover {
      position: absolute;
      right: 12px;
      bottom: 116px;
      width: 272px;
      max-height: 60vh;
      overflow-y: auto;
      padding: 10px;
      border-radius: 14px;
      background: rgba(8, 10, 16, 0.96);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 18px 45px rgba(0, 0, 0, 0.55);
      z-index: 8;
      display: none;
    }
    .asyv-popover.show { display: block; }
    .asyv-popover-title {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--text-dim);
      padding: 4px 6px 8px;
    }
    .asyv-quality-opt {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      text-align: left;
      padding: 9px 10px;
      border-radius: 10px;
      border: 1px solid transparent;
      background: transparent;
      color: #e6edf6;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .asyv-quality-opt:hover { background: rgba(255, 255, 255, 0.07); }
    .asyv-quality-opt.active { border-color: #38bdf8; background: rgba(56, 189, 248, 0.12); color: #fff; }
    .asyv-quality-opt .q-meta { font-size: 10px; font-weight: 600; color: var(--text-dim); white-space: nowrap; }
    .asyv-quality-opt.pending { opacity: 0.6; }
    .asyv-note-box {
      margin-top: 8px;
      padding: 9px 10px;
      border-radius: 10px;
      font-size: 11px;
      line-height: 1.45;
      color: #cbd5e1;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.1);
    }
    .asyv-note-box.warn { border-color: rgba(251, 191, 36, 0.45); background: rgba(251, 191, 36, 0.08); }
    .asyv-status-strip {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 11px 14px;
      margin: 14px 0 0;
      border-radius: var(--radius-md);
      border: 1px solid var(--border);
      background: var(--bg-card);
      font-size: 12px;
      color: var(--text-muted);
      flex-wrap: wrap;
    }
    .asyv-status-strip.working { border-color: rgba(56, 189, 248, 0.5); }
    .asyv-status-strip.done { border-color: rgba(34, 197, 94, 0.5); }
    .asyv-status-strip.blocked { border-color: rgba(251, 191, 36, 0.5); }
    .asyv-progress-track {
      flex: 1;
      height: 5px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.12);
      overflow: hidden;
      min-width: 70px;
    }
    .asyv-progress-fill {
      height: 100%;
      width: 0%;
      border-radius: 999px;
      background: linear-gradient(90deg, #38bdf8, #8b5cf6);
      transition: width 0.4s ease;
    }
    .asyv-photo-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
  </style>
</head>
<body>

  <!-- ========================================================
       YOUTUBE-STYLE TOP NAVIGATION HEADER
       ======================================================== -->
  <header class="yt-header">
    <div class="header-left">
      <button class="menu-toggle-btn" onclick="toggleSidebar()" title="Toggle Navigation">☰</button>
      <a href="index.php" class="brand-badge">
        <div class="brand-logo-icon">A</div>
        <div>
          <span class="brand-title">ASYVMEDIA</span>
          <span class="brand-region-tag">STUDIO</span>
        </div>
      </a>
    </div>

    <!-- Centered Search Form -->
    <div class="header-center">
      <form id="globalSearchForm" class="yt-search-form" onsubmit="handleSearch(event)">
        <input type="text" id="globalSearchInput" class="yt-search-input" oninput="handleSearchInput()" placeholder="Search cinema titles, creators, tags (#drone, #street)..." autocomplete="off">
        <button type="submit" class="yt-search-btn" title="Search"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg></button>
      </form>
    </div>

    <!-- Right Controls -->
    <div class="header-right">
  

      <a href="live.php" class="icon-button" style="color: #ef4444; border-color: rgba(239, 68, 68, 0.3);">
        <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M4.93 4.93a10 10 0 0 0 0 14.14"/><path d="M19.07 4.93a10 10 0 0 0 0 14.14"/></svg></span>
        <span>Live</span>
      </a>

      <!-- Direct Member Messaging Button with Dynamic Unread Badge -->
      <?php if ($currentUser && in_array($currentUser['role'], ['member', 'admin'])): ?>
        <button class="icon-button" onclick="openChatModal()" title="Direct Member Messaging" style="position: relative;">
          <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg></span>
          <span class="desktop-only">Chat</span>
          <span class="unread-bubble-badge" id="navChatUnreadBadge" style="<?php echo $unreadMessageCount > 0 ? '' : 'display: none;'; ?>">
            <?php echo $unreadMessageCount; ?>
          </span>
        </button>
      <?php endif; ?>

      <!-- Upload Button (Media Members & Admins only) -->
      <?php if ($currentUser && in_array($currentUser['role'], ['member', 'admin'])): ?>
        <button class="btn-ig-gradient" onclick="openUploadModal()">
          <span>+</span>
          <span class="desktop-only">Create</span>
        </button>
      <?php else: ?>
        <a href="login.php?role=member" class="btn-ig-gradient" style="padding: 7px 14px; font-size: 12px; text-decoration: none;">
          <span>+</span>
          <span class="desktop-only">Create</span>
        </a>
      <?php endif; ?>

      <!-- Real Notifications Bell -->
      <div style="position: relative;">
        <button class="icon-button" id="notifBellButton" onclick="toggleNotificationsDropdown()" title="Notifications">
          <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg></span>
          <span class="notif-count-badge" id="notifCountBadge" style="display: none;">0</span>
        </button>

        <div id="notificationsDropdown" style="display: none; position: absolute; top: 48px; right: 0; width: 360px; max-height: 440px; background: var(--bg-card); border: 1px solid var(--border); border-radius: var(--radius-lg); box-shadow: var(--shadow-lg); z-index: 500; overflow: hidden;">
          <div style="padding: 14px 18px; border-bottom: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; background: var(--bg-sidebar);">
            <span style="font-size: 13px; font-weight: 800; color: white;">Notifications</span>
            <button onclick="markAllNotificationsRead()" style="background: none; border: none; color: var(--ig-pink); font-size: 11px; font-weight: 700; cursor: pointer;">Mark all as read</button>
          </div>
          <div id="notifDropdownList" style="overflow-y: auto; max-height: 380px;">
            <div style="padding: 24px; text-align: center; color: var(--text-dim); font-size: 12px;">Loading notifications...</div>
          </div>
        </div>
      </div>

      <!-- User Authentication Section -->
      <div id="headerUserSection">
        <?php if ($currentUser): ?>
          <div style="display: flex; align-items: center; gap: 8px;">
            <img src="<?php echo htmlspecialchars($currentUser['avatar'] ?? 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200'); ?>" class="story-avatar" style="width: 32px; height: 32px;" alt="Avatar" title="<?php echo htmlspecialchars($currentUser['name']); ?>">
            <button class="icon-button" onclick="handleLogout()" style="padding: 6px 10px; font-size: 11px;">Sign Out</button>
          </div>
        <?php else: ?>
          <button class="icon-button" onclick="openModal('modalPublicLogin')">Sign In</button>
        <?php endif; ?>
      </div>
    </div>
  </header>

  <!-- ========================================================
       YOUTUBE-STYLE APP LAYOUT (SIDEBAR + MAIN CONTENT)
       ======================================================== -->
  <div id="sidebarScrim" onclick="toggleSidebar()"></div>
  <div class="yt-layout">
    <!-- Left Navigation Sidebar -->
    <aside class="yt-sidebar" id="appSidebar">
      <div class="yt-drawer-head">
        <button class="menu-toggle-btn" onclick="toggleSidebar()" title="Close menu">☰</button>
        <a href="index.php" class="brand-badge">
          <div class="brand-logo-icon">A</div>
          <span class="brand-title">ASYVMEDIA</span>
        </a>
      </div>
      <button class="sidebar-nav-item active" data-view="all" onclick="switchView('all')">
        <span class="nav-icon">❖</span>
        <span>Home</span>
      </button>

      <button class="sidebar-nav-item" data-view="short_video" onclick="switchView('short_video')">
        <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg></span>
        <span>Shorts</span>
      </button>

      <button class="sidebar-nav-item" data-view="long_video" onclick="switchView('long_video')">
        <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg></span>
        <span>Long Videos</span>
      </button>

      <button class="sidebar-nav-item" data-view="image" onclick="switchView('image')">
        <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg></span>
        <span>Photography</span>
      </button>

      <a href="live.php" class="sidebar-nav-item" style="color: #f87171; text-decoration: none;">
        <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M4.93 4.93a10 10 0 0 0 0 14.14"/><path d="M19.07 4.93a10 10 0 0 0 0 14.14"/></svg></span>
        <span>Live Streams</span>
      </a>

      <div class="sidebar-divider"></div>

      <div class="sidebar-section-title">Library</div>

      <button class="sidebar-nav-item" data-view="subscriptions" onclick="switchView('subscriptions')">
        <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg></span>
        <span>Subscriptions</span>
      </button>

      <button class="sidebar-nav-item" data-view="history" onclick="switchView('history')">
        <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg></span>
        <span>Watch History</span>
      </button>

      <button class="sidebar-nav-item" data-view="watch_later" onclick="switchView('watch_later')">
        <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg></span>
        <span>Watch Later</span>
      </button>

      <div class="sidebar-divider"></div>

      <div class="sidebar-section-title">Portals & Studio</div>

      <button class="sidebar-nav-item" onclick="openChatModal()">
        <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg></span>
        <span>Member Chat</span>
        <span class="unread-bubble-badge" id="sidebarChatUnreadBadge" style="<?php echo $unreadMessageCount > 0 ? '' : 'display: none;'; ?> margin-left: auto;">
          <?php echo $unreadMessageCount; ?>
        </span>
      </button>

      <button class="sidebar-nav-item" onclick="if (window.AsyvSlideshow) AsyvSlideshow.open()">
        <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/></svg></span>
        <span>Slideshow Studio</span>
      </button>

      <a href="member.php" class="sidebar-nav-item" style="color: #f43f5e; text-decoration: none;">
        <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg></span>
        <span>Creator Studio</span>
      </a>

      <?php if ($currentUser && $currentUser['role'] === 'admin'): ?>
        <a href="admin.php" class="sidebar-nav-item" style="color: #fda4af; text-decoration: none;">
          <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg></span>
          <span>Admin Center</span>
        </a>
      <?php else: ?>
        <a href="login.php" class="sidebar-nav-item" style="text-decoration: none;">
          <span class="nav-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></span>
          <span>Role Sign-In</span>
        </a>
      <?php endif; ?>
    </aside>

    <!-- Main Content Stage -->
    <main class="yt-content-stage">
      <!-- Category Chips Filter -->
      <div class="category-chips-bar" id="categoryChipsBar">
        <button class="cat-chip active" onclick="filterCategory('All', this)">All</button>
        <button class="cat-chip" onclick="filterCategory('Live Streams', this)" style="color: #ef4444; font-weight: 800;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M4.93 4.93a10 10 0 0 0 0 14.14"/><path d="M19.07 4.93a10 10 0 0 0 0 14.14"/></svg> Live Now</button>
        <button class="cat-chip" onclick="filterCategory('Landscape', this)">Landscape</button>
        <button class="cat-chip" onclick="filterCategory('Street', this)">Street Cinema</button>
        <button class="cat-chip" onclick="filterCategory('Nature', this)">Nature & Wildlife</button>
        <button class="cat-chip" onclick="filterCategory('Architectural', this)">Architectural</button>
        <button class="cat-chip" onclick="filterCategory('Cinematic Reel', this)">Cinematic Reel</button>
        <button class="cat-chip" onclick="filterCategory('Commercial', this)">Commercial</button>
      </div>

      <div id="mainContentArea">
        <div style="padding: 40px; text-align: center; color: var(--text-dim);">Loading ASYVMEDIA production feed...</div>
      </div>
    </main>
  </div>

  <!-- Video Theater Modal (For Genuine Videos) -->
  <div class="theater-modal-wrapper" id="videoTheaterModal" style="display: none;">
    <div class="theater-main-stage">
      <div class="theater-video-column">
        <div class="theater-player-frame">
          <video id="theaterPlayerVideo" controls autoplay playsinline style="width: 100%; height: 100%; object-fit: contain;"></video>

          <!-- Quality Engine controls (only what the server actually generated is listed) -->
          <div class="asyv-player-toolbar">
            <button type="button" class="asyv-tool-chip" id="theaterQualityChip" onclick="toggleQualityPopover('theater')" title="Video quality">
              <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.64l-.15.08a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.64v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>
              <span id="theaterQualityLabel">Original</span>
            </button>
            <button type="button" class="asyv-tool-chip" id="theaterDownloadChip" onclick="theaterDownloadClick()" title="Download this production">
              <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>
              <span>Download</span>
            </button>
          </div>
          <div class="asyv-popover" id="theaterQualityPopover"></div>
        </div>

        <div class="theater-info-pane">
          <h1 style="font-size: 20px; font-weight: 800; color: white; margin-bottom: 8px;" id="theaterVideoTitle">Title</h1>
          
          <div style="display: flex; align-items: center; justify-content: space-between; padding-bottom: 14px; border-bottom: 1px solid var(--border); flex-wrap: wrap; gap: 14px;">
            <div style="display: flex; align-items: center; gap: 12px;">
              <img id="theaterCreatorAvatar" src="" class="story-avatar" style="width: 44px; height: 44px;" alt="Avatar">
              <div>
                <div style="font-size: 14px; font-weight: 800; color: white;" id="theaterCreatorName">Creator Name</div>
                <div style="font-size: 11px; color: var(--text-dim);" id="theaterCreatorSubs">0 subscribers</div>
                <div style="font-size: 11px; color: var(--text-dim);" id="theaterCreatorFollowers">0 followers</div>
              </div>
              <div style="display: flex; flex-direction: column; gap: 6px; margin-left: 10px;">
                <button id="theaterSubscribeBtn" class="btn-ig-gradient" onclick="toggleSubscribeActive()" style="padding: 6px 16px; font-size: 12px;">Subscribe</button>
                <button id="theaterFollowBtn" class="icon-button" onclick="toggleFollowActiveTheater()" style="padding: 5px 16px; font-size: 12px;">Follow</button>
              </div>
            </div>

            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <button class="icon-button" id="theaterLikeBtn" onclick="toggleLikeActive()"><span id="theaterLikeIcon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></span> <span id="theaterLikeCount">0</span></button>
              <button class="icon-button" id="theaterFlowersBtn" onclick="openFlowersModal('theater')" style="color: #f472b6;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="6.5" r="3"/><circle cx="12" cy="17.5" r="3"/><circle cx="6.5" cy="12" r="3"/><circle cx="17.5" cy="12" r="3"/></svg> <span id="theaterFlowersCount">0</span></button>
              <button class="icon-button" id="theaterWatchLaterBtn" onclick="toggleWatchLaterActive()"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg> Watch Later</button>
              <button class="icon-button" onclick="openSuperThanksModal()" style="color: #fbbf24;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg> Super Thanks</button>
              <button class="icon-button" onclick="shareActivePost()"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/></svg> Share</button>
              <button class="icon-button" onclick="closeVideoTheaterModal()" style="background: #ef4444; color: white; border: none;">✕ Close</button>
            </div>
          </div>

          <div style="background: var(--bg-card); border-radius: var(--radius-md); padding: 16px; margin: 16px 0; border: 1px solid var(--border);">
            <div style="font-size: 12px; font-weight: 700; color: white; margin-bottom: 6px;" id="theaterVideoViews">0 views</div>
            <p style="font-size: 13px; color: var(--text-muted); line-height: 1.5;" id="theaterVideoDesc">Description</p>
          </div>

          <!-- Real transcoding status (never claims a quality that was not produced) -->
          <div id="theaterTranscodeStrip"></div>

          <!-- Comments Section -->
          <div style="margin-top: 24px;">
            <h3 style="font-size: 16px; font-weight: 800; color: white; margin-bottom: 16px;" id="theaterCommentsCount">0 Comments</h3>
            <div style="display: flex; gap: 12px; margin-bottom: 24px;">
              <input type="text" id="theaterCommentInput" class="form-input" placeholder="Add a public comment..." style="border-radius: var(--radius-full);" onkeydown="if(event.key==='Enter') submitTheaterComment()">
              <button class="btn-ig-gradient" onclick="submitTheaterComment()">Comment</button>
            </div>
            <div id="theaterCommentsList"></div>
          </div>
        </div>
      </div>

      <!-- Related Sidebar -->
      <div class="theater-sidebar-column">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
          <h3 style="font-size: 15px; font-weight: 800; color: white;">Related Productions</h3>
          <label style="font-size: 11px; color: var(--text-muted); cursor: pointer;"><input type="checkbox" id="theaterAutoplayToggle" checked> Autoplay next</label>
        </div>
        <div id="theaterRelatedSidebar" style="display: flex; flex-direction: column; gap: 14px;"></div>
      </div>
    </div>
  </div>

  <!-- Shorts Modal (Real Vertical Video Playback - YouTube-Shorts-style scrollable feed) -->
  <div class="theater-modal-wrapper" id="shortsTheaterModal" style="display: none;">
    <div style="display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; position: relative;">
      <button onclick="closeShortsTheaterModal()" style="position: absolute; top: 20px; right: 20px; background: rgba(0,0,0,0.6); color: white; border: none; width: 44px; height: 44px; border-radius: 50%; font-size: 20px; cursor: pointer; z-index: 100;">✕</button>

      <div id="shortsScrollContainer" class="shorts-scroll-container"></div>

      <!-- YouTube-style previous / next Short buttons -->
      <div class="shorts-nav-arrows">
        <button class="shorts-nav-btn" id="shortsNavUp" onclick="shortsNavigate(-1)" aria-label="Previous Short" title="Previous Short">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>
        </button>
        <button class="shorts-nav-btn" id="shortsNavDown" onclick="shortsNavigate(1)" aria-label="Next Short" title="Next Short">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </button>
      </div>

      <!-- Shorts Comments Bottom Sheet -->
      <div id="shortsCommentPanel" class="shorts-comment-panel">
        <div style="padding: 12px 16px; border-bottom: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; background: var(--bg-sidebar); border-top-left-radius: 18px; border-top-right-radius: 18px;">
          <span style="font-size: 13px; font-weight: 800; color: white;" id="shortsCommentTitle">Comments</span>
          <button onclick="closeShortsComments()" style="background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer;">✕</button>
        </div>
        <div id="shortsCommentList" style="flex: 1; overflow-y: auto; padding: 14px;"></div>
        <div style="padding: 10px 12px; border-top: 1px solid var(--border); display: flex; gap: 8px; background: var(--bg-card);">
          <input type="text" id="shortsCommentInput" class="form-input" placeholder="Add a comment..." style="border-radius: var(--radius-full);" onkeydown="if(event.key==='Enter') shortsSendComment()">
          <button class="btn-ig-gradient" style="padding: 8px 16px;" onclick="shortsSendComment()">Post</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Photography Exhibition Lightbox (Only For Still Images) -->
  <div class="modal-backdrop" id="photoLightboxModal" style="display: none;">
    <div class="modal-dialog" style="max-width: 900px; max-height: 90vh; display: flex; flex-direction: column;">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: #38bdf8;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg> Photography Exhibition Viewer</span>
        <button onclick="closePhotoLightbox()" style="background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer;">✕</button>
      </div>
      <div style="flex: 1; background: #000; display: flex; align-items: center; justify-content: center; overflow: hidden; padding: 10px;">
        <img id="lightboxPhotoImg" src="" alt="Exhibition" style="max-width: 100%; max-height: 52vh; object-fit: contain; border-radius: 8px;">
      </div>
      <div style="padding: 16px 20px; background: var(--bg-card); border-top: 1px solid var(--border); overflow-y: auto;">
        <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex-wrap: wrap;">
          <div style="min-width: 0; flex: 1;">
            <h3 style="font-size: 15px; font-weight: 800; color: white;" id="lightboxTitle">Photo Title</h3>
            <p style="font-size: 12px; color: var(--text-muted); margin-top: 4px;" id="lightboxDesc">Description</p>
            <div style="font-size: 11px; color: var(--text-dim); margin-top: 6px;" id="lightboxCreatorLine"></div>
          </div>
          <div class="asyv-photo-actions">
            <button type="button" class="icon-button" id="lightboxLikeBtn" onclick="lightboxToggleLike()"><span id="lightboxLikeIcon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></span> <span id="lightboxLikeCount">0</span></button>
            <button type="button" class="icon-button" id="lightboxDislikeBtn" onclick="lightboxToggleDislike()"><span id="lightboxDislikeIcon" style="display: inline-flex; transform: rotate(180deg);"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></span> <span id="lightboxDislikeCount">0</span></button>
            <button type="button" class="icon-button" onclick="document.getElementById('lightboxCommentInput').focus()"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg> <span id="lightboxCommentCount">0</span></button>
            <button type="button" class="icon-button" onclick="downloadFromLightbox(this)"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg> Download</button>
            <button type="button" class="icon-button" onclick="openLightboxFlowers()" title="Send flowers" style="color: #f472b6;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="6.5" r="3"/><circle cx="12" cy="17.5" r="3"/><circle cx="6.5" cy="12" r="3"/><circle cx="17.5" cy="12" r="3"/></svg> <span id="lightboxFlowersCount">0</span></button>
          </div>
        </div>

        <div style="margin-top: 18px; border-top: 1px solid var(--border); padding-top: 14px;">
          <h4 style="font-size: 13px; font-weight: 800; color: white; margin-bottom: 10px;" id="lightboxCommentsHeading">Comments</h4>
          <div style="display: flex; gap: 10px; margin-bottom: 14px;">
            <input type="text" id="lightboxCommentInput" class="form-input" placeholder="Add a comment..." style="border-radius: var(--radius-full);" onkeydown="if(event.key==='Enter') lightboxSendComment()">
            <button class="btn-ig-gradient" onclick="lightboxSendComment()">Comment</button>
          </div>
          <div id="lightboxCommentsList"></div>
        </div>
      </div>
    </div>
  </div>

  <!-- Download Access: subscribe to the admin account, admin approves, then downloads open -->
  <div class="modal-backdrop" id="modalDownloadAccess" style="display: none; z-index: 1300;">
    <div class="modal-dialog">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: #38bdf8;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg> Download Access</span>
        <button onclick="closeModal('modalDownloadAccess')" style="background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer;">&#10005;</button>
      </div>
      <div style="padding: 22px 24px;">
        <p style="font-size: 12px; color: var(--text-muted); line-height: 1.6; margin-bottom: 14px;" id="dlAccessExplain">
          Downloads are opened only for viewers who subscribed to the admin account and were approved by an administrator.
          Give your name and email so the admin can read your request and answer you.
        </p>
        <div id="dlAccessStatus"></div>
        <form id="dlAccessForm" onsubmit="submitDownloadAccessRequest(event)">
          <div class="form-group">
            <label class="form-label">Your full name</label>
            <input type="text" id="dlAccessName" class="form-input" maxlength="100" required value="<?= htmlspecialchars($currentUser['name'] ?? '') ?>">
          </div>
          <div class="form-group">
            <label class="form-label">Email the admin will answer to</label>
            <input type="email" id="dlAccessEmail" class="form-input" maxlength="160" required value="<?= htmlspecialchars($currentUser['email'] ?? '') ?>">
          </div>
          <button type="submit" class="btn-ig-gradient" id="dlAccessSubmit" style="width: 100%; justify-content: center; margin-top: 8px;">Send Request to Admin</button>
        </form>
        <div id="dlAccessSignIn" style="display: none; margin-top: 10px; text-align: center;">
          <a href="login.php" class="btn-ig-gradient" style="display: inline-flex; padding: 8px 20px; font-size: 12px; text-decoration: none;">Sign In to continue</a>
        </div>
      </div>
    </div>
  </div>

  <!-- ========================================================
       SLIDESHOW STUDIO
       Local photos from this device, five transitions, adjustable
       interval, background music and full-screen playback.
       Behaviour lives in asyv_slideshow.js. Nothing here uploads
       or reads anything from the server.
       ======================================================== -->
  <div class="modal-backdrop" id="asyvsslModal" style="display: none; z-index: 1250;" role="dialog" aria-modal="true" aria-label="Photo slideshow studio">
    <div class="modal-dialog asyvssl-dialog">
      <div class="modal-header-bar">
        <span class="asyvssl-title"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/></svg> Slideshow Studio</span>
        <button type="button" class="asyvssl-close" onclick="AsyvSlideshow.close()" title="Close the studio (Esc)">&#10005;</button>
      </div>

      <div class="asyvssl-body">
        <!-- The stage: two stacked photo layers, the transition runs between them -->
        <div class="asyvssl-stage-col">
          <div class="asyvssl-stage" id="asyvsslStage">
            <div class="asyvssl-layer" id="asyvsslLayerA" style="z-index: 2;"><img alt=""></div>
            <div class="asyvssl-layer" id="asyvsslLayerB" style="z-index: 1;"><img alt=""></div>

            <div class="asyvssl-empty" id="asyvsslEmpty">
              <svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
              <div style="font-weight: 800; color: var(--text-muted);">No photos yet</div>
              <div style="max-width: 340px;">Use <strong>Select Photos</strong> to pick pictures from this device, or drop them straight onto this frame. They stay on your computer.</div>
            </div>

            <div class="asyvssl-badge" id="asyvsslCounter">No photos yet</div>
            <div class="asyvssl-hint" id="asyvsslHint"></div>

            <div class="asyvssl-overlay" id="asyvsslOverlay">
              <button type="button" class="asyvssl-ctrl" id="asyvsslPrevBtn" title="Previous photo (Left arrow)" disabled>
                <svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
              </button>
              <button type="button" class="asyvssl-ctrl is-main" id="asyvsslPlayBtn" title="Play the slideshow (Space)" disabled>
                <svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg><span>Play</span>
              </button>
              <button type="button" class="asyvssl-ctrl" id="asyvsslNextBtn" title="Next photo (Right arrow)" disabled>
                <svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
              </button>
              <button type="button" class="asyvssl-ctrl" id="asyvsslFsBtn" title="Play in full screen (F)" disabled>
                <svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg><span>Fullscreen</span>
              </button>
            </div>
          </div>

          <div class="asyvssl-track"><div class="asyvssl-fill" id="asyvsslFill"></div></div>
          <div class="asyvssl-filename" id="asyvsslFileName">No photo selected</div>
        </div>

        <!-- Control panel -->
        <div class="asyvssl-panel">
          <div class="asyvssl-group">
            <h4><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg> Photos</h4>
            <div class="asyvssl-row">
              <button type="button" class="asyvssl-btn primary" id="asyvsslSelectBtn"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg> Select Photos</button>
              <button type="button" class="asyvssl-btn" id="asyvsslAddBtn"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg> Add Photos</button>
              <button type="button" class="asyvssl-btn danger" id="asyvsslClearBtn" disabled><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Clear</button>
              <span class="asyvssl-label" id="asyvsslCount">0 photos</span>
            </div>
            <div class="asyvssl-thumbs" id="asyvsslThumbs"></div>
            <div class="asyvssl-note">Drag a thumbnail to reorder, or use its small arrows. Click one to jump to it. The order here is the order shown.</div>
          </div>

          <div class="asyvssl-group">
            <h4><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg> Playback</h4>
            <div class="asyvssl-row">
              <label class="asyvssl-label" for="asyvsslInterval">Each photo shows for</label>
              <select id="asyvsslInterval" class="asyvssl-select">
                <option value="2">2 seconds</option>
                <option value="3">3 seconds</option>
                <option value="5" selected>5 seconds</option>
                <option value="10">10 seconds</option>
                <option value="15">15 seconds</option>
                <option value="30">30 seconds</option>
                <option value="custom">Custom&hellip;</option>
              </select>
              <input type="number" id="asyvsslCustomSec" class="asyvssl-num" min="1" max="600" step="1" value="8" title="Custom interval in seconds">
              <span class="asyvssl-label" id="asyvsslIntervalEcho" title="Time each photo is on screen">5s</span>
            </div>
            <div class="asyvssl-row" style="margin-top: 10px;">
              <label class="asyvssl-label" for="asyvsslFinishMode">On finish</label>
              <select id="asyvsslFinishMode" class="asyvssl-select">
                <option value="loop" selected>Loop back to the first photo</option>
                <option value="stop">Stop on the last photo</option>
              </select>
            </div>
          </div>

          <div class="asyvssl-group">
            <h4><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v4"/><path d="M12 18v4"/><path d="m4.9 4.9 2.8 2.8"/><path d="m16.3 16.3 2.8 2.8"/><path d="M2 12h4"/><path d="M18 12h4"/></svg> Transition</h4>
            <div class="asyvssl-anims">
              <button type="button" class="asyvssl-btn asyvssl-anim active" data-anim="fade" aria-pressed="true"><svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity=".35"/><circle cx="12" cy="12" r="4"/></svg> Fade</button>
              <button type="button" class="asyvssl-btn asyvssl-anim" data-anim="wave" aria-pressed="false"><svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/></svg> Wave</button>
              <button type="button" class="asyvssl-btn asyvssl-anim" data-anim="up" aria-pressed="false"><svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg> Slide Up</button>
              <button type="button" class="asyvssl-btn asyvssl-anim" data-anim="left" aria-pressed="false"><svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg> Slide Left</button>
              <button type="button" class="asyvssl-btn asyvssl-anim" data-anim="zoom" aria-pressed="false"><svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6"/><path d="M8 11h6"/></svg> Zoom</button>
            </div>
          </div>

          <div class="asyvssl-group">
            <h4><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> Background Music</h4>
            <div class="asyvssl-row">
              <button type="button" class="asyvssl-btn" id="asyvsslMusicBtn"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg> Choose Track</button>
              <button type="button" class="asyvssl-btn" id="asyvsslStopMusicBtn" title="Stop the music"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg> Stop</button>
            </div>
            <div class="asyvssl-audio-name" id="asyvsslAudioName" style="margin-top: 8px;">No music selected</div>
            <div class="asyvssl-row" style="margin-top: 10px;">
              <label class="asyvssl-label" for="asyvsslVolume">Volume</label>
              <input type="range" id="asyvsslVolume" class="asyvssl-vol" min="0" max="100" value="80">
              <span class="asyvssl-label" id="asyvsslVolEcho">80%</span>
            </div>
            <div class="asyvssl-row" style="margin-top: 8px;">
              <label class="asyvssl-check"><input type="checkbox" id="asyvsslLoopMusic" checked> Loop the track</label>
            </div>
            <div class="asyvssl-note">The music follows the slideshow: Pause stops it where it is, Play picks it up again. It never restarts on a photo change.</div>
          </div>
        </div>
      </div>

      <div class="asyvssl-status" id="asyvsslStatus"><span class="dot"></span><span>Select photos from your device to build the sequence.</span></div>

      <input type="file" class="asyvssl-file" id="asyvsslPickPrimary" multiple accept="image/*">
      <input type="file" class="asyvssl-file" id="asyvsslPickAppend" multiple accept="image/*">
      <input type="file" class="asyvssl-file" id="asyvsslPickAudio" accept="audio/*,video/mp4,audio/mpeg,audio/wav,audio/ogg">
      <audio id="asyvsslAudio" preload="metadata" loop></audio>
    </div>
  </div>

  <!-- Super Thanks Modal -->
  <div class="modal-backdrop" id="modalSuperThanks" style="display: none;">
    <div class="modal-dialog">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: #fbbf24;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg> Send Super Thanks Support</span>
        <button onclick="closeSuperThanksModal()" style="background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer;">✕</button>
      </div>
      <form onsubmit="handleSendSuperThanks(event)" style="padding: 24px;">
        <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 14px;">
          Send direct monetary fan support to this creator. 70% goes to the creator's confirmed earnings balance.
        </p>
        <div class="form-group">
          <label class="form-label">Support Contribution (USD)</label>
          <select id="stAmountSelect" class="form-select">
            <option value="2.00">$2.00 USD — Coffee Supporter</option>
            <option value="5.00" selected>$5.00 USD — Cinephile Supporter</option>
            <option value="10.00">$10.00 USD — Producer Supporter</option>
            <option value="25.00">$25.00 USD — Executive Gold Supporter</option>
            <option value="50.00">$50.00 USD — Patron of Village Cinema</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Support Message</label>
          <input type="text" id="stMessageInput" class="form-input" value="Super Thanks for creating this inspiring production!" required>
        </div>
        <button type="submit" class="btn-ig-gradient" style="width: 100%; justify-content: center; margin-top: 10px;">
          Confirm & Send Super Thanks
        </button>
      </form>
    </div>
  </div>

  <!-- Flowers Gift Modal (free appreciation gift — no money involved) -->
  <div class="modal-backdrop" id="modalFlowers" style="display: none; z-index: 1200;">
    <div class="modal-dialog">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: #f472b6;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="6.5" r="3"/><circle cx="12" cy="17.5" r="3"/><circle cx="6.5" cy="12" r="3"/><circle cx="17.5" cy="12" r="3"/></svg> Send Flowers to the Creator</span>
        <button onclick="closeFlowersModal()" style="background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer;">✕</button>
      </div>
      <form onsubmit="submitFlowers(event)" style="padding: 24px;">
        <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 14px;">
          Flowers are a free appreciation gift to encourage the creator. No payment is involved.
        </p>
        <div class="form-group">
          <label class="form-label">How many flowers?</label>
          <select id="flowerQtySelect" class="form-select">
            <option value="1" selected>1 Flower</option>
            <option value="3">3 Flowers</option>
            <option value="5">5 Flowers</option>
            <option value="10">10 Flowers</option>
            <option value="25">25 Flowers</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Encouragement Message (optional)</label>
          <input type="text" id="flowerMsgInput" class="form-input" maxlength="255" placeholder="Beautiful work — keep it coming!">
        </div>
        <button type="submit" class="btn-ig-gradient" style="width: 100%; justify-content: center; margin-top: 10px;">
          Send Flowers
        </button>
      </form>
    </div>
  </div>

  <!-- Upload Modal -->
  <div class="modal-backdrop" id="modalUpload" style="display: none;">
    <div class="modal-dialog">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: white;">Upload & Publish Media</span>
        <button onclick="closeModal('modalUpload')" style="background:none; border:none; color:var(--text-muted); font-size:18px; cursor:pointer;">✕</button>
      </div>
      <form id="uploadPostForm" onsubmit="handlePostUploadSubmit(event)" style="padding: 20px;">
        <div class="form-group">
          <label class="form-label">Select Media File from Device (Phone / Tablet / PC)</label>
          <div class="dropzone-box" onclick="document.getElementById('realFileInput').click()">
            <input type="file" id="realFileInput" name="media_file" accept="image/*,video/*" style="display: none;" onchange="handleFileSelected(this)">
            <div style="margin-bottom: 8px; color: #ffffff; display: flex; justify-content: center;">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Select media file"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><path d="M12 18v-6"/><path d="M9 15l3-3 3 3"/></svg>
            </div>
            <div style="font-size: 13px; font-weight: 700; color: white;" id="uploadDropzoneTitle">Tap or Click to Select Media</div>
            <div style="font-size: 11px; color: var(--text-dim);" id="uploadDropzoneSub">Auto-detects format (Shorts &le; 60s, Long Cinema &gt; 60s, Photos)</div>
          </div>
        </div>

        <div id="uploadPreviewArea" style="display: none; margin-bottom: 14px; padding: 12px; background: var(--bg-subtle); border-radius: var(--radius-sm); border: 1px solid var(--border);">
          <div style="font-size: 11px; font-weight: 800; margin-bottom: 6px;" id="uploadDetectedBadge">Detected: Format</div>
          <div id="uploadPreviewContent" style="display: flex; justify-content: center; background: #000; border-radius: 6px; overflow: hidden;"></div>
        </div>

        <div class="form-group">
          <label class="form-label">Media Title</label>
          <input type="text" name="title" id="uploadTitleInput" class="form-input" placeholder="e.g. Neon Tokyo Midnight Reel" required>
        </div>

        <div class="form-group">
          <label class="form-label">Category</label>
          <select name="category" id="uploadCategorySelect" class="form-select">
            <option value="Landscape">Landscape</option>
            <option value="Street">Street Cinema</option>
            <option value="Nature">Nature & Wildlife</option>
            <option value="Architectural">Architectural</option>
            <option value="Cinematic Reel">Cinematic Reel</option>
            <option value="Commercial">Commercial</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">Description / Equipment Details</label>
          <textarea name="description" id="uploadDescTextarea" class="form-textarea" rows="3" placeholder="Lenses used, location notes..."></textarea>
        </div>

        <input type="hidden" name="duration_seconds" id="uploadDurationInput" value="0">
        <input type="hidden" name="media_type" id="uploadMediaTypeInput" value="image">

        <div style="display: flex; gap: 10px; margin-top: 18px;">
          <button type="button" class="icon-button" onclick="closeModal('modalUpload')" style="flex: 1; justify-content: center;">Cancel</button>
          <button type="submit" class="btn-ig-gradient" id="submitUploadBtn" style="flex: 2; justify-content: center;">Publish Media</button>
        </div>
      </form>
    </div>
  </div>

  <!-- Real Member Messaging & Real Voice Notes Modal -->
  <div class="modal-backdrop" id="modalChatWindow" style="display: none;">
    <div class="modal-dialog ig-dialog">
      <div class="ig-modal-bar">
        <span class="ig-modal-title"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg> Messages</span>
        <button class="ig-close-btn" onclick="closeChatModal()">✕</button>
      </div>

      <div class="chat-drawer-container" id="igChatShell">
        <div class="chat-contacts-sidebar">
          <div class="ig-side-head">Messages</div>
          <input type="text" id="chatSearchInput" class="ig-chat-search" placeholder="Search" autocomplete="off" oninput="renderChatContacts()">
          <div id="chatContactsList" class="ig-contact-list"></div>
        </div>

        <div class="chat-active-window">
          <div id="chatActiveHeader" class="ig-conv-head">
            <button class="ig-back-btn" onclick="chatBackToList()" title="Back">‹</button>
            <img id="chatActiveAvatar" class="ig-head-avatar" src="" alt="" style="display: none;">
            <div>
              <div id="chatActiveMemberName">Select a contact</div>
              <div id="chatActiveMemberRole"></div>
            </div>
          </div>
          <div id="chatMessagesContainer" class="chat-messages-container"></div>

          <!-- Chat Input Controls with Real Audio Recording -->
          <div class="chat-input-controls">
            <button class="mic-record-btn" id="voiceRecordBtn" onclick="toggleVoiceRecording()" title="Tap to record a voice note"><svg class="asyv-i" width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/></svg></button>
            <div id="recordingTimerBadge" style="display: none; font-size: 11px; font-weight: 800; color: #ef4444;">● 0:00</div>
            <input type="text" id="chatTextInput" class="form-input" placeholder="Message..." style="border-radius: var(--radius-full);" onkeydown="if(event.key==='Enter') sendTextMessage()">
            <button class="ig-send-btn" onclick="sendTextMessage()">Send</button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Public Sign-in Modal -->
  <div class="modal-backdrop" id="modalPublicLogin" style="display: none;">
    <div class="modal-dialog">
      <div class="modal-header-bar">
        <span style="font-size: 14px; font-weight: 800; color: white;">Viewer Fast Sign-in</span>
        <button onclick="closeModal('modalPublicLogin')" style="background: none; border: none; color: var(--text-muted); font-size: 18px; cursor: pointer;">✕</button>
      </div>
      <form onsubmit="handlePublicLogin(event)" style="padding: 20px;">
        <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 14px;">
          Public viewers only need their name to like, comment, and save productions. No password required!
        </p>
        <div class="form-group">
          <label class="form-label">Your Name</label>
          <input type="text" id="publicLoginName" class="form-input" placeholder="e.g. Alex Rivera" required>
        </div>
        <button type="submit" class="btn-ig-gradient" style="width: 100%; justify-content: center; margin-top: 10px;">
          Start Exploring
        </button>
      </form>
    </div>
  </div>

  <script>
    let activeFeedView = 'all';
    let activeCategory = 'All';
    let activeTheaterPost = null;
    let activeChatOtherUser = null;
    let isRecordingVoice = false;
    let mediaRecorder = null;
    let recordedAudioChunks = [];
    let recordStartTime = 0;
    let recordTimerInterval = null;
    let currentlyPlayingAudio = null;

    // Shorts scrollable feed state
    let shortsFeedCache = [];
    let shortsIntersectionObserver = null;
    let shortsRecordedViewIds = new Set();
    const SHORTS_AUTOPLAY_PREVIEW_RATE = 2.0; // Sped up ONLY during feed preview autoplay

    // ---- Feed preview control: pause previews while a video is being watched ----
    let overlayOpen = false, feedPreviewObserver = null, theaterRelatedItems = [], relatedPreviewObserver = null;

    function pauseFeedPreviews() {
      document.querySelectorAll('.shorts-preview-video, .yt-preview-video').forEach(v => v.pause());
    }
    function initFeedPreviews() {
      if (feedPreviewObserver) feedPreviewObserver.disconnect();
      feedPreviewObserver = new IntersectionObserver(entries => {
        entries.forEach(e => {
          const v = e.target;
          if (e.isIntersecting && !overlayOpen) {
            v.playbackRate = v.classList.contains('shorts-preview-video') ? SHORTS_AUTOPLAY_PREVIEW_RATE : 1.0;
            v.play().catch(() => {});
          } else {
            v.pause();
          }
        });
      }, { threshold: 0.5 });
      document.querySelectorAll('.shorts-preview-video, .yt-preview-video').forEach(v => feedPreviewObserver.observe(v));
    }
    function setOverlayOpen(open) {
      overlayOpen = open;
      if (open) pauseFeedPreviews(); else initFeedPreviews();
    }

    // ☰ behaves like YouTube: slim icon rail on desktop, slide-in drawer + backdrop on small screens
    function isSidebarDrawerMode() { return window.matchMedia('(max-width: 900px)').matches; }
    function closeSidebarDrawer() {
      const sb = document.getElementById('appSidebar');
      const scrim = document.getElementById('sidebarScrim');
      if (sb) sb.classList.remove('drawer-open');
      if (scrim) scrim.classList.remove('show');
      document.body.classList.remove('sidebar-drawer-open');
    }
    function toggleSidebar() {
      const sb = document.getElementById('appSidebar');
      if (!sb) return;
      if (isSidebarDrawerMode()) {
        const open = !sb.classList.contains('drawer-open');
        sb.classList.remove('collapsed');
        sb.classList.toggle('drawer-open', open);
        const scrim = document.getElementById('sidebarScrim');
        if (scrim) scrim.classList.toggle('show', open);
        document.body.classList.toggle('sidebar-drawer-open', open);
      } else {
        sb.classList.toggle('collapsed');
      }
    }
    (function initSidebarBehaviour() {
      const sb = document.getElementById('appSidebar');
      if (!sb) return;
      // Picking an item in the drawer closes it (like YouTube)
      sb.addEventListener('click', e => {
        if (isSidebarDrawerMode() && e.target.closest('.sidebar-nav-item')) closeSidebarDrawer();
      });
      document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSidebarDrawer(); });
      window.addEventListener('resize', () => {
        if (isSidebarDrawerMode()) sb.classList.remove('collapsed');
        else closeSidebarDrawer();
      });
    })();

    function openModal(id) {
      const el = document.getElementById(id);
      if (el) el.style.display = 'flex';
    }

    function closeModal(id) {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    }

    function switchView(view) {
      activeFeedView = view;
      document.querySelectorAll('.sidebar-nav-item').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-view') === view);
      });
      loadFeed();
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

    function handleSearch(e) {
      e.preventDefault();
      loadFeed();
    }

    let feedRequestId = 0, searchDebounceTimer = null;

    // Live search: results update after every letter typed, without blanking the page
    function handleSearchInput() {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => loadFeed(true), 250);
    }

    async function loadFeed(silent) {
      const reqId = ++feedRequestId;
      const search = document.getElementById('globalSearchInput').value.trim();
      const mainArea = document.getElementById('mainContentArea');
      if (silent !== true) {
        mainArea.innerHTML = `<div style="padding: 40px; text-align: center; color: var(--text-dim);">Loading ASYVMEDIA production feed...</div>`;
      }

      let url = `api.php?action=get_posts&feed=${activeFeedView}`;
      if (activeCategory !== 'All' && activeCategory !== 'Live Streams') url += `&category=${encodeURIComponent(activeCategory)}`;
      if (['short_video', 'long_video', 'image'].includes(activeFeedView)) url += `&type=${activeFeedView}`;
      if (search) url += `&search=${encodeURIComponent(search)}`;

      try {
        const res = await fetch(url);
        const data = await res.json();
        if (reqId !== feedRequestId) return; // a newer search is already running
        const posts = data.posts || [];
        const activeLive = search ? null : (data.active_live_stream || null);

        if (posts.length === 0 && !activeLive) {
          mainArea.innerHTML = `<div style="padding: 60px; text-align: center; color: var(--text-dim);">No productions found.</div>`;
          return;
        }

        let html = '';

        // Live stream banner (shown when live stream is active)
        if (activeLive && (activeFeedView === 'all' || activeCategory === 'Live Streams')) {
          html += `
            <div>
              <div style="display: flex; align-items: center; gap: 14px;">
               
              </div>
              
            </div>
          `;
        }

        const shorts = posts.filter(p => p.media_type === 'short_video');
        const longVideos = posts.filter(p => p.media_type === 'long_video' || p.media_type === 'live_replay');
        const photos = posts.filter(p => p.media_type === 'image');

        shortsFeedCache = shorts;

        // Home & Long Videos show long videos only; Shorts / Photography have their own buttons.
        const isLib = ['subscriptions', 'history', 'watch_later'].includes(activeFeedView);
        const showShorts = activeFeedView === 'short_video' || isLib || !!search;
        const showLong   = ['all', 'long_video'].includes(activeFeedView) || isLib;
        const showPhotos = activeFeedView === 'image' || isLib || !!search;

        if (!activeLive && !((showShorts && shorts.length) || (showLong && longVideos.length) || (showPhotos && photos.length))) {
          mainArea.innerHTML = html + `<div style="padding: 60px; text-align: center; color: var(--text-dim);">No long videos yet. Open Shorts or Photography from the menu.</div>`;
          return;
        }

        // 1. Shorts Shelf
        if (showShorts && shorts.length > 0) {
          html += `
            <div class="shorts-shelf-container">
              <div class="shelf-header">
                <div class="shelf-title-group">
                  <div class="shelf-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg></div>
                  <h2 class="shelf-title">Vertical Shorts</h2>
                </div>
              </div>
              <div class="shorts-grid">
                ${shorts.map(p => `
                  <div class="iphone-frame" onclick="openShortsModal(${JSON.stringify(p).replace(/"/g, '&quot;')})">
                    <div class="iphone-screen">
                      <div class="dynamic-island"><div class="dynamic-lens"></div></div>
                      <video class="iphone-thumb-img shorts-preview-video" src="${escapeHtml(p.media_url)}" autoplay muted loop playsinline></video>
                      <div class="iphone-bottom-overlay">
                        <div class="iphone-creator-tag">
                          <img src="${escapeHtml(p.creator_avatar)}" class="story-avatar" style="width: 24px; height: 24px;" alt="">
                          <span class="iphone-creator-name">${escapeHtml(p.creator_name)}</span>
                        </div>
                        <div class="iphone-short-title">${escapeHtml(p.title)}</div>
                        <div style="font-size: 10px; color: #f43f5e; margin-top: 3px;">♥ ${Number(p.likes_count || 0).toLocaleString()} • ${Number(p.views || 0).toLocaleString()} views</div>
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }

        // 2. Cinema Long Form & Saved Live Stream Replays
        if (showLong && longVideos.length > 0) {
          html += `
            <div style="margin-bottom: 24px;">
              <h2 style="font-size: 18px; font-weight: 800; color: white; margin-bottom: 14px;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg> Cinema Long Form &amp; Replays</h2>
              <div class="video-grid">
                ${longVideos.map(p => renderVideoCard(p)).join('')}
              </div>
            </div>
          `;
        }

        // 3. Photography Exhibitions
        if (showPhotos && photos.length > 0) {
          html += `
            <div style="margin-bottom: 24px;">
              <h2 style="font-size: 18px; font-weight: 800; color: white; margin-bottom: 14px;"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg> Photography Exhibitions</h2>
              <div class="photo-grid">
                ${photos.map(p => `
                  <div class="photo-exhibition-card" onclick="openPhotoModal(${JSON.stringify(p).replace(/"/g, '&quot;')})">
                    <div class="photo-frame">
                      <span class="photo-badge"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg> EXHIBITION</span>
                      <img class="photo-img" loading="lazy" title="${escapeHtml(p.title)}" src="${escapeHtml(p.media_url)}" alt="${escapeHtml(p.title)}">
                    </div>
                    <div class="photo-details">
                      <h4 style="font-size: 14px; font-weight: 800; color: white; margin-bottom: 4px;">${escapeHtml(p.title)}</h4>
                      <div style="display: flex; justify-content: space-between; align-items: center;">
                        <span style="font-size: 12px; color: var(--text-muted);">${escapeHtml(p.creator_name)}</span>
                        <span style="font-size: 11px; color: var(--text-dim);">${escapeHtml(p.category)}</span>
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }

        mainArea.innerHTML = html;

        // Shorts previews run at 2x, long previews at 1x; only while visible and no player is open
        initFeedPreviews();

      } catch (err) {
        mainArea.innerHTML = `<div style="padding: 40px; text-align: center; color: #fca5a5;">Failed to load feed. Please check database connection.</div>`;
      }
    }

    function renderVideoCard(p) {
      const isReplay = (p.live_stream_id || p.media_type === 'live_replay');
      return `
        <div class="yt-video-card" onclick="openVideoTheaterModal(${p.id})">
          <div class="yt-thumb-container">
            <video class="yt-thumb-img yt-preview-video" src="${escapeHtml(p.media_url)}" autoplay muted loop playsinline></video>
            <span class="yt-duration-badge">${escapeHtml(p.duration_formatted || '00:00')}</span>
            ${isReplay ? `<span class="photo-badge" style="background: rgba(220, 38, 38, 0.85); top: 8px; left: 8px;">LIVE REPLAY</span>` : ''}
            <div class="yt-play-hover-overlay">
              <div class="yt-play-icon">▶</div>
            </div>
          </div>
          <div class="yt-card-meta">
            <img class="story-avatar" style="width: 36px; height: 36px; flex-shrink: 0;" src="${escapeHtml(p.creator_avatar)}" alt="">
            <div class="yt-card-details">
              <h4 class="yt-video-title">${escapeHtml(p.title)}</h4>
              <div class="yt-creator-name">${escapeHtml(p.creator_name)}</div>
              <div class="yt-stats-row">${Number(p.views || 0).toLocaleString()} views • ${escapeHtml(p.category)}</div>
            </div>
          </div>
        </div>
      `;
    }

    async function openVideoTheaterModal(postId) {
      try {
        const res = await fetch(`api.php?action=get_post_details&id=${postId}`);
        const data = await res.json();
        if (!data.post) return;
        populateTheater(data.post, data.related || [], data);
        setOverlayOpen(true);
        document.getElementById('videoTheaterModal').style.display = 'flex';
      } catch (err) {
        console.error(err);
      }
    }

    // Swap the main theater video in place (no page reload) when a related item is clicked
    async function switchTheaterVideo(postId) {
      try {
        const res = await fetch(`api.php?action=get_post_details&id=${postId}`);
        const data = await res.json();
        if (!data.post) return;
        populateTheater(data.post, data.related || [], data);
        const frame = document.querySelector('.theater-player-frame');
        if (frame) frame.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) {
        console.error(err);
      }
    }

    function populateTheater(post, related, meta) {
      activeTheaterPost = post;

      const v = document.getElementById('theaterPlayerVideo');
      v.src = post.media_url;
      v.playbackRate = 1.0;
      v.play().catch(() => {});

      document.getElementById('theaterVideoTitle').innerText = post.title;
      document.getElementById('theaterCreatorAvatar').src = post.creator_avatar;
      document.getElementById('theaterCreatorName').innerText = post.creator_name;
      document.getElementById('theaterCreatorSubs').innerText = `${Number(post.creator_subscribers_count || 0).toLocaleString()} subscribers`;
      document.getElementById('theaterCreatorFollowers').innerText = `${Number(post.creator_followers_count || 0).toLocaleString()} followers`;
      document.getElementById('theaterVideoViews').innerText = `${Number(post.views || 0).toLocaleString()} views • Category: ${post.category}`;
      document.getElementById('theaterVideoDesc').innerText = post.description || 'No equipment details provided.';
      document.getElementById('theaterFlowersCount').innerText = Number(post.flowers_count || 0).toLocaleString();

      applyTheaterLikeState(!!post.is_liked, Number(post.likes_count || 0));
      applyTheaterSubscribeState(!!post.is_subscribed, Number(post.creator_subscribers_count || 0));
      applyTheaterFollowState(!!post.is_following);

      renderTheaterRelated(related, post.id);
      loadPostComments(post.id);

      // Quality menu + honest transcode status + download permission
      applyTheaterQualityData(meta || {});

      fetch('api.php?action=record_view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `post_id=${post.id}&seconds_watched=30`
      });
    }

    function renderTheaterRelated(related, currentId) {
      const box = document.getElementById('theaterRelatedSidebar');
      const videoTypes = ['long_video', 'short_video', 'live_replay'];
      const items = (related || []).filter(r => videoTypes.includes(r.media_type) && Number(r.id) !== Number(currentId));
      theaterRelatedItems = items;

      if (items.length === 0) {
        box.innerHTML = `<div style="color: var(--text-dim); font-size: 12px;">No related productions yet.</div>`;
        return;
      }

      box.innerHTML = items.map(r => `
        <div class="theater-related-card" onclick="switchTheaterVideo(${Number(r.id)})">
          <video class="theater-related-thumb" src="${escapeHtml(r.media_url)}" autoplay muted loop playsinline preload="metadata"></video>
          <div style="min-width: 0;">
            <div style="font-size: 13px; font-weight: 700; color: white; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${escapeHtml(r.title)}</div>
            <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px;">${escapeHtml(r.creator_name)}</div>
            <div style="font-size: 11px; color: var(--text-dim);">${Number(r.views || 0).toLocaleString()} views</div>
          </div>
        </div>
      `).join('');

      // Related previews autoplay (muted, looping) while visible, so you can see them while watching
      if (relatedPreviewObserver) relatedPreviewObserver.disconnect();
      relatedPreviewObserver = new IntersectionObserver(entries => {
        entries.forEach(e => {
          if (e.isIntersecting) { e.target.playbackRate = 1.0; e.target.play().catch(() => {}); }
          else e.target.pause();
        });
      }, { threshold: 0.4 });
      box.querySelectorAll('.theater-related-thumb').forEach(v => relatedPreviewObserver.observe(v));
    }

    function applyTheaterLikeState(isLiked, count) {
      const btn = document.getElementById('theaterLikeBtn');
      const heartP = '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>';
      document.getElementById('theaterLikeIcon').innerHTML = isLiked ? `<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${heartP}</svg>` : `<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${heartP}</svg>`;
      document.getElementById('theaterLikeCount').innerText = Number(count || 0).toLocaleString();
      btn.classList.toggle('liked-state', isLiked);
    }

    function applyTheaterSubscribeState(isSubscribed, count) {
      const btn = document.getElementById('theaterSubscribeBtn');
      btn.innerText = isSubscribed ? 'Subscribed' : 'Subscribe';
      btn.classList.toggle('subscribed-state', isSubscribed);
      document.getElementById('theaterCreatorSubs').innerText = `${Number(count || 0).toLocaleString()} subscribers`;
    }

    function applyTheaterFollowState(isFollowing) {
      const btn = document.getElementById('theaterFollowBtn');
      btn.innerText = isFollowing ? 'Following' : 'Follow';
      btn.classList.toggle('liked-state', false);
      btn.style.color = isFollowing ? '#38bdf8' : '';
    }

    function closeVideoTheaterModal() {
      const v = document.getElementById('theaterPlayerVideo');
      v.pause();
      v.src = '';
      stopTranscodePolling();
      hideQualityPopover('theater');
      document.getElementById('theaterTranscodeStrip').innerHTML = '';
      document.getElementById('videoTheaterModal').style.display = 'none';
      activeTheaterPost = null;
      if (relatedPreviewObserver) { relatedPreviewObserver.disconnect(); relatedPreviewObserver = null; }
      document.getElementById('theaterRelatedSidebar').innerHTML = '';
      setOverlayOpen(false);
    }

    // Shorts scrollable feed
    function openShortsModal(clickedPost) {
      const container = document.getElementById('shortsScrollContainer');
      const list = (shortsFeedCache && shortsFeedCache.length) ? shortsFeedCache : [clickedPost];

      shortsRecordedViewIds = new Set();

      container.innerHTML = list.map(item => {
        const id = Number(item.id);
        const uid = Number(item.user_id);
        const liked = !!item.is_liked;
        const following = !!item.is_following;
        const subscribed = !!item.is_subscribed;
        return `
        <div class="shorts-scroll-item" data-post-id="${id}">
          <div class="shorts-frame">
            <video class="shorts-feed-video" data-post-id="${id}" src="${escapeHtml(item.media_url)}" controls playsinline></video>

            <div class="asyv-player-toolbar" style="bottom: 132px;">
              <button type="button" class="asyv-tool-chip" onclick="openShortsQuality(${id}, this)" title="Video quality">
                <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                <span id="shorts-quality-label-${id}">Quality</span>
              </button>
              <button type="button" class="asyv-tool-chip" onclick="downloadProduction(${id}, 0, this)" title="Download">
                <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>
              </button>
            </div>

            <div class="shorts-meta-overlay">
              <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
                <img src="${escapeHtml(item.creator_avatar)}" class="story-avatar" style="width: 32px; height: 32px;" alt="">
                <div style="min-width: 0;">
                  <div style="font-size: 13px; font-weight: 800; color: #fff;">${escapeHtml(item.creator_name)}</div>
                  <div style="font-size: 10px; color: #cbd5e1;">${Number(item.creator_subscribers_count || 0).toLocaleString()} subscribers • ${Number(item.creator_followers_count || 0).toLocaleString()} followers</div>
                </div>
              </div>
              <div style="font-size: 13px; font-weight: 700; color: #fff;">${escapeHtml(item.title)}</div>
              ${item.description ? `<div class="shorts-desc">${escapeHtml(item.description)}</div>` : ''}
              <div style="font-size: 11px; color: #cbd5e1; margin-top: 4px;">${Number(item.views || 0).toLocaleString()} views</div>
            </div>

            <div class="shorts-action-rail">
              <button class="shorts-rail-btn ${liked ? 'active' : ''}" id="shorts-like-btn-${id}" onclick="shortsLike(${id}, this)" title="Like">
                <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></span><span class="rail-count" id="shorts-like-count-${id}">${Number(item.likes_count || 0).toLocaleString()}</span>
              </button>
              <button class="shorts-rail-btn" onclick="shortsOpenComments(${id})" title="Comments">
                <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg></span><span class="rail-count">${Number(item.comments_count || 0).toLocaleString()}</span>
              </button>
              <button class="shorts-rail-btn" onclick="shortsFlowers(${id})" title="Send Flowers">
                <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="6.5" r="3"/><circle cx="12" cy="17.5" r="3"/><circle cx="6.5" cy="12" r="3"/><circle cx="17.5" cy="12" r="3"/></svg></span><span class="rail-count" id="shorts-flowers-count-${id}">${Number(item.flowers_count || 0).toLocaleString()}</span>
              </button>
              <button class="shorts-rail-btn" onclick="shortsShare(${id})" title="Share">
                <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/></svg></span><span class="rail-count">Share</span>
              </button>
              <button class="shorts-rail-btn ${following ? 'follow-active' : ''}" id="shorts-follow-btn-${id}" onclick="shortsFollow(${uid}, ${id}, this)" title="Follow Creator">
                <span>${following ? '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' : '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>'}</span><span class="rail-count">${following ? 'Following' : 'Follow'}</span>
              </button>
              <button class="shorts-rail-btn ${subscribed ? 'follow-active' : ''}" id="shorts-sub-btn-${id}" onclick="shortsSubscribe(${uid}, ${id}, this)" title="Subscribe">
                <span><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg></span><span class="rail-count">${subscribed ? 'Subscribed' : 'Subscribe'}</span>
              </button>
            </div>
          </div>
        </div>
      `;
      }).join('');

      setOverlayOpen(true);
      document.getElementById('shortsTheaterModal').style.display = 'flex';

      // When clicked to open, short videos play well at normal 1.0x speed!
      container.querySelectorAll('.shorts-feed-video').forEach(v => {
        v.playbackRate = 1.0;
        // When a Short finishes, move on to the next one
        v.addEventListener('ended', () => shortsPlayNext(v));
      });

      // Jump straight to the short that was clicked, start from beginning at normal 1.0x speed
      const targetEl = container.querySelector(`.shorts-scroll-item[data-post-id="${clickedPost.id}"]`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
        const targetVideo = targetEl.querySelector('.shorts-feed-video');
        if (targetVideo) {
          targetVideo.currentTime = 0;
          targetVideo.playbackRate = 1.0;
          targetVideo.play().catch(() => {});
        }
      }

      setupShortsScrollObserver(container);
      recordShortView(clickedPost.id);
      container.onscroll = updateShortsNavState;
      updateShortsNavState();

      // Desktop convenience: Arrow keys glide one Short at a time (snap handles settling)
      container.tabIndex = -1;
      container.onkeydown = e => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        container.scrollBy({ top: (e.key === 'ArrowDown' ? 1 : -1) * container.clientHeight, behavior: 'smooth' });
      };
      container.focus({ preventScroll: true });
    }

    // Advance to the next Short (wraps to the first after the last one)
    function shortsPlayNext(video) {
      const container = document.getElementById('shortsScrollContainer');
      const item = video.closest('.shorts-scroll-item');
      if (!container || !item) return;
      const next = item.nextElementSibling || container.firstElementChild;
      if (!next || next === item) {
        video.currentTime = 0;
        video.play().catch(() => {});
        return;
      }
      const nextVideo = next.querySelector('.shorts-feed-video');
      if (nextVideo) nextVideo.currentTime = 0;
      // Jump instantly when wrapping back to the top so we don't flash through every Short
      next.scrollIntoView({ behavior: item.nextElementSibling ? 'smooth' : 'auto', block: 'start' });
    }

    // Round up/down buttons
    function shortsNavigate(dir) {
      const container = document.getElementById('shortsScrollContainer');
      if (!container) return;
      container.scrollBy({ top: dir * container.clientHeight, behavior: 'smooth' });
    }

    function updateShortsNavState() {
      const container = document.getElementById('shortsScrollContainer');
      const up = document.getElementById('shortsNavUp');
      const down = document.getElementById('shortsNavDown');
      if (!container || !up || !down) return;
      const idx = Math.round(container.scrollTop / Math.max(1, container.clientHeight));
      const total = container.querySelectorAll('.shorts-scroll-item').length;
      up.disabled = idx <= 0;
      down.disabled = idx >= total - 1;
    }

    function setupShortsScrollObserver(container) {
      if (shortsIntersectionObserver) shortsIntersectionObserver.disconnect();

      shortsIntersectionObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          const video = entry.target.querySelector('.shorts-feed-video');
          if (!video) return;
          const postId = video.getAttribute('data-post-id');

          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            // When actively viewing, short videos play well at normal 1.0x speed
            video.playbackRate = 1.0;
            video.play().catch(() => {});
            recordShortView(postId);
          } else {
            video.pause();
          }
        });
      }, { root: container, threshold: [0, 0.6, 1] });

      container.querySelectorAll('.shorts-scroll-item').forEach(item => shortsIntersectionObserver.observe(item));
    }

    function recordShortView(postId) {
      if (shortsRecordedViewIds.has(String(postId))) return;
      shortsRecordedViewIds.add(String(postId));
      fetch('api.php?action=record_view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `post_id=${postId}&seconds_watched=15`
      });
    }

    function closeShortsTheaterModal() {
      document.querySelectorAll('.shorts-feed-video').forEach(v => {
        v.pause();
        v.src = '';
      });
      if (shortsIntersectionObserver) {
        shortsIntersectionObserver.disconnect();
        shortsIntersectionObserver = null;
      }
      closeShortsComments();
      document.getElementById('shortsScrollContainer').innerHTML = '';
      document.getElementById('shortsTheaterModal').style.display = 'none';
      setOverlayOpen(false);
    }

    async function openPhotoModal(p) {
      activePhotoPost = p;
      document.getElementById('lightboxPhotoImg').src = p.media_url;
      document.getElementById('lightboxTitle').innerText = p.title;
      document.getElementById('lightboxDesc').innerText = p.description || 'No description was provided for this exhibition piece.';
      document.getElementById('lightboxCreatorLine').innerText = `Curated by ${p.creator_name || 'the creator'}`;
      applyPhotoLikeState(!!p.is_liked, Number(p.likes_count || 0));
      applyPhotoDislikeState(!!p.is_disliked, Number(p.dislikes_count || 0));
      document.getElementById('lightboxFlowersCount').innerText = Number(p.flowers_count || 0).toLocaleString();
      document.getElementById('lightboxCommentCount').innerText = Number(p.comments_count || 0).toLocaleString();
      document.getElementById('lightboxCommentsList').innerHTML = '<div style="color: var(--text-dim); font-size: 13px;">Loading comments...</div>';
      document.getElementById('photoLightboxModal').style.display = 'flex';

      // Pull the real counters, description and download permission from the API
      try {
        const res = await fetch(`api.php?action=get_post_details&id=${Number(p.id)}`);
        const data = await res.json();
        if (!data.post || Number(activePhotoPost && activePhotoPost.id) !== Number(p.id)) return;
        activePhotoPost = Object.assign({}, p, data.post, { download: data.download || null });
        const post = activePhotoPost;
        document.getElementById('lightboxTitle').innerText = post.title;
        document.getElementById('lightboxDesc').innerText = post.description || 'No description was provided for this exhibition piece.';
        document.getElementById('lightboxCreatorLine').innerText = `Curated by ${post.creator_name} • ${Number(post.views || 0).toLocaleString()} views`;
        applyPhotoLikeState(!!post.is_liked, Number(post.likes_count || 0));
        applyPhotoDislikeState(!!post.is_disliked, Number(post.dislikes_count || 0));
        document.getElementById('lightboxFlowersCount').innerText = Number(post.flowers_count || 0).toLocaleString();
        loadPhotoComments(post.id);
      } catch (err) {
        document.getElementById('lightboxCommentsList').innerHTML = '<div style="color: var(--text-dim); font-size: 13px;">Comments could not be loaded right now.</div>';
      }
    }

    async function loadPhotoComments(postId) {
      try {
        const res = await fetch(`api.php?action=get_comments&post_id=${postId}`);
        const data = await res.json();
        if (activePhotoPost) activePhotoPost.comments_count = (data.comments || []).length;
        const countEl = document.getElementById('lightboxCommentCount');
        if (countEl) countEl.innerText = Number((data.comments || []).length).toLocaleString();
        const heading = document.getElementById('lightboxCommentsHeading');
        if (heading) heading.innerText = `${(data.comments || []).length} Comments`;
        renderPhotoComments(data.comments || []);
      } catch (err) {
        renderPhotoComments([]);
      }
    }

    function renderPhotoComments(comments) {
      const list = document.getElementById('lightboxCommentsList');
      if (!list) return;
      list.dataset.postId = activePhotoPost ? activePhotoPost.id : '';
      if (!comments.length) {
        list.innerHTML = '<div style="color: var(--text-dim); font-size: 13px;">No comments yet. Be the first to start the discussion.</div>';
        return;
      }
      list.innerHTML = comments.map(c => `
        <div style="display: flex; gap: 12px; margin-bottom: 14px;">
          <img src="${escapeHtml(c.author_avatar)}" class="story-avatar" style="width: 32px; height: 32px;" alt="">
          <div>
            <div style="font-size: 12px; font-weight: 800; color: white;">${escapeHtml(c.author_name)}</div>
            <p style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(c.comment_text)}</p>
          </div>
        </div>
      `).join('');
    }

    async function lightboxSendComment() {
      if (!activePhotoPost) return;
      const input = document.getElementById('lightboxCommentInput');
      const text = input.value.trim();
      if (!text) return;
      const fd = new FormData();
      fd.append('post_id', activePhotoPost.id);
      fd.append('comment_text', text);
      const res = await fetch('api.php?action=add_comment', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        input.value = '';
        loadPhotoComments(activePhotoPost.id);
      } else {
        alert(data.error || 'Please sign in to comment.');
      }
    }

    function applyPhotoLikeState(isLiked, count) {
      const btn = document.getElementById('lightboxLikeBtn');
      if (!btn) return;
      const heartP = '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>';
      document.getElementById('lightboxLikeIcon').innerHTML = `<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="${isLiked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${heartP}</svg>`;
      document.getElementById('lightboxLikeCount').innerText = Number(count || 0).toLocaleString();
      btn.classList.toggle('liked-state', !!isLiked);
    }

    function applyPhotoDislikeState(isDisliked, count) {
      const btn = document.getElementById('lightboxDislikeBtn');
      if (!btn) return;
      const heartP = '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>';
      document.getElementById('lightboxDislikeIcon').innerHTML = `<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="${isDisliked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${heartP}</svg>`;
      document.getElementById('lightboxDislikeCount').innerText = Number(count || 0).toLocaleString();
      btn.classList.toggle('liked-state', !!isDisliked);
    }

    async function lightboxToggleLike() {
      if (!activePhotoPost) return;
      const fd = new FormData();
      fd.append('post_id', activePhotoPost.id);
      const res = await fetch('api.php?action=toggle_like', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        activePhotoPost.is_liked = data.is_liked;
        activePhotoPost.likes_count = data.likes_count;
        applyPhotoLikeState(data.is_liked, data.likes_count);
        // A like clears the dislike on the server, so refresh that side too
        applyPhotoDislikeState(false, Number(data.dislikes_count || 0));
        activePhotoPost.is_disliked = false;
        activePhotoPost.dislikes_count = Number(data.dislikes_count || 0);
        syncShortsCache(activePhotoPost.id, { is_liked: data.is_liked, likes_count: data.likes_count });
      } else {
        alert(data.error || 'Please sign in to like.');
      }
    }

    async function lightboxToggleDislike() {
      if (!activePhotoPost) return;
      const fd = new FormData();
      fd.append('post_id', activePhotoPost.id);
      const res = await fetch('api.php?action=toggle_dislike', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        activePhotoPost.is_disliked = data.is_disliked;
        activePhotoPost.dislikes_count = data.dislikes_count;
        activePhotoPost.likes_count = data.likes_count;
        applyPhotoDislikeState(data.is_disliked, data.dislikes_count);
        applyPhotoLikeState(false, Number(data.likes_count || 0));
        activePhotoPost.is_liked = false;
        syncShortsCache(activePhotoPost.id, { is_disliked: data.is_disliked, dislikes_count: data.dislikes_count });
      } else {
        alert(data.error || 'Please sign in to react.');
      }
    }

    function openLightboxFlowers() {
      if (!activePhotoPost) return;
      flowersTargetType = 'lightbox';
      flowersTargetPostId = Number(activePhotoPost.id);
      if (!flowersTargetPostId) return;
      document.getElementById('flowerMsgInput').value = '';
      document.getElementById('modalFlowers').style.display = 'flex';
    }

    function downloadFromLightbox(btn) {
      if (!activePhotoPost) return;
      downloadProduction(Number(activePhotoPost.id), 0, btn, activePhotoPost.download);
    }

    function closePhotoLightbox() {
      document.getElementById('photoLightboxModal').style.display = 'none';
      activePhotoPost = null;
    }

    async function loadPostComments(postId) {
      try {
        const res = await fetch(`api.php?action=get_comments&post_id=${postId}`);
        const data = await res.json();
        const list = document.getElementById('theaterCommentsList');
        const count = document.getElementById('theaterCommentsCount');
        const comments = data.comments || [];
        count.innerText = `${comments.length} Comments`;

        if (comments.length === 0) {
          list.innerHTML = `<div style="color: var(--text-dim); font-size: 13px;">No comments yet. Be the first to start the discussion!</div>`;
          return;
        }

        list.innerHTML = comments.map(c => `
          <div style="display: flex; gap: 12px; margin-bottom: 16px;">
            <img src="${escapeHtml(c.author_avatar)}" class="story-avatar" style="width: 32px; height: 32px;" alt="">
            <div>
              <div style="font-size: 12px; font-weight: 800; color: white;">${escapeHtml(c.author_name)}</div>
              <p style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(c.comment_text)}</p>
            </div>
          </div>
        `).join('');
      } catch (err) {}
    }

    async function submitTheaterComment() {
      if (!activeTheaterPost) return;
      const input = document.getElementById('theaterCommentInput');
      const text = input.value.trim();
      if (!text) return;

      const fd = new FormData();
      fd.append('post_id', activeTheaterPost.id);
      fd.append('comment_text', text);

      const res = await fetch('api.php?action=add_comment', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        input.value = '';
        loadPostComments(activeTheaterPost.id);
      } else {
        alert(data.error || 'Please sign in to comment.');
      }
    }

    function syncShortsCache(id, patch) {
      if (!shortsFeedCache) return;
      const p = shortsFeedCache.find(x => Number(x.id) === Number(id));
      if (p) Object.assign(p, patch);
    }

    async function toggleLikeActive() {
      if (!activeTheaterPost) return;
      const fd = new FormData();
      fd.append('post_id', activeTheaterPost.id);
      const res = await fetch('api.php?action=toggle_like', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        activeTheaterPost.is_liked = data.is_liked;
        activeTheaterPost.likes_count = data.likes_count;
        applyTheaterLikeState(data.is_liked, data.likes_count);
        syncShortsCache(activeTheaterPost.id, { is_liked: data.is_liked, likes_count: data.likes_count });
      } else {
        alert(data.error || 'Please sign in to like.');
      }
    }

    async function toggleSubscribeActive() {
      if (!activeTheaterPost) return;
      const fd = new FormData();
      fd.append('creator_id', activeTheaterPost.user_id);
      const res = await fetch('api.php?action=toggle_subscribe', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        activeTheaterPost.is_subscribed = data.is_subscribed;
        activeTheaterPost.creator_subscribers_count = data.subscribers_count;
        applyTheaterSubscribeState(data.is_subscribed, data.subscribers_count);
        syncShortsCache(activeTheaterPost.id, { is_subscribed: data.is_subscribed, creator_subscribers_count: data.subscribers_count });
      } else {
        alert(data.error || 'Please sign in to subscribe.');
      }
    }

    async function toggleFollowActiveTheater() {
      if (!activeTheaterPost) return;
      const fd = new FormData();
      fd.append('following_id', activeTheaterPost.user_id);
      const res = await fetch('api.php?action=toggle_follow', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        activeTheaterPost.is_following = data.is_following;
        activeTheaterPost.creator_followers_count = data.followers_count;
        applyTheaterFollowState(data.is_following);
        document.getElementById('theaterCreatorFollowers').innerText = `${Number(data.followers_count || 0).toLocaleString()} followers`;
        syncShortsCache(activeTheaterPost.id, { is_following: data.is_following, creator_followers_count: data.followers_count });
      } else {
        alert(data.error || 'Please sign in to follow.');
      }
    }

    // ---- Flowers gift (free appreciation — no money) shared by theater + shorts ----
    let flowersTargetType = 'theater';
    let flowersTargetPostId = null;

    function openFlowersModal(type, postId) {
      flowersTargetType = type;
      flowersTargetPostId = (type === 'shorts') ? Number(postId) : (activeTheaterPost ? Number(activeTheaterPost.id) : null);
      if (!flowersTargetPostId) return;
      document.getElementById('flowerMsgInput').value = '';
      document.getElementById('modalFlowers').style.display = 'flex';
    }

    function closeFlowersModal() {
      document.getElementById('modalFlowers').style.display = 'none';
    }

    async function submitFlowers(e) {
      e.preventDefault();
      if (!flowersTargetPostId) return;
      const qty = document.getElementById('flowerQtySelect').value;
      const msg = document.getElementById('flowerMsgInput').value.trim();
      const fd = new FormData();
      fd.append('post_id', flowersTargetPostId);
      fd.append('quantity', qty);
      fd.append('message', msg);
      const res = await fetch('api.php?action=send_flowers', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        if (flowersTargetType === 'theater' && activeTheaterPost && Number(activeTheaterPost.id) === Number(flowersTargetPostId)) {
          activeTheaterPost.flowers_count = data.flowers_count;
          document.getElementById('theaterFlowersCount').innerText = Number(data.flowers_count).toLocaleString();
        }
        const sc = document.getElementById(`shorts-flowers-count-${flowersTargetPostId}`);
        if (sc) sc.innerText = Number(data.flowers_count).toLocaleString();
        if (flowersTargetType === 'lightbox' && activePhotoPost && Number(activePhotoPost.id) === Number(flowersTargetPostId)) {
          activePhotoPost.flowers_count = data.flowers_count;
          document.getElementById('lightboxFlowersCount').innerText = Number(data.flowers_count).toLocaleString();
        }
        syncShortsCache(flowersTargetPostId, { flowers_count: data.flowers_count });
        closeFlowersModal();
        alert(data.message || 'Flowers sent!');
      } else {
        alert(data.error || 'Please sign in to send flowers.');
      }
    }

    // ---- Shorts interaction rail (real DB, no reloads) ----
    async function shortsLike(postId, btn) {
      const fd = new FormData();
      fd.append('post_id', postId);
      const res = await fetch('api.php?action=toggle_like', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        btn.classList.toggle('active', data.is_liked);
        const c = document.getElementById(`shorts-like-count-${postId}`);
        if (c) c.innerText = Number(data.likes_count).toLocaleString();
        syncShortsCache(postId, { is_liked: data.is_liked, likes_count: data.likes_count });
        if (activeTheaterPost && Number(activeTheaterPost.id) === Number(postId)) {
          activeTheaterPost.is_liked = data.is_liked;
          applyTheaterLikeState(data.is_liked, data.likes_count);
        }
      } else {
        alert(data.error || 'Please sign in to like.');
      }
    }

    async function shortsFollow(userId, postId, btn) {
      const fd = new FormData();
      fd.append('following_id', userId);
      const res = await fetch('api.php?action=toggle_follow', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        btn.classList.toggle('follow-active', data.is_following);
        const ico = btn.querySelector('span');
        if (ico) ico.innerHTML = data.is_following ? '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' : '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';
        const lbl = btn.querySelector('.rail-count');
        if (lbl) lbl.innerText = data.is_following ? 'Following' : 'Follow';
        syncShortsCache(postId, { is_following: data.is_following, creator_followers_count: data.followers_count });
      } else {
        alert(data.error || 'Please sign in to follow.');
      }
    }

    async function shortsSubscribe(userId, postId, btn) {
      const fd = new FormData();
      fd.append('creator_id', userId);
      const res = await fetch('api.php?action=toggle_subscribe', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        btn.classList.toggle('follow-active', data.is_subscribed);
        const lbl = btn.querySelector('.rail-count');
        if (lbl) lbl.innerText = data.is_subscribed ? 'Subscribed' : 'Subscribe';
        syncShortsCache(postId, { is_subscribed: data.is_subscribed, creator_subscribers_count: data.subscribers_count });
      } else {
        alert(data.error || 'Please sign in to subscribe.');
      }
    }

    function shortsFlowers(postId) {
      openFlowersModal('shorts', postId);
    }

    function shortsShare(postId) {
      const url = `${window.location.origin}${window.location.pathname}?post=${postId}`;
      const item = (shortsFeedCache || []).find(x => Number(x.id) === Number(postId));
      const title = item ? item.title : 'this Short';
      if (navigator.share) {
        navigator.share({ title, text: `Check out "${title}" on ASYVMEDIA!`, url }).catch(() => {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(() => alert('Short link copied to clipboard!')).catch(() => {});
      }
    }

    // ---- Shorts comments bottom sheet ----
    let activeShortsCommentPostId = null;

    function shortsOpenComments(postId) {
      activeShortsCommentPostId = Number(postId);
      document.getElementById('shortsCommentPanel').style.display = 'flex';
      loadShortsComments(postId);
    }

    function closeShortsComments() {
      activeShortsCommentPostId = null;
      const panel = document.getElementById('shortsCommentPanel');
      if (panel) panel.style.display = 'none';
    }

    async function loadShortsComments(postId) {
      const list = document.getElementById('shortsCommentList');
      list.innerHTML = `<div style="color: var(--text-dim); font-size: 12px;">Loading comments...</div>`;
      try {
        const res = await fetch(`api.php?action=get_comments&post_id=${postId}`);
        const data = await res.json();
        const comments = data.comments || [];
        document.getElementById('shortsCommentTitle').innerText = `${comments.length} Comments`;
        if (comments.length === 0) {
          list.innerHTML = `<div style="color: var(--text-dim); font-size: 12px;">No comments yet. Be the first!</div>`;
          return;
        }
        list.innerHTML = comments.map(c => `
          <div style="display: flex; gap: 10px; margin-bottom: 14px;">
            <img src="${escapeHtml(c.author_avatar)}" class="story-avatar" style="width: 30px; height: 30px;" alt="">
            <div>
              <div style="font-size: 12px; font-weight: 800; color: white;">${escapeHtml(c.author_name)}</div>
              <p style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(c.comment_text)}</p>
            </div>
          </div>
        `).join('');
      } catch (err) {
        list.innerHTML = `<div style="color: #fca5a5; font-size: 12px;">Failed to load comments.</div>`;
      }
    }

    async function shortsSendComment() {
      if (!activeShortsCommentPostId) return;
      const input = document.getElementById('shortsCommentInput');
      const text = input.value.trim();
      if (!text) return;
      const fd = new FormData();
      fd.append('post_id', activeShortsCommentPostId);
      fd.append('comment_text', text);
      const res = await fetch('api.php?action=add_comment', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        input.value = '';
        loadShortsComments(activeShortsCommentPostId);
      } else {
        alert(data.error || 'Please sign in to comment.');
      }
    }

    async function toggleWatchLaterActive() {
      if (!activeTheaterPost) return;
      const fd = new FormData();
      fd.append('post_id', activeTheaterPost.id);
      const res = await fetch('api.php?action=toggle_watch_later', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        alert(data.is_saved ? 'Saved to Watch Later!' : 'Removed from Watch Later.');
      } else {
        alert(data.error || 'Please sign in.');
      }
    }

    function openUploadModal() {
      openModal('modalUpload');
    }

    function handleFileSelected(input) {
      if (input.files && input.files[0]) {
        const file = input.files[0];
        document.getElementById('uploadDropzoneTitle').innerText = file.name;
        document.getElementById('uploadPreviewArea').style.display = 'block';

        if (file.type.startsWith('video/')) {
          const v = document.createElement('video');
          v.preload = 'metadata';
          v.onloadedmetadata = function() {
            const dur = Math.round(v.duration);
            document.getElementById('uploadDurationInput').value = dur;
            const type = (dur <= 60) ? 'short_video' : 'long_video';
            document.getElementById('uploadMediaTypeInput').value = type;
            document.getElementById('uploadDetectedBadge').innerText = `Detected: ${type === 'short_video' ? 'Vertical Short (≤60s)' : 'Long Cinema (>60s)'} — ${dur}s`;
          };
          v.src = URL.createObjectURL(file);
          document.getElementById('uploadPreviewContent').innerHTML = `<video src="${v.src}" controls style="max-height: 180px;"></video>`;
        } else if (file.type.startsWith('image/')) {
          document.getElementById('uploadDurationInput').value = 0;
          document.getElementById('uploadMediaTypeInput').value = 'image';
          document.getElementById('uploadDetectedBadge').innerText = 'Detected: Still Photo Exhibition';
          document.getElementById('uploadPreviewContent').innerHTML = `<img src="${URL.createObjectURL(file)}" style="max-height: 180px; object-fit: contain;">`;
        }
      }
    }

    // ===== Chunked upload: sends big videos/images (several GB, any length) in small pieces =====
    function randomUploadId() {
      const a = new Uint8Array(16);
      crypto.getRandomValues(a);
      return Array.from(a, x => x.toString(16).padStart(2, '0')).join('');
    }

    const UP_RETRY_STATUS = [408, 425, 429, 500, 502, 503, 504];
    const upSleep = ms => new Promise(r => setTimeout(r, ms));
    const upOnline = () => navigator.onLine ? Promise.resolve() : new Promise(r => window.addEventListener('online', r, { once: true }));

    // Calls api.php with timeout, exponential backoff and retry only for temporary errors.
    async function upCall(url, fd, setNote, opts = {}) {
      const maxTries = opts.tries || 8;
      for (let attempt = 0; ; attempt++) {
        if (!navigator.onLine) setNote('Waiting for connection...');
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
        if (!retryable || (data && data.permanent) || attempt >= maxTries) {
          const err = new Error((data && data.error) || (netErr ? 'Network error - connection lost.' : 'Request failed (HTTP ' + (res && res.status) + ').'));
          err.status = res && res.status; err.data = data;
          throw err;
        }
        const delay = Math.min(30000, 1000 * Math.pow(2, attempt)) + Math.random() * 500;
        setNote('Connection issue - retrying in ' + Math.round(delay / 1000) + 's (' + (attempt + 1) + '/' + maxTries + ')...');
        await upSleep(delay);
      }
    }

    // Resumable: the upload id is remembered per file, and the server reports how
    // many bytes it already holds, so a refresh or dropout continues - never restarts.
    async function uploadVideoInChunks(file, setNote) {
      const fpKey = 'asyv_up:' + file.name + '|' + file.size + '|' + file.lastModified;
      let id = null;
      try { id = localStorage.getItem(fpKey); } catch (_) {}
      if (!id || !/^[a-f0-9]{32}$/.test(id)) {
        id = randomUploadId();
        try { localStorage.setItem(fpKey, id); } catch (_) {}
      }
      const info = await upCall('api.php?action=upload_info', null, setNote);
      const csz = Math.max(262144, Math.min(info.max_chunk_bytes || 1048576, 4 * 1048576));
      const sfd = new FormData(); sfd.append('upload_id', id);
      const st = await upCall('api.php?action=upload_status', sfd, setNote);
      let offset = st.received || 0;
      if (offset > file.size) {                 // stale server copy of a different file
        id = randomUploadId(); offset = 0;
        try { localStorage.setItem(fpKey, id); } catch (_) {}
      }
      while (offset < file.size) {
        const end = Math.min(file.size, offset + csz);
        const cfd = new FormData();
        cfd.append('upload_id', id);
        cfd.append('offset', offset);
        cfd.append('total_size', file.size);
        cfd.append('chunk', file.slice(offset, end), 'chunk.bin');
        const r = await upCall('api.php?action=upload_chunk', cfd, setNote, { allow409: true });
        if (r.conflict) { offset = r.data.received || 0; continue; }
        offset = Math.min(file.size, Math.max(end, r.received || end));
        setNote('Uploading ' + Math.floor(offset / file.size * 100) + '% (' + (offset / 1048576).toFixed(1) + ' / ' + (file.size / 1048576).toFixed(1) + ' MB)');
      }
      return { id, fpKey };
    }

    async function handlePostUploadSubmit(e) {
      e.preventDefault();
      const btn = document.getElementById('submitUploadBtn');
      if (btn.disabled) return;                 // blocks double-click duplicates
      btn.disabled = true;
      const setNote = t => { btn.innerText = t; };
      setNote('Preparing...');

      const form = document.getElementById('uploadPostForm');
      const file = document.getElementById('realFileInput').files[0];
      let upInfo = null;

      try {
        const fd = new FormData();
        ['title', 'category', 'description', 'duration_seconds', 'media_type'].forEach(n => fd.append(n, form.elements[n].value));
        if (file) {
          upInfo = await uploadVideoInChunks(file, setNote);
          setNote('Finalizing...');
          fd.append('chunk_upload_id', upInfo.id);
          fd.append('chunk_original_name', file.name);
          fd.append('chunk_total_size', file.size);
        }

        const data = await upCall('api.php?action=create_post', fd, setNote, { tries: 5, timeout: 300000 });
        if (upInfo) { try { localStorage.removeItem(upInfo.fpKey); } catch (_) {} }
        alert(data.message);
        closeModal('modalUpload');
        form.reset();
        loadFeed();
      } catch (err) {
        if (upInfo && err.status === 400) { try { localStorage.removeItem(upInfo.fpKey); } catch (_) {} }
        alert((err.message || 'Upload failed.') + (upInfo && err.status !== 400 ? '\n\nProgress is saved - click Publish again to resume without restarting.' : ''));
      } finally {
        btn.disabled = false;
        btn.innerText = 'Publish Media';
      }
    }

    async function toggleNotificationsDropdown() {
      const dd = document.getElementById('notificationsDropdown');
      if (dd.style.display === 'block') {
        dd.style.display = 'none';
      } else {
        dd.style.display = 'block';
        loadNotifications();
      }
    }

    async function loadNotifications() {
      try {
        const res = await fetch('api.php?action=get_notifications');
        const data = await res.json();
        const list = document.getElementById('notifDropdownList');
        const badge = document.getElementById('notifCountBadge');

        if (data.unread_count > 0) {
          badge.style.display = 'flex';
          badge.innerText = data.unread_count;
        } else {
          badge.style.display = 'none';
        }

        const notifs = data.notifications || [];
        if (notifs.length === 0) {
          list.innerHTML = `<div style="padding: 24px; text-align: center; color: var(--text-dim); font-size: 12px;">No notifications.</div>`;
          return;
        }

        list.innerHTML = notifs.map(n => `
          <div style="padding: 12px 16px; border-bottom: 1px solid rgba(255,255,255,0.04); background: ${n.is_read ? 'transparent' : 'rgba(204, 35, 102, 0.08)'};">
            <div style="font-size: 12px; font-weight: 800; color: white;">${escapeHtml(n.title)}</div>
            <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(n.message)}</div>
            <div style="font-size: 10px; color: var(--text-dim); margin-top: 4px;">${escapeHtml(n.created_at)}</div>
          </div>
        `).join('');
      } catch (err) {}
    }

    async function markAllNotificationsRead() {
      await fetch('api.php?action=mark_notifications_read');
      loadNotifications();
    }

    // Direct Member Messaging & Real Voice Notes
    function openChatModal() {
      openModal('modalChatWindow');
      loadChatContacts();
    }

    function closeChatModal() {
      closeModal('modalChatWindow');
      updateGlobalUnreadBadge();
    }

    let chatContactsCache = [];

    async function loadChatContacts() {
      try {
        const res = await fetch('api.php?action=get_chat_contacts');
        const data = await res.json();
        chatContactsCache = data.contacts || [];
        renderChatContacts();
        if (!activeChatOtherUser && window.innerWidth > 700 && chatContactsCache[0]) {
          selectChatContact(chatContactsCache[0].id);
        }
      } catch (err) {}
    }

    function renderChatContacts() {
      const box = document.getElementById('chatContactsList');
      const q = (document.getElementById('chatSearchInput').value || '').toLowerCase().trim();
      const list = chatContactsCache.filter(c => (c.name || '').toLowerCase().includes(q));
      if (!list.length) {
        box.innerHTML = `<div class="ig-empty">${chatContactsCache.length ? 'No members found.' : 'Sign in as a Media Member to access direct messaging.'}</div>`;
        return;
      }
      box.innerHTML = list.map(c => {
        const unread = Number(c.unread_count) > 0;
        return `
          <div class="ig-contact ${unread ? 'unread' : ''} ${Number(activeChatOtherUser) === Number(c.id) ? 'active' : ''}" onclick="selectChatContact(${Number(c.id)})">
            <img class="ig-contact-avatar" src="${escapeHtml(c.avatar)}" alt="">
            <div class="ig-contact-text">
              <div class="ig-contact-name">${escapeHtml(c.name)}</div>
              <div class="ig-contact-last">${escapeHtml(c.last_message_text || c.specialty || 'Creator')}</div>
            </div>
            ${unread ? '<span class="ig-unread-dot"></span>' : ''}
          </div>`;
      }).join('');
    }

    function selectChatContact(userId) {
      const c = chatContactsCache.find(x => Number(x.id) === Number(userId));
      if (!c) return;
      activeChatOtherUser = c.id;
      const av = document.getElementById('chatActiveAvatar');
      av.src = c.avatar || '';
      av.style.display = c.avatar ? 'block' : 'none';
      document.getElementById('chatActiveMemberName').innerText = c.name;
      document.getElementById('chatActiveMemberRole').innerText = c.specialty || 'Creator';
      document.getElementById('igChatShell').classList.add('ig-chat-open');
      document.getElementById('chatMessagesContainer').innerHTML = '';
      renderChatContacts();
      loadChatMessages(c.id);
    }

    function chatBackToList() {
      document.getElementById('igChatShell').classList.remove('ig-chat-open');
    }

    async function loadChatMessages(userId) {
      const box = document.getElementById('chatMessagesContainer');
      try {
        const res = await fetch(`api.php?action=get_messages&other_user_id=${userId}`);
        const data = await res.json();
        const msgs = data.messages || [];

        updateUnreadBadgeCount(data.unread_messages_count || 0);

        if (!msgs.length) {
          box.innerHTML = `<div class="ig-empty">No messages yet. Say hi or send a voice note!</div>`;
          return;
        }

        let html = '', lastDay = '', lastSender = null;
        msgs.forEach((m, i) => {
          const d = m.created_at ? new Date(String(m.created_at).replace(' ', 'T')) : null;
          const valid = d && !isNaN(d);
          const day = valid ? d.toDateString() : '';
          if (day && day !== lastDay) {
            html += `<div class="ig-day-divider">${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</div>`;
            lastDay = day; lastSender = null;
          }
          const isOut = (m.sender_id != activeChatOtherUser);
          const next = msgs[i + 1];
          const lastOfGroup = !next || next.sender_id != m.sender_id;
          const time = (valid && lastOfGroup) ? `<div class="ig-msg-time">${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>` : '';
          const cls = `chat-bubble ${isOut ? 'outgoing' : 'incoming'} ${lastSender !== null && lastSender !== m.sender_id ? 'gap-top' : ''}`;
          lastSender = m.sender_id;
          const audioSrc = m.voice_note_url || m.media_url;
          if (m.message_type === 'audio' && audioSrc) {
            html += `<div class="${cls}"><div class="voice-note-player">
              <button class="voice-play-btn" onclick="playAudio('${escapeHtml(audioSrc)}', this)">▶</button>
              <div class="voice-waveform-visual">${[10, 16, 8, 14, 12].map(h => `<div class="wave-bar" style="height:${h}px;"></div>`).join('')}</div>
              <span class="voice-duration-label">${m.duration_seconds || 5}s</span></div>${time}</div>`;
          } else {
            html += `<div class="${cls}">${escapeHtml(m.message_text)}${time}</div>`;
          }
        });
        box.innerHTML = html;
        box.scrollTop = box.scrollHeight;
      } catch (err) {}
    }

    function playAudio(url, btn) {
      if (currentlyPlayingAudio) {
        currentlyPlayingAudio.pause();
        document.querySelectorAll('.voice-play-btn').forEach(b => b.innerText = '▶');
        if (currentlyPlayingAudio.src === url) {
          currentlyPlayingAudio = null;
          return;
        }
      }
      const a = new Audio(url);
      currentlyPlayingAudio = a;
      if (btn) btn.innerText = '⏸';
      a.onended = () => {
        if (btn) btn.innerText = '▶';
        currentlyPlayingAudio = null;
      };
      a.play().catch(e => console.log('Audio playback error', e));
    }

    async function sendTextMessage() {
      if (!activeChatOtherUser) return;
      const input = document.getElementById('chatTextInput');
      const text = input.value.trim();
      if (!text) return;

      const fd = new FormData();
      fd.append('receiver_id', activeChatOtherUser);
      fd.append('message_text', text);

      const res = await fetch('api.php?action=send_message', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        input.value = '';
        loadChatMessages(activeChatOtherUser);
        loadChatContacts();
      } else {
        alert(data.error || 'Failed to send message.');
      }
    }

    async function toggleVoiceRecording() {
      const btn = document.getElementById('voiceRecordBtn');
      const badge = document.getElementById('recordingTimerBadge');
      if (!isRecordingVoice) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          recordedAudioChunks = [];
          mediaRecorder = new MediaRecorder(stream);
          mediaRecorder.ondataavailable = e => { if (e.data.size > 0) recordedAudioChunks.push(e.data); };
          mediaRecorder.onstop = uploadRecordedVoice;
          mediaRecorder.start();
          recordStartTime = Date.now();
          isRecordingVoice = true;
          btn.classList.add('recording');
          badge.style.display = 'block';

          recordTimerInterval = setInterval(() => {
            const elapsed = Math.round((Date.now() - recordStartTime) / 1000);
            const m = Math.floor(elapsed / 60);
            const s = elapsed % 60;
            badge.innerText = `● ${m}:${s < 10 ? '0' : ''}${s}`;
          }, 500);

        } catch (err) {
          alert('Microphone access denied or audio recording unsupported.');
        }
      } else {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        }
        isRecordingVoice = false;
        btn.classList.remove('recording');
        badge.style.display = 'none';
        clearInterval(recordTimerInterval);
      }
    }

    async function uploadRecordedVoice() {
      if (!activeChatOtherUser) return;
      const durationSeconds = Math.max(1, Math.round((Date.now() - recordStartTime) / 1000));
      const blob = new Blob(recordedAudioChunks, { type: 'audio/webm' });
      const fd = new FormData();
      fd.append('receiver_id', activeChatOtherUser);
      fd.append('duration_seconds', durationSeconds);
      fd.append('audio_data', blob, 'voice_note.webm');

      const res = await fetch('api.php?action=send_voice_note', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        loadChatMessages(activeChatOtherUser);
        loadChatContacts();
      } else {
        alert(data.error || 'Failed to send voice note.');
      }
    }

    function updateUnreadBadgeCount(count) {
      const navBadge = document.getElementById('navChatUnreadBadge');
      const sideBadge = document.getElementById('sidebarChatUnreadBadge');
      if (count > 0) {
        if (navBadge) { navBadge.style.display = 'flex'; navBadge.innerText = count; }
        if (sideBadge) { sideBadge.style.display = 'flex'; sideBadge.innerText = count; }
      } else {
        if (navBadge) navBadge.style.display = 'none';
        if (sideBadge) sideBadge.style.display = 'none';
      }
    }

    async function updateGlobalUnreadBadge() {
      try {
        const res = await fetch('api.php?action=get_unread_message_count');
        const data = await res.json();
        updateUnreadBadgeCount(data.unread_count || 0);
      } catch (err) {}
    }

    async function handleLogout() {
      await fetch('api.php?action=logout');
      window.location.reload();
    }

    async function handlePublicLogin(e) {
      e.preventDefault();
      const name = document.getElementById('publicLoginName').value;
      const fd = new FormData();
      fd.append('name', name);
      const res = await fetch('api.php?action=public_login', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) window.location.reload();
      else alert(data.error || 'Sign in failed');
    }

    function openSuperThanksModal() {
      if (!activeTheaterPost) return;
      document.getElementById('modalSuperThanks').style.display = 'flex';
    }
    function closeSuperThanksModal() {
      document.getElementById('modalSuperThanks').style.display = 'none';
    }

    async function handleSendSuperThanks(e) {
      e.preventDefault();
      if (!activeTheaterPost) return;
      const amt = document.getElementById('stAmountSelect').value;
      const msg = document.getElementById('stMessageInput').value;

      const fd = new FormData();
      fd.append('post_id', activeTheaterPost.id);
      fd.append('amount', amt);
      fd.append('message', msg);

      const res = await fetch('api.php?action=send_super_thanks', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        alert(`${data.message}`);
        closeSuperThanksModal();
      } else {
        alert(data.error || 'Failed to send Super Thanks.');
      }
    }

    function shareActivePost() {
      if (navigator.share && activeTheaterPost) {
        navigator.share({
          title: activeTheaterPost.title,
          text: `Check out "${activeTheaterPost.title}" on ASYVMEDIA!`,
          url: window.location.href
        }).catch(() => {});
      } else {
        navigator.clipboard.writeText(window.location.href);
        alert('Production link copied to clipboard!');
      }
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // =====================================================================
    // QUALITY ENGINE (real FFmpeg renditions) + APPROVED DOWNLOADS
    // ---------------------------------------------------------------------
    // Only renditions the server actually produced and verified are listed.
    // Nothing here ever invents a resolution: unprocessed tiers are shown as
    // "not generated yet" with the real reason from the backend.
    // =====================================================================
    let activePhotoPost = null;
    let transcodePollTimer = null;
    let downloadAccessCache = null;
    const theaterQuality = { qualities: [], transcode: { has_job: false }, download: null, current: 'source' };

    function asyvBytes(n) {
      n = Number(n || 0);
      if (n <= 0) return '';
      if (n >= 1073741824) return (n / 1073741824).toFixed(2) + ' GB';
      if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
      return (n / 1024).toFixed(0) + ' KB';
    }

    function asyvTierName(profile) {
      const m = /^p(\d{3,4})$/.exec(String(profile || ''));
      return m ? m[1] + 'p' : String(profile || '');
    }

    function setTheaterQualityLabel(text) {
      const el = document.getElementById('theaterQualityLabel');
      if (el) el.innerText = text;
    }

    // "Auto" picks the best verified rendition the connection can carry.
    function asyvAutoProfile(qualities) {
      const tiers = qualities.filter(q => !q.is_source);
      if (!tiers.length) return 'source';
      let mbps = 8;
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (conn && typeof conn.downlink === 'number' && conn.downlink > 0) mbps = conn.downlink * 8;
      const ordered = tiers.slice().sort((a, b) => (b.bitrate_kbps || 0) - (a.bitrate_kbps || 0));
      for (const t of ordered) {
        if ((t.bitrate_kbps || 9999) <= mbps * 0.75) return t.profile;
      }
      return ordered[ordered.length - 1].profile;
    }

    function applyTheaterQualityData(meta) {
      theaterQuality.qualities = meta.qualities || [Object.assign({
        profile: 'source', label: 'Original file', media_url: (meta.post || {}).media_url, is_source: 1
      })];
      theaterQuality.transcode = meta.transcode || { has_job: false };
      theaterQuality.download = meta.download || null;
      theaterQuality.current = 'source';

      const v = document.getElementById('theaterPlayerVideo');
      if (v && meta.post && v.getAttribute('data-profile') !== 'source') {
        v.setAttribute('data-profile', 'source');
      }
      // The chip must state what is actually being served: "Auto" only makes
      // sense once the server produced more than one verified rendition.
      setTheaterQualityLabel(theaterQuality.qualities.length > 1 ? 'Auto' : 'Original');
      renderTheaterTranscodeStrip();
      hideQualityPopover('theater');

      if (asyvIsWorking()) startTranscodePolling(meta.post ? meta.post.id : 0);
      else stopTranscodePolling();
    }

    function asyvIsWorking() {
      const s = theaterQuality.transcode || {};
      return s.has_job && ['queued', 'running', 'partial'].includes(s.status);
    }

    function renderTheaterTranscodeStrip() {
      const box = document.getElementById('theaterTranscodeStrip');
      if (!box) return;
      const s = theaterQuality.transcode || {};
      const ready = theaterQuality.qualities.filter(q => !q.is_source).length;

      if (!s.has_job) {
        box.innerHTML = `
          <div class="asyv-status-strip blocked">
            <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
            <span>No quality renditions exist for this production yet, so only the original master is offered.</span>
            ${s.can_manage ? `<button class="icon-button" onclick="requeueActiveProduction()">Start quality processing</button>` : ''}
          </div>`;
        return;
      }

      if (s.status === 'awaiting_ffmpeg') {
        box.innerHTML = `
          <div class="asyv-status-strip blocked">
            <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
            <span><strong>FFmpeg is not available on this server.</strong> No alternate qualities were generated - the player is serving the original master only. ${escapeHtml(s.requirement || '')}</span>
          </div>`;
        return;
      }

      if (['queued', 'running', 'partial'].includes(s.status)) {
        const pct = Number(s.progress || 0);
        box.innerHTML = `
          <div class="asyv-status-strip working">
            <span>Processing qualities${s.step ? ' - ' + escapeHtml(s.step) : ''} (${ready} ready)</span>
            <div class="asyv-progress-track"><div class="asyv-progress-fill" style="width: ${Math.min(100, Math.max(0, pct))}%"></div></div>
            <span>${pct}%</span>
          </div>`;
        return;
      }

      if (s.status === 'completed') {
        box.innerHTML = `
          <div class="asyv-status-strip done">
            <svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
            <span>Quality versions ready: ${ready} verified rendition(s) plus the original master.</span>
          </div>`;
        return;
      }

      if (s.status === 'failed') {
        box.innerHTML = `
          <div class="asyv-status-strip blocked">
            <span>Quality processing did not finish: ${escapeHtml(s.error || 'unknown error')} No file is labelled with a quality it does not have.</span>
            ${s.can_manage ? `<button class="icon-button" onclick="requeueActiveProduction()">Try again</button>` : ''}
          </div>`;
        return;
      }

      box.innerHTML = `<div class="asyv-status-strip"><span>Source: ${escapeHtml(s.source_label || 'Original master')} (${escapeHtml(s.source_dimensions || 'not measured')}) - ${ready} alternate quality version(s) generated.</span></div>`;
    }

    function toggleQualityPopover(scope) {
      const pop = document.getElementById('theaterQualityPopover');
      if (!pop) return;
      if (pop.classList.contains('show')) { hideQualityPopover(scope); return; }
      pop.innerHTML = buildQualityPopoverHtml(theaterQuality.qualities, theaterQuality.transcode, theaterQuality.current, 'theater');
      pop.classList.add('show');
    }

    function hideQualityPopover() {
      const pop = document.getElementById('theaterQualityPopover');
      if (pop) { pop.classList.remove('show'); pop.innerHTML = ''; }
      document.querySelectorAll('.asyv-popover[data-shorts-pop]').forEach(p => p.remove());
    }

    function buildQualityPopoverHtml(qualities, transcode, current, scope) {
      const s = transcode || {};
      const pending = (s.pending_tiers || []).map(asyvTierName);
      let html = '<div class="asyv-popover-title">Quality</div>';

      html += `<button type="button" class="asyv-quality-opt ${current === 'auto' ? 'active' : ''}" onclick="chooseQuality('auto')"><span>Auto (recommended)</span><span class="q-meta">by connection</span></button>`;

      qualities.forEach(q => {
        const size = asyvBytes(q.filesize_bytes);
        const dims = q.width && q.height ? `${q.width}x${q.height}` : '';
        const meta = [q.bitrate_kbps ? q.bitrate_kbps + ' kbps' : '', size, dims].filter(Boolean).join(' - ');
        html += `<button type="button" class="asyv-quality-opt ${current === q.profile ? 'active' : ''}" onclick="chooseQuality('${escapeHtml(q.profile)}')">
          <span>${escapeHtml(q.label)}</span><span class="q-meta">${escapeHtml(meta)}</span>
        </button>`;
      });

      if (pending.length) {
        html += `<div class="asyv-popover-title" style="padding-top: 10px;">Not generated yet</div>`;
        pending.forEach(p => {
          html += `<button type="button" class="asyv-quality-opt pending" disabled>
            <span>${escapeHtml(p)}</span><span class="q-meta">${s.status === 'awaiting_ffmpeg' ? 'needs FFmpeg' : 'in queue'}</span>
          </button>`;
        });
      }

      if (s.status === 'awaiting_ffmpeg' && s.requirement) {
        html += `<div class="asyv-note-box warn">${escapeHtml(s.requirement)}</div>`;
      } else if (!s.has_job) {
        html += `<div class="asyv-note-box">Only the original master is available for this production. No other resolution has been produced.</div>`;
      }

      if (scope !== 'shorts' && s.can_manage && (s.status === 'failed' || s.status === 'partial' || !s.has_job)) {
        html += `<button type="button" class="asyv-quality-opt" onclick="requeueActiveProduction()"><span>Process missing qualities now</span></button>`;
      }
      return html;
    }

    function chooseQuality(profile) {
      hideQualityPopover('theater');
      const v = document.getElementById('theaterPlayerVideo');
      if (!v) return;

      if (profile === 'auto') {
        profile = asyvAutoProfile(theaterQuality.qualities);
      }
      const q = theaterQuality.qualities.find(x => x.profile === profile) || theaterQuality.qualities[0];
      if (!q) return;

      const wasPlaying = !v.paused;
      const at = v.currentTime || 0;
      theaterQuality.current = q.profile;
      v.src = q.media_url;
      v.setAttribute('data-profile', q.profile);
      v.load();
      if (wasPlaying) { v.currentTime = at; v.play().catch(() => {}); }
      setTheaterQualityLabel(q.profile === 'source' ? 'Original' : asyvTierName(q.profile));
    }

    function startTranscodePolling(postId) {
      stopTranscodePolling();
      if (!postId) return;
      transcodePollTimer = setInterval(async () => {
        try {
          const res = await fetch(`api.php?action=transcode_status&post_id=${postId}`);
          const data = await res.json();
          if (!data.transcode) return;
          data.transcode.can_manage = theaterQuality.transcode.can_manage;
          theaterQuality.transcode = data.transcode;
          const gens = data.renditions || [];
          const active = theaterQuality.current;
          theaterQuality.qualities = asyvMergeQualities(gens, data.transcode);
          renderTheaterTranscodeStrip();
          const pop = document.getElementById('theaterQualityPopover');
          if (pop && pop.classList.contains('show')) {
            pop.innerHTML = buildQualityPopoverHtml(theaterQuality.qualities, theaterQuality.transcode, active, 'theater');
          }
          if (!asyvIsWorking()) stopTranscodePolling();
        } catch (err) { /* keep the last honest state on a network hiccup */ }
      }, 4000);
    }

    function stopTranscodePolling() {
      if (transcodePollTimer) { clearInterval(transcodePollTimer); transcodePollTimer = null; }
    }

    // The master entry always stays; verified renditions replace the old list.
    function asyvMergeQualities(generations, transcode) {
      const master = theaterQuality.qualities.find(q => q.is_source) || { profile: 'source', label: 'Original file', is_source: 1 };
      if (!master.media_url && activeTheaterPost) master.media_url = activeTheaterPost.media_url;
      const list = [master];
      (generations || []).forEach(r => {
        if (r.is_source) {
          master.label = r.label || master.label;
          master.width = r.width; master.height = r.height;
          master.bitrate_kbps = r.bitrate_kbps; master.filesize_bytes = r.filesize_bytes;
          return;
        }
        if (!r.verified) return;
        list.push({
          profile: r.profile, label: r.label, width: r.width, height: r.height,
          bitrate_kbps: r.bitrate_kbps, filesize_bytes: r.filesize_bytes,
          media_url: r.media_url, rendition_id: r.id, is_source: 0
        });
      });
      return list;
    }

    async function requeueActiveProduction() {
      if (!activeTheaterPost) return;
      const fd = new FormData();
      fd.append('post_id', activeTheaterPost.id);
      const res = await fetch('api.php?action=transcode_retry', { method: 'POST', body: fd });
      const data = await res.json();
      alert(data.message || data.error || 'The server could not queue this production.');
      if (data.success) {
        hideQualityPopover('theater');
        const refreshed = await fetch(`api.php?action=get_post_details&id=${activeTheaterPost.id}`).then(r => r.json()).catch(() => null);
        if (refreshed && refreshed.post) populateTheater(refreshed.post, refreshed.related || [], refreshed);
      }
    }

    // ---------------------------------------------------------------------
    // Downloads: allowed only when the admin approved this viewer's request
    // ---------------------------------------------------------------------
    async function fetchDownloadAccess(force) {
      if (downloadAccessCache && !force) return downloadAccessCache;
      try {
        const res = await fetch('api.php?action=get_download_access');
        downloadAccessCache = await res.json();
      } catch (err) {
        downloadAccessCache = { allowed: false, status: 'unknown', reason: 'Download access could not be verified right now.' };
      }
      return downloadAccessCache;
    }

    async function theaterDownloadClick() {
      if (!activeTheaterPost) return;
      const q = theaterQuality.qualities.find(x => x.profile === theaterQuality.current) || theaterQuality.qualities[0];
      const renditionId = q && !q.is_source ? Number(q.rendition_id || 0) : 0;
      await downloadProduction(activeTheaterPost.id, renditionId, document.getElementById('theaterDownloadChip'), theaterQuality.download);
    }

    async function downloadProduction(postId, renditionId, btn, knownAccess) {
      let access = knownAccess;
      if (!access) access = await fetchAccessForPost(postId);
      if (!access || !access.allowed) {
        openDownloadAccessModal(access);
        return;
      }

      // Re-check the gate with the server before handing the URL to the browser:
      // a stale "approved" state in the page must never stream a file.
      const fresh = await fetchDownloadAccess(true);
      if (!fresh || !fresh.allowed) {
        openDownloadAccessModal(fresh);
        return;
      }

      const url = `api.php?action=download_post&post_id=${postId}` + (renditionId ? `&rendition_id=${renditionId}` : '');
      if (btn) btn.disabled = true;
      try {
        // Same-origin anchor + download attribute: the file streams to disk and
        // the page is never navigated away from.
        const a = document.createElement('a');
        a.href = url;
        a.download = '';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (err) {
        alert('The download could not be started.');
      } finally {
        setTimeout(() => { if (btn) btn.disabled = false; }, 2500);
      }
    }

    async function fetchAccessForPost(postId) {
      // Prefer the per-post payload (it carries the exact server reason), fall
      // back to the standalone endpoint when the post was never loaded fully.
      if (activeTheaterPost && Number(activeTheaterPost.id) === Number(postId) && theaterQuality.download) {
        return theaterQuality.download;
      }
      if (activePhotoPost && Number(activePhotoPost.id) === Number(postId) && activePhotoPost.download) {
        return activePhotoPost.download;
      }
      return await fetchDownloadAccess(true);
    }

    async function openDownloadAccessModal(access) {
      const statusBox = document.getElementById('dlAccessStatus');
      const form = document.getElementById('dlAccessForm');
      const explain = document.getElementById('dlAccessExplain');
      const signIn = document.getElementById('dlAccessSignIn');
      const st = access ? access.status : 'none';
      // A visitor who is not signed in cannot request access yet: the request is
      // tied to their account, so send them to sign in first instead of a form
      // the server would refuse.
      const signedOut = st === 'signed_out' || /sign in/i.test((access && access.reason) || '');

      statusBox.innerHTML = access && access.reason
        ? `<div class="asyv-note-box ${st === 'accepted' ? '' : 'warn'}">${escapeHtml(access.reason)}</div>`
        : '';
      explain.style.display = (st === 'none' && !signedOut) ? 'block' : 'none';
      signIn.style.display = signedOut ? 'block' : 'none';
      form.style.display = (signedOut || st === 'pending' || st === 'accepted' || st === 'admin') ? 'none' : 'block';

      if (st === 'pending' && access.request) {
        statusBox.innerHTML += `<div class="asyv-note-box">Requested on ${escapeHtml(String(access.request.requested_at || '').slice(0, 16))} as ${escapeHtml(access.request.subscriber_name || '')} (${escapeHtml(access.request.subscriber_email || '')}). You will be notified as soon as an administrator answers.</div>`;
      }
      document.getElementById('modalDownloadAccess').style.display = 'flex';
    }

    async function submitDownloadAccessRequest(e) {
      e.preventDefault();
      const btn = document.getElementById('dlAccessSubmit');
      const name = document.getElementById('dlAccessName').value.trim();
      const email = document.getElementById('dlAccessEmail').value.trim();
      if (!name || !email) { alert('Your name and email are both required so the admin can reply.'); return; }

      btn.disabled = true;
      btn.innerText = 'Sending...';
      try {
        const fd = new FormData();
        fd.append('name', name);
        fd.append('email', email);
        const res = await fetch('api.php?action=request_download_access', { method: 'POST', body: fd });
        const data = await res.json();
        if (data.success) {
          downloadAccessCache = { allowed: false, status: 'pending', reason: data.message, request: { subscriber_name: name, subscriber_email: email, requested_at: new Date().toISOString() } };
          document.getElementById('dlAccessForm').style.display = 'none';
          document.getElementById('dlAccessExplain').style.display = 'none';
          document.getElementById('dlAccessStatus').innerHTML = `<div class="asyv-note-box">${escapeHtml(data.message)}</div>`;
        } else {
          alert(data.error || 'The request could not be sent.');
        }
      } catch (err) {
        alert('The request could not be sent right now.');
      } finally {
        btn.disabled = false;
        btn.innerText = 'Send Request to Admin';
      }
    }

    // Shorts: the feed cache has no rendition rows, so ask the engine directly
    async function openShortsQuality(postId, btn) {
      const frame = btn.closest('.shorts-frame');
      if (!frame) return;
      const existing = frame.querySelector('.asyv-popover[data-shorts-pop]');
      if (existing) { existing.remove(); return; }
      document.querySelectorAll('.asyv-popover[data-shorts-pop]').forEach(p => p.remove());

      const pop = document.createElement('div');
      pop.className = 'asyv-popover show';
      pop.setAttribute('data-shorts-pop', postId);
      pop.style.position = 'absolute';
      pop.style.bottom = '176px';
      pop.innerHTML = '<div class="asyv-popover-title">Quality</div><div class="asyv-note-box">Checking generated versions...</div>';
      frame.appendChild(pop);

      try {
        const res = await fetch(`api.php?action=transcode_status&post_id=${postId}`);
        const data = await res.json();
        const gens = data.renditions || [];
        const feed = (shortsFeedCache || []).find(x => Number(x.id) === Number(postId)) || {};
        const masterUrl = (gens.find(g => g.is_source) || {}).media_url || feed.media_url ||
          (frame.querySelector('.shorts-feed-video') || {}).src || '';
        const list = [{ profile: 'source', label: 'Original file', is_source: 1, media_url: masterUrl }];
        const src = gens.find(g => g.is_source);
        if (src) list[0] = { profile: 'source', label: src.label, is_source: 1, media_url: masterUrl, width: src.width, height: src.height, bitrate_kbps: src.bitrate_kbps, filesize_bytes: src.filesize_bytes };
        gens.filter(g => g.verified && !g.is_source).forEach(g => list.push({
          profile: g.profile, label: g.label, width: g.width, height: g.height,
          bitrate_kbps: g.bitrate_kbps, filesize_bytes: g.filesize_bytes, media_url: g.media_url, rendition_id: g.id, is_source: 0
        }));
        const state = data.transcode || { has_job: false };
        state.can_manage = true;
        pop.innerHTML = buildQualityPopoverHtml(list, state, 'source', 'shorts')
          + `<div class="asyv-popover-title" style="padding-top: 10px;">Download</div>`
          + `<button type="button" class="asyv-quality-opt" onclick="downloadProduction(${postId}, 0, this)"><span>Download original</span></button>`
          + gens.filter(g => g.verified && !g.is_source).map(g =>
            `<button type="button" class="asyv-quality-opt" onclick="downloadProduction(${postId}, ${Number(g.id)}, this)"><span>Download ${escapeHtml(g.label)}</span></button>`).join('');

        // Wire the quality buttons to this specific short video element
        pop.querySelectorAll('.asyv-quality-opt').forEach(el => {
          const m = /chooseQuality\('([^']+)'\)/.exec(el.getAttribute('onclick') || '');
          if (!m) return;
          el.onclick = async () => {
            const video = frame.querySelector('.shorts-feed-video');
            let profile = m[1];
            if (profile === 'auto') profile = asyvAutoProfile(list);
            const q = list.find(x => x.profile === profile) || list[0];
            if (!video || !q || !q.media_url) return;
            const wasPlaying = !video.paused;
            const at = video.currentTime || 0;
            video.src = q.media_url;
            video.load();
            if (wasPlaying) { video.currentTime = at; video.play().catch(() => {}); }
            const lbl = document.getElementById(`shorts-quality-label-${postId}`);
            if (lbl) lbl.innerText = q.is_source ? 'Original' : asyvTierName(q.profile);
            pop.remove();
          };
        });
      } catch (err) {
        pop.innerHTML = '<div class="asyv-popover-title">Quality</div><div class="asyv-note-box warn">Quality information is unavailable right now.</div>';
      }
    }

    // Close any open quality popover when clicking elsewhere
    document.addEventListener('click', e => {
      if (!e.target.closest('.asyv-popover, .asyv-tool-chip')) {
        document.querySelectorAll('.asyv-popover.show').forEach(p => {
          if (p.hasAttribute('data-shorts-pop')) p.remove();
          else { p.classList.remove('show'); p.innerHTML = ''; }
        });
      }
    });

    // Esc closes an open quality popover first, and only then the dialog behind it
    window.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      const open = document.querySelector('.asyv-popover.show, .asyv-popover[data-shorts-pop]');
      if (!open) return;
      e.stopPropagation();
      hideQualityPopover();
    }, true);

    document.addEventListener('DOMContentLoaded', () => {
      loadFeed();
      loadNotifications();
      setInterval(updateGlobalUnreadBadge, 10000);

      // Autoplay the next related video when the current one ends (can be switched off)
      document.getElementById('theaterPlayerVideo').addEventListener('ended', () => {
        const t = document.getElementById('theaterAutoplayToggle');
        if (t && t.checked && theaterRelatedItems.length) switchTheaterVideo(theaterRelatedItems[0].id);
      });
      // Photo lightbox: Esc or click outside closes it
      document.addEventListener('keydown', e => { if (e.key === 'Escape') closePhotoLightbox(); });
      document.getElementById('photoLightboxModal').addEventListener('click', e => {
        if (e.target.id === 'photoLightboxModal') closePhotoLightbox();
      });
    });
    // ===== Notification popups (toasts) =====
    let lastNotifToastId = null;

    function showNotifToast(n) {
      let box = document.getElementById('notifToastStack');
      if (!box) {
        box = document.createElement('div');
        box.id = 'notifToastStack';
        document.body.appendChild(box);
      }
      const t = document.createElement('div');
      t.className = 'notif-toast';
      t.innerHTML = `
        <div class="notif-toast-icon"><svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg></div>
        <div class="notif-toast-body">
          <div class="notif-toast-title">${escapeHtml(n.title)}</div>
          <div class="notif-toast-msg">${escapeHtml(n.message)}</div>
        </div>
        <button class="notif-toast-close" aria-label="Close">✕</button>`;
      const remove = () => { t.classList.add('leaving'); setTimeout(() => t.remove(), 250); };
      t.querySelector('.notif-toast-close').addEventListener('click', e => { e.stopPropagation(); remove(); });
      t.addEventListener('click', () => {
        remove();
        const dd = document.getElementById('notificationsDropdown');
        if (dd && dd.style.display !== 'block') toggleNotificationsDropdown();
      });
      box.appendChild(t);
      setTimeout(remove, 7000);
    }

    async function pollNotificationPopups() {
      try {
        const res = await fetch('api.php?action=get_notifications');
        const data = await res.json();
        const notifs = data.notifications || [];
        const maxId = notifs.reduce((m, n) => Math.max(m, Number(n.id) || 0), 0);
        if (lastNotifToastId === null) { lastNotifToastId = maxId; return; }
        const fresh = notifs.filter(n => Number(n.id) > lastNotifToastId && !Number(n.is_read)).reverse();
        lastNotifToastId = Math.max(lastNotifToastId, maxId);
        fresh.slice(-3).forEach(showNotifToast);
        if (fresh.length) loadNotifications();
      } catch (err) {}
    }

    // ===== Live button vibrates while a stream is live =====
    async function checkLiveStatus() {
      try {
        const res = await fetch('api.php?action=get_live_streams');
        const data = await res.json();
        const isLive = (data.streams || []).length > 0;
        document.querySelectorAll('a[href="live.php"]').forEach(a => a.classList.toggle('live-vibrate', isLive));
      } catch (err) {}
    }

    // Clicking anywhere outside the bell, its list or a popup closes them immediately
    document.addEventListener('click', e => {
      if (e.target.closest('#notifBellButton, #notificationsDropdown, .notif-toast')) return;
      const dd = document.getElementById('notificationsDropdown');
      if (dd) dd.style.display = 'none';
      document.querySelectorAll('.notif-toast').forEach(t => t.remove());
    });

    document.addEventListener('DOMContentLoaded', () => {
      pollNotificationPopups();
      checkLiveStatus();
      setInterval(pollNotificationPopups, 10000);
      setInterval(checkLiveStatus, 15000);
    });
  </script>
  <script src="asyv_slideshow.js"></script>
</body>
</html>