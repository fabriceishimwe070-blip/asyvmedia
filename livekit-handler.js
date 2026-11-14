/**
 * ASYVMEDIA STUDIO — LiveKit Real-Time WebRTC Calling Client Engine
 * Technology: Pure Vanilla JavaScript (ES6+)
 * 
 * Features:
 * - 1-to-1 Member Voice & Video Calls over LiveKit Cloud WebRTC
 * - Real-time incoming call detection, sound alerts, and modal dialogs
 * - Hardware track capture, publishing, unpublishing and track stop cleanup
 * - Microphone mute/unmute, Camera enable/disable, Speaker mute/unmute
 * - Call timer duration tracking, status polling, and graceful disconnection
 * - Weak-connection resilience: auto-reconnect, adaptive video quality,
 *   audio packet-loss protection (dtx/red), and automatic degrade/restore
 */

/* ASYVMEDIA: shared inline SVG interface icons (keeps the call UI icon-based, no emojis) */
const ASYV_SVG = {
  warn:     '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  video:    '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m23 7-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>',
  phone:    '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  mic:      '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/></svg>',
  micOff:   '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v4"/><path d="M9 14a3 3 0 0 0 6 0v-1"/><path d="M19 10v2a7 7 0 0 1-.11 1.23"/><path d="M5 10v2a7 7 0 0 0 3.2 5.93"/><path d="M12 19v3"/><path d="M3 3l18 18"/></svg>',
  camera:   '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  camOff:   '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-2"/><path d="M3 10a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2v7"/><circle cx="12" cy="13" r="4"/><path d="M3 3l18 18"/></svg>',
  volume:   '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  volOff:   '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
};

let currentLiveKitRoom = null;
let currentActiveCall = null;
let pendingIncomingCall = null;
let isCallMicMuted = false;
let isCallCameraOff = false;
let isCallSpeakerMuted = false;
let callStartTime = null;
let callDurationInterval = null;
let callStatusPollInterval = null;
let ringAudioContext = null;
let ringInterval = null;

// --- Weak-connection handling state (added) ---
let currentVideoQualityTier = 'normal'; // 'normal' | 'low'

/**
 * Initiates an outgoing call to the active contact from chat
 */
async function startCallWithActiveUser(callType) {
  if (typeof activeChatOtherUser === 'undefined' || !activeChatOtherUser) {
    alert('Please select a member to call.');
    return;
  }
  const name = (typeof activeChatOtherUserName !== 'undefined' && activeChatOtherUserName) 
    ? activeChatOtherUserName 
    : 'Member';
  await initiateLiveKitCall(activeChatOtherUser, name, callType);
}

/**
 * Initiates an outgoing call to any specified member ID
 */
async function initiateLiveKitCall(receiverId, receiverName, callType = 'video') {
  try {
    const modal = document.getElementById('activeCallModal');
    if (!modal) return;
    modal.style.display = 'flex';

    const pNameEl = document.getElementById('activeCallPartnerName');
    if (pNameEl) pNameEl.innerText = receiverName;
    const pAvEl = document.getElementById('activeCallPartnerAvatar');
    if (pAvEl) pAvEl.src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200';
    const stEl = document.getElementById('activeCallStatusLabel');
    if (stEl) stEl.innerText = `Calling ${receiverName}... (${callType === 'video' ? 'Video' : 'Voice'})`;
    const tmEl = document.getElementById('activeCallTimer');
    if (tmEl) tmEl.innerText = 'Calling...';
    const vNameEl = document.getElementById('activeCallVoiceName');
    if (vNameEl) vNameEl.innerText = receiverName;
    const vDisp = document.getElementById('voiceCallDisplay');
    if (vDisp) vDisp.style.display = (callType === 'audio') ? 'flex' : 'none';
    const pip = document.getElementById('localPipContainer');
    if (pip) pip.style.display = 'none';

    const remoteContainer = document.getElementById('remoteVideoContainer');
    if (remoteContainer) {
      remoteContainer.querySelectorAll('video, audio').forEach(el => el.remove());
    }

    const fd = new FormData();
    fd.append('receiver_id', receiverId);
    fd.append('call_type', callType);

    const res = await fetch('api.php?action=initiate_call', { method: 'POST', body: fd });
    const data = await res.json();

    if (!data.success) {
      alert(data.error || 'Could not initiate call.');
      closeActiveCallModal();
      return;
    }

    currentActiveCall = data;
    if (data.receiver && data.receiver.avatar) {
      if (pAvEl) pAvEl.src = data.receiver.avatar;
      const vAvEl = document.getElementById('activeCallVoiceAvatar');
      if (vAvEl) vAvEl.src = data.receiver.avatar;
    }

    await connectToLiveKitRoom(data.livekit_url, data.token, callType, false);
    startCallStatusPolling(data.call_id);

  } catch (err) {
    console.error('Call initialization error:', err);
    alert('Failed to connect call: ' + (err.message || 'Unknown error'));
    closeActiveCallModal();
  }
}

/**
 * Connects to the LiveKit WebRTC Cloud server with an authenticated participant JWT token.
 * Configured to stay usable on weak/unstable connections: adaptive resolution, simulcast,
 * dynacast bandwidth saving, resilient audio (dtx/red), and a patient auto-reconnect policy.
 */
async function connectToLiveKitRoom(url, token, callType, isReceiver = false) {
  if (typeof window.LivekitClient === 'undefined') {
    throw new Error('LiveKit WebRTC client library is not loaded. Please verify your connection.');
  }

  await cleanupLiveKitRoom();
  currentVideoQualityTier = 'normal';

  const { VideoPresets } = window.LivekitClient;

  const room = new window.LivekitClient.Room({
    // Automatically matches sent resolution to what's actually needed/visible
    adaptiveStream: true,
    // Stops sending video layers nobody is subscribed to (saves bandwidth)
    dynacast: true,
    audioCaptureDefaults: {
      autoGainControl: true,
      echoCancellation: true,
      noiseSuppression: true,
    },
    // Start video at a moderate, bandwidth-friendly resolution rather than a heavy default
    videoCaptureDefaults: {
      resolution: VideoPresets.h360.resolution,
    },
    publishDefaults: {
      // Multiple quality layers so LiveKit can automatically fall back to a lower one
      simulcast: true,
      videoSimulcastLayers: [VideoPresets.h90, VideoPresets.h180, VideoPresets.h360],
      videoCodec: 'vp8',
      // Redundant + discontinuous audio encoding protects voice quality against packet loss
      dtx: true,
      red: true,
    },
    // Keep retrying with backoff instead of giving up quickly on a flaky network
    reconnectPolicy: {
      nextRetryDelayInMs: (context) => {
        if (context.retryCount > 10) return null; // stop after ~generous number of attempts
        return Math.min(1000 * Math.pow(1.5, context.retryCount), 10000);
      },
    },
  });
  currentLiveKitRoom = room;

  // Remote media track received
  room.on(window.LivekitClient.RoomEvent.TrackSubscribed, (track, publication, participant) => {
    if (track.kind === 'video') {
      const videoEl = track.attach();
      videoEl.style.width = '100%';
      videoEl.style.height = '100%';
      videoEl.style.objectFit = 'cover';
      const remoteBox = document.getElementById('remoteVideoContainer');
      if (remoteBox) {
        remoteBox.querySelectorAll('video').forEach(v => v.remove());
        remoteBox.appendChild(videoEl);
      }
      const vDisp = document.getElementById('voiceCallDisplay');
      if (vDisp) vDisp.style.display = 'none';
    } else if (track.kind === 'audio') {
      const audioEl = track.attach();
      audioEl.style.display = 'none';
      document.body.appendChild(audioEl);
    }
    const stEl = document.getElementById('activeCallStatusLabel');
    if (stEl) stEl.innerText = 'Connected • LiveKit HD';
  });

  room.on(window.LivekitClient.RoomEvent.TrackUnsubscribed, (track) => {
    track.detach().forEach(el => el.remove());
  });

  room.on(window.LivekitClient.RoomEvent.ParticipantDisconnected, (participant) => {
    const stEl = document.getElementById('activeCallStatusLabel');
    if (stEl) stEl.innerText = `${participant.name || 'Participant'} left the call.`;
    setTimeout(() => endActiveLiveKitCall(true), 1500);
  });

  // Connection is degrading/dropped but LiveKit is actively retrying — keep the call alive (added)
  room.on(window.LivekitClient.RoomEvent.Reconnecting, () => {
    const stEl = document.getElementById('activeCallStatusLabel');
    if (stEl) stEl.innerHTML = ASYV_SVG.warn + ' Weak connection — reconnecting...';
  });

  // Connection recovered after a reconnect attempt (added)
  room.on(window.LivekitClient.RoomEvent.Reconnected, () => {
    const stEl = document.getElementById('activeCallStatusLabel');
    if (stEl) stEl.innerText = 'Connected • LiveKit HD';
    restoreVideoQualityIfHealthy();
  });

  // Live network-quality signal — automatically trade resolution for stability (added)
  room.on(window.LivekitClient.RoomEvent.ConnectionQualityChanged, (quality, participant) => {
    if (!room.localParticipant || participant.sid !== room.localParticipant.sid) return;
    const { ConnectionQuality } = window.LivekitClient;
    const stEl = document.getElementById('activeCallStatusLabel');

    if (quality === ConnectionQuality.Poor) {
      if (stEl) stEl.innerHTML = ASYV_SVG.warn + ' Weak connection — lowering video quality to keep the call going';
      downgradeVideoForWeakConnection();
    } else if (quality === ConnectionQuality.Good || quality === ConnectionQuality.Excellent) {
      if (stEl && room.state === 'connected') stEl.innerText = 'Connected • LiveKit HD';
      restoreVideoQualityIfHealthy();
    }
  });

  // Only truly ends the call once LiveKit gives up reconnecting (not on a brief drop)
  room.on(window.LivekitClient.RoomEvent.Disconnected, () => {
    cleanupLiveKitRoom();
    closeActiveCallModal();
  });

  // Connect to LiveKit Cloud Server
  await room.connect(url, token);

  // Publish microphone audio
  await room.localParticipant.setMicrophoneEnabled(true);
  isCallMicMuted = false;
  updateMicButtonUI();

  // If video call, publish camera track
  if (callType === 'video') {
    try {
      await room.localParticipant.setCameraEnabled(true);
      isCallCameraOff = false;
      updateCamButtonUI();

      const pipBox = document.getElementById('localPipContainer');
      if (pipBox) {
        pipBox.innerHTML = '';
        const pubs = Array.from(room.localParticipant.videoTrackPublications.values());
        if (pubs.length > 0 && pubs[0].track) {
          const pipEl = pubs[0].track.attach();
          pipBox.appendChild(pipEl);
          pipBox.style.display = 'block';
        }
      }
    } catch (camErr) {
      console.warn('Camera access denied or unequipped:', camErr);
      const vDisp = document.getElementById('voiceCallDisplay');
      if (vDisp) vDisp.style.display = 'flex';
    }
  } else {
    isCallCameraOff = true;
    updateCamButtonUI();
    const vDisp = document.getElementById('voiceCallDisplay');
    if (vDisp) vDisp.style.display = 'flex';
    const pip = document.getElementById('localPipContainer');
    if (pip) pip.style.display = 'none';
  }
}

/**
 * Drops the outgoing camera resolution to a very light tier so the call keeps
 * streaming (even if blocky) instead of freezing or dropping on a weak network (added)
 */
async function downgradeVideoForWeakConnection() {
  if (!currentLiveKitRoom || !currentLiveKitRoom.localParticipant) return;
  if (isCallCameraOff) return;
  if (currentVideoQualityTier === 'low') return;
  try {
    const { VideoPresets } = window.LivekitClient;
    await currentLiveKitRoom.localParticipant.setCameraEnabled(true, {
      resolution: VideoPresets.h90.resolution,
    });
    currentVideoQualityTier = 'low';
  } catch (e) {
    console.warn('Could not downgrade video for weak connection:', e);
  }
}

/**
 * Restores the normal video resolution once the connection is reported
 * as good/excellent again (added)
 */
async function restoreVideoQualityIfHealthy() {
  if (!currentLiveKitRoom || !currentLiveKitRoom.localParticipant) return;
  if (isCallCameraOff) return;
  if (currentVideoQualityTier === 'normal') return;
  try {
    const { VideoPresets } = window.LivekitClient;
    await currentLiveKitRoom.localParticipant.setCameraEnabled(true, {
      resolution: VideoPresets.h360.resolution,
    });
    currentVideoQualityTier = 'normal';
  } catch (e) {
    console.warn('Could not restore video quality:', e);
  }
}

/**
 * Periodically polls for incoming ringing calls directed to current user
 */
async function checkIncomingLiveKitCalls() {
  if (currentLiveKitRoom || currentActiveCall) return;
  try {
    const res = await fetch('api.php?action=check_incoming_call');
    const data = await res.json();
    if (data.has_call && data.call) {
      if (!pendingIncomingCall || pendingIncomingCall.id !== data.call.id) {
        showIncomingCallUI(data.call);
      }
    } else {
      if (pendingIncomingCall) {
        hideIncomingCallUI();
      }
    }
  } catch (e) {}
}

/**
 * Displays incoming call notification overlay
 */
function showIncomingCallUI(call) {
  pendingIncomingCall = call;
  const av = document.getElementById('incomingCallerAvatar');
  if (av) av.src = call.caller_avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200';
  const nm = document.getElementById('incomingCallerName');
  if (nm) nm.innerText = call.caller_name || 'Member';

  const isVid = (call.call_type === 'video');
  const ic = document.getElementById('incomingCallTypeIcon');
  if (ic) ic.innerHTML = isVid ? ASYV_SVG.video : ASYV_SVG.phone;
  const lb = document.getElementById('incomingCallTypeLabel');
  if (lb) lb.innerText = isVid ? 'Incoming Video Call' : 'Incoming Voice Call';
  const ac = document.getElementById('incomingAcceptIcon');
  if (ac) ac.innerHTML = isVid ? ASYV_SVG.video : ASYV_SVG.phone;

  const modal = document.getElementById('incomingCallModal');
  if (modal) modal.style.display = 'flex';
  playIncomingRingSound();
}

/**
 * Hides incoming call notification overlay
 */
function hideIncomingCallUI() {
  pendingIncomingCall = null;
  const modal = document.getElementById('incomingCallModal');
  if (modal) modal.style.display = 'none';
  stopIncomingRingSound();
}

/**
 * User accepts the incoming call
 */
async function acceptCurrentIncomingCall() {
  if (!pendingIncomingCall) return;
  const call = pendingIncomingCall;
  hideIncomingCallUI();

  try {
    const modal = document.getElementById('activeCallModal');
    if (modal) modal.style.display = 'flex';
    const nm = document.getElementById('activeCallPartnerName');
    if (nm) nm.innerText = call.caller_name;
    const av = document.getElementById('activeCallPartnerAvatar');
    if (av) av.src = call.caller_avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200';
    const vnm = document.getElementById('activeCallVoiceName');
    if (vnm) vnm.innerText = call.caller_name;
    const vav = document.getElementById('activeCallVoiceAvatar');
    if (vav) vav.src = call.caller_avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200';
    const st = document.getElementById('activeCallStatusLabel');
    if (st) st.innerText = 'Connecting to LiveKit...';

    const fd = new FormData();
    fd.append('call_id', call.id);

    const res = await fetch('api.php?action=accept_call', { method: 'POST', body: fd });
    const data = await res.json();

    if (!data.success) {
      alert(data.error || 'Failed to accept call.');
      closeActiveCallModal();
      return;
    }

    currentActiveCall = data;
    await connectToLiveKitRoom(data.livekit_url, data.token, data.call_type, true);
    startCallDurationTimer();
    startCallStatusPolling(data.call_id);

  } catch (err) {
    console.error('Accept call error:', err);
    alert('Failed to connect call: ' + (err.message || 'Unknown error'));
    closeActiveCallModal();
  }
}

/**
 * User rejects/declines the incoming call
 */
async function rejectCurrentIncomingCall() {
  if (!pendingIncomingCall) return;
  const callId = pendingIncomingCall.id;
  hideIncomingCallUI();
  try {
    const fd = new FormData();
    fd.append('call_id', callId);
    await fetch('api.php?action=reject_call', { method: 'POST', body: fd });
  } catch (e) {}
}

/**
 * Starts call elapsed timer
 */
function startCallDurationTimer() {
  clearInterval(callDurationInterval);
  callStartTime = Date.now();
  const timerBadge = document.getElementById('activeCallTimer');
  callDurationInterval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - callStartTime) / 1000);
    const m = Math.floor(elapsed / 60);
    const s = elapsed % 60;
    if (timerBadge) {
      timerBadge.innerText = `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    }
  }, 1000);
}

/**
 * Periodically polls status of the active call to detect remote hangup
 */
function startCallStatusPolling(callId) {
  clearInterval(callStatusPollInterval);
  callStatusPollInterval = setInterval(async () => {
    if (!currentActiveCall || currentActiveCall.call_id != callId) {
      clearInterval(callStatusPollInterval);
      return;
    }
    try {
      const res = await fetch(`api.php?action=get_call_status&call_id=${callId}`);
      const data = await res.json();
      if (data.call) {
        const st = data.call.status;
        const stEl = document.getElementById('activeCallStatusLabel');
        if (st === 'rejected' || st === 'cancelled') {
          clearInterval(callStatusPollInterval);
          if (stEl) stEl.innerText = (st === 'rejected') ? 'Call declined.' : 'Call cancelled.';
          setTimeout(() => endActiveLiveKitCall(false), 1200);
        } else if (st === 'ended') {
          clearInterval(callStatusPollInterval);
          if (stEl) stEl.innerText = 'Call ended.';
          setTimeout(() => endActiveLiveKitCall(false), 1200);
        } else if (st === 'accepted') {
          if (!callStartTime) {
            startCallDurationTimer();
            if (stEl) stEl.innerText = 'Connected • LiveKit HD';
          }
        }
      }
    } catch (e) {}
  }, 2000);
}

/**
 * Ends active call, notifies server, disconnects and stops media tracks
 */
async function endActiveLiveKitCall(notifyServer = true) {
  clearInterval(callDurationInterval);
  clearInterval(callStatusPollInterval);
  callStartTime = null;

  if (notifyServer && currentActiveCall && currentActiveCall.call_id) {
    try {
      const fd = new FormData();
      fd.append('call_id', currentActiveCall.call_id);
      fetch('api.php?action=end_call', { method: 'POST', body: fd }).catch(() => {});
    } catch (e) {}
  }

  await cleanupLiveKitRoom();
  closeActiveCallModal();
}

/**
 * Strictly cleans up hardware capture tracks (camera & microphone)
 * ensuring device status lights turn off immediately
 */
async function cleanupLiveKitRoom() {
  if (currentLiveKitRoom) {
    try {
      if (currentLiveKitRoom.localParticipant) {
        currentLiveKitRoom.localParticipant.trackPublications.forEach(pub => {
          if (pub.track) {
            try {
              pub.track.stop();
              pub.track.detach().forEach(el => el.remove());
            } catch (te) {}
          }
        });
      }
      currentLiveKitRoom.disconnect();
    } catch (e) {}
    currentLiveKitRoom = null;
  }
  currentActiveCall = null;
  currentVideoQualityTier = 'normal';

  const remoteContainer = document.getElementById('remoteVideoContainer');
  if (remoteContainer) {
    remoteContainer.querySelectorAll('video, audio').forEach(el => el.remove());
  }
  const pipContainer = document.getElementById('localPipContainer');
  if (pipContainer) {
    pipContainer.innerHTML = '';
    pipContainer.style.display = 'none';
  }
}

function closeActiveCallModal() {
  const modal = document.getElementById('activeCallModal');
  if (modal) modal.style.display = 'none';
  const tm = document.getElementById('activeCallTimer');
  if (tm) tm.innerText = '00:00';
  const st = document.getElementById('activeCallStatusLabel');
  if (st) st.innerText = '';
}

/**
 * Mute / Unmute Local Microphone
 */
async function toggleCallMicrophone() {
  if (!currentLiveKitRoom || !currentLiveKitRoom.localParticipant) return;
  isCallMicMuted = !isCallMicMuted;
  await currentLiveKitRoom.localParticipant.setMicrophoneEnabled(!isCallMicMuted);
  updateMicButtonUI();
}

function updateMicButtonUI() {
  const btn = document.getElementById('callMicBtn');
  if (!btn) return;
  btn.classList.toggle('off', isCallMicMuted);
  btn.innerHTML = isCallMicMuted ? ASYV_SVG.micOff : ASYV_SVG.mic;
}

/**
 * Enable / Disable Local Camera
 */
async function toggleCallCamera() {
  if (!currentLiveKitRoom || !currentLiveKitRoom.localParticipant) return;
  isCallCameraOff = !isCallCameraOff;
  await currentLiveKitRoom.localParticipant.setCameraEnabled(!isCallCameraOff);
  updateCamButtonUI();

  const pipBox = document.getElementById('localPipContainer');
  if (isCallCameraOff) {
    if (pipBox) pipBox.style.display = 'none';
  } else {
    const pubs = Array.from(currentLiveKitRoom.localParticipant.videoTrackPublications.values());
    if (pubs.length > 0 && pubs[0].track) {
      if (pipBox) {
        pipBox.innerHTML = '';
        pipBox.appendChild(pubs[0].track.attach());
        pipBox.style.display = 'block';
      }
    }
  }
}

function updateCamButtonUI() {
  const btn = document.getElementById('callCamBtn');
  if (!btn) return;
  btn.classList.toggle('off', isCallCameraOff);
  btn.innerHTML = isCallCameraOff ? ASYV_SVG.camOff : ASYV_SVG.camera;
}

/**
 * Mute / Unmute Speaker Audio Output
 */
function toggleCallSpeaker() {
  isCallSpeakerMuted = !isCallSpeakerMuted;
  const btn = document.getElementById('callSpeakerBtn');
  if (btn) {
    btn.classList.toggle('off', isCallSpeakerMuted);
    btn.innerHTML = isCallSpeakerMuted ? ASYV_SVG.volOff : ASYV_SVG.volume;
  }
  document.querySelectorAll('audio').forEach(a => {
    a.muted = isCallSpeakerMuted;
  });
}

/**
 * Ringing sound synthesized with Web Audio API (zero external sound file needed)
 */
function playIncomingRingSound() {
  try {
    if (!ringAudioContext) {
      ringAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (ringAudioContext.state === 'suspended') {
      ringAudioContext.resume();
    }
    const chime = () => {
      if (!pendingIncomingCall || !ringAudioContext) return;
      const osc = ringAudioContext.createOscillator();
      const gain = ringAudioContext.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ringAudioContext.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ringAudioContext.currentTime + 0.25);
      gain.gain.setValueAtTime(0.12, ringAudioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ringAudioContext.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ringAudioContext.destination);
      osc.start();
      osc.stop(ringAudioContext.currentTime + 0.45);
    };
    chime();
    ringInterval = setInterval(chime, 2500);
  } catch (e) {}
}

function stopIncomingRingSound() {
  clearInterval(ringInterval);
  ringInterval = null;
}