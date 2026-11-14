/* ============================================================
   ASYVMEDIA — Slideshow Studio
   Local photo slideshow: multi-select, ordering, configurable
   interval, five transitions, background music and fullscreen.

   Self-contained on purpose. It reads nothing from the server,
   uploads nothing, and only touches elements carrying the
   asyvssl- prefix, so no existing ASYVMEDIA feature is affected.
   ============================================================ */
(function () {
  'use strict';

  var MAX_PHOTOS = 200;
  var ANIMATIONS = {
    fade:  { inCls: 'a-fade-in',  outCls: 'a-fade-out'  },
    wave:  { inCls: 'a-wave-in',  outCls: 'a-wave-out'  },
    up:    { inCls: 'a-up-in',    outCls: 'a-up-out'    },
    left:  { inCls: 'a-left-in',  outCls: 'a-left-out'  },
    zoom:  { inCls: 'a-zoom-in',  outCls: 'a-zoom-out'  }
  };
  var INTERVAL_CHOICES = { '2': 2000, '3': 3000, '5': 5000, '10': 10000, '15': 15000, '30': 30000 };

  var S = {
    photos: [],            // { key, file, url, name, broken }
    index: -1,
    status: 'idle',        // idle | playing | paused | finished
    intervalMs: 5000,
    animation: 'fade',
    loopSlides: true,
    cur: 'A',              // layer currently on screen
    seq: 0,                // transition token: a newer request invalidates older ones
    busy: false,
    settleTimer: null,
    timer: null,
    deadline: 0,
    remaining: 0,
    raf: null,
    dragFrom: null,
    set: null,               // { inWhich } while a transition is running
    barTimer: null,
    theater: false,
    seqCounter: 0,
    audioUrl: null
  };

  var REDUCED = false;
  try { REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { REDUCED = false; }

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined && html !== null) n.innerHTML = html;
    return n;
  }

  // ---------------------------------------------------------------- helpers
  function status(text, kind) {
    var box = $('asyvsslStatus');
    if (!box) return;
    box.className = 'asyvssl-status' + (kind ? ' ' + kind : '');
    box.innerHTML = '<span class="dot"></span><span>' + esc(text) + '</span>';
  }

  function esc(t) {
    var d = document.createElement('div');
    d.textContent = String(t === undefined || t === null ? '' : t);
    return d.innerHTML;
  }

  var hintTimer = null;
  function hint(text, ms) {
    var h = $('asyvsslHint');
    if (!h) return;
    h.textContent = text;
    h.classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { h.classList.remove('show'); }, ms || 4200);
  }

  function bytes(n) {
    if (!n && n !== 0) return '';
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function isImageFile(f) {
    if (f.type && f.type.indexOf('image/') === 0) return true;
    return /\.(jpe?g|png|webp|gif|bmp|avif|tiff?)$/i.test(f.name || '');
  }

  function isAudioFile(f) {
    if (f.type && f.type.indexOf('audio/') === 0) return true;
    return /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus)$/i.test(f.name || '');
  }

  // ------------------------------------------------------------ stage setup
  function layers() {
    return {
      a: $('asyvsslLayerA'),
      b: $('asyvsslLayerB'),
      stage: $('asyvsslStage')
    };
  }

  function imgOf(which) {
    var L = which === 'A' ? $('asyvsslLayerA') : $('asyvsslLayerB');
    return L ? L.querySelector('img') : null;
  }

  // ------------------------------------------------------------ photo list
  function addFiles(fileList, replace) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;

    if (replace) clearAll(true);

    var room = MAX_PHOTOS - S.photos.length;
    if (room <= 0) {
      hint('The list is already at its limit of ' + MAX_PHOTOS + ' photos.', 5000);
      return;
    }

    var accepted = 0, skippedType = 0, skippedRoom = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!isImageFile(f)) { skippedType++; continue; }
      if (accepted >= room) { skippedRoom++; continue; }
      var entry = {
        key: 'p' + (++S.seqCounter),
        file: f,
        name: f.name || 'photo',
        size: f.size || 0,
        url: URL.createObjectURL(f),
        broken: false
      };
      S.photos.push(entry);
      accepted++;
    }

    renderThumbs();
    syncChrome();

    // First photo appears without an animation; later additions keep the
    // viewer on the photo they were looking at.
    if (S.index < 0 && S.photos.length) showPhoto(0, false);

    var msg = accepted + ' photo' + (accepted === 1 ? '' : 's') + ' added — ' + S.photos.length + ' in the list';
    if (skippedType) msg += ', ' + skippedType + ' unsupported file' + (skippedType === 1 ? '' : 's') + ' skipped';
    if (skippedRoom) msg += ', ' + skippedRoom + ' could not fit (limit ' + MAX_PHOTOS + ')';
    status(msg, 'idle');
  }

  function removePhoto(i) {
    if (i < 0 || i >= S.photos.length) return;
    var wasCurrent = (i === S.index);
    var entry = S.photos[i];

    revoke(entry);
    S.photos.splice(i, 1);

    if (!S.photos.length) {
      S.index = -1;
      resetStage();
      pause(true);
      S.status = 'idle';
      renderThumbs();
      syncChrome();
      status('Selection cleared — nothing to play.', 'idle');
      return;
    }

    // Never leave an invalid index behind.
    if (wasCurrent) {
      S.index = Math.min(i, S.photos.length - 1);
      showPhoto(S.index, false);
    } else if (i < S.index) {
      S.index--;
    }

    renderThumbs();
    syncChrome();
    status('Removed "' + entry.name + '" — ' + S.photos.length + ' photo' + (S.photos.length === 1 ? '' : 's') + ' left.', 'idle');
  }

  function clearAll(silent) {
    for (var i = 0; i < S.photos.length; i++) revoke(S.photos[i]);
    S.photos = [];
    S.index = -1;
    pause(true);
    S.status = 'idle';
    resetStage();
    renderThumbs();
    syncChrome();
    if (!silent) status('Selection cleared.', 'idle');
  }

  function revoke(entry) {
    if (entry && entry.url) { try { URL.revokeObjectURL(entry.url); } catch (e) {} }
  }

  function movePhoto(from, to) {
    if (from === to || from < 0 || to < 0 || from >= S.photos.length || to >= S.photos.length) return;
    var currentUrl = S.photos[S.index] ? S.photos[S.index].url : null;
    var moved = S.photos.splice(from, 1)[0];
    S.photos.splice(to, 0, moved);
    // Keep the viewer on the same photo after the reorder.
    if (currentUrl) {
      for (var i = 0; i < S.photos.length; i++) {
        if (S.photos[i].url === currentUrl) { S.index = i; break; }
      }
    }
    renderThumbs();
    syncChrome();
  }

  // ------------------------------------------------------------ thumbnails
  function renderThumbs() {
    var box = $('asyvsslThumbs');
    if (!box) return;
    box.innerHTML = '';

    S.photos.forEach(function (p, i) {
      var t = el('div', 'asyvssl-thumb' + (i === S.index ? ' is-active' : '') + (p.broken ? ' is-broken' : ''));
      t.draggable = true;
      t.setAttribute('data-i', i);
      t.title = p.name + (p.size ? ' (' + bytes(p.size) + ')' : '');

      var img = el('img');
      img.src = p.url;
      img.alt = '';
      img.addEventListener('error', function () { p.broken = true; t.style.opacity = '.35'; });
      t.appendChild(img);

      t.appendChild(el('span', 't-num', String(i + 1)));

      var x = el('button', 't-x', '&#10005;');
      x.type = 'button';
      x.title = 'Remove this photo';
      x.addEventListener('click', function (e) { e.stopPropagation(); removePhoto(i); });
      t.appendChild(x);

      var mv = el('div', 't-move');
      var left = el('button', '', '&#8249;');
      left.type = 'button'; left.title = 'Move earlier'; left.disabled = (i === 0);
      left.addEventListener('click', function (e) { e.stopPropagation(); movePhoto(i, i - 1); });
      var right = el('button', '', '&#8250;');
      right.type = 'button'; right.title = 'Move later'; right.disabled = (i === S.photos.length - 1);
      right.addEventListener('click', function (e) { e.stopPropagation(); movePhoto(i, i + 1); });
      mv.appendChild(left); mv.appendChild(right);
      t.appendChild(mv);

      t.addEventListener('click', function () {
        S.remaining = 0;
        showPhoto(i, true);
      });

      // drag-and-drop reordering
      t.addEventListener('dragstart', function (e) {
        S.dragFrom = i;
        try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); } catch (err) {}
        t.style.opacity = '.5';
      });
      t.addEventListener('dragend', function () { t.style.opacity = ''; S.dragFrom = null; });
      t.addEventListener('dragover', function (e) { e.preventDefault(); t.classList.add('is-dragover'); });
      t.addEventListener('dragleave', function () { t.classList.remove('is-dragover'); });
      t.addEventListener('drop', function (e) {
        e.preventDefault();
        e.stopPropagation();
        t.classList.remove('is-dragover');
        var dt = e.dataTransfer;
        // Pictures dropped from the operating system are a new selection,
        // never a reorder: only an internal drag has a pending source index.
        if (dt && dt.files && dt.files.length) { addFiles(dt.files, false); return; }
        if (S.dragFrom === null || S.dragFrom === undefined) return;
        movePhoto(S.dragFrom, i);
      });

      box.appendChild(t);
    });

    var c = $('asyvsslCount');
    if (c) c.textContent = S.photos.length + (S.photos.length === 1 ? ' photo' : ' photos');
  }

  // ----------------------------------------------------------- presentation
  function resetStage() {
    var L = layers();
    ['A', 'B'].forEach(function (w) {
      var layer = w === 'A' ? L.a : L.b;
      if (!layer) return;
      layer.className = 'asyvssl-layer';
      layer.style.zIndex = w === 'A' ? 2 : 1;
      var im = layer.querySelector('img');
      if (im) im.removeAttribute('src');
    });
    S.cur = 'A';
    S.busy = false;
    S.set = null;
    S.seq++;
    clearTimeout(S.settleTimer);
    var empty = $('asyvsslEmpty');
    if (empty) empty.style.display = 'flex';
    updateChrome();
  }

  function markBroken(entry) {
    if (entry) entry.broken = true;
    renderThumbs();
  }

  function showPhoto(i, animate) {
    if (!S.photos.length) { resetStage(); return; }

    var L = layers();
    if (!L.a || !L.b) return;

    i = Math.max(0, Math.min(S.photos.length - 1, i));
    var entry = S.photos[i];
    var inWhich = S.cur === 'A' ? 'B' : 'A';
    var inLayer = inWhich === 'A' ? L.a : L.b;
    var outLayer = inWhich === 'A' ? L.b : L.a;
    var token = ++S.seq;

    if (entry.broken) {
      hint('"' + entry.name + '" cannot be read by the browser.', 4000);
      return;
    }

    var img = inLayer.querySelector('img');
    if (!img) return;

    var emptyBox = $('asyvsslEmpty');
    if (emptyBox) emptyBox.style.display = 'none';

    // Decode before revealing, so a transition never shows a blank frame.
    img.src = entry.url;
    var ready;
    if (img.decode) ready = img.decode().catch(function () { return 'failed'; });
    else ready = new Promise(function (res) {
      img.onload = function () { res(); };
      img.onerror = function () { res('failed'); };
    });

    ready.then(function (bad) {
      if (token !== S.seq) return;                 // superseded by a newer click
      if (bad === 'failed') {
        markBroken(entry);
        hint('"' + entry.name + '" could not be displayed — skipping it.', 4500);
        var nxt = i + 1;
        if (nxt >= S.photos.length) {
          if (S.status === 'playing') finishShow();
          return;
        }
        showPhoto(nxt, false);
        return;
      }

      S.index = i;

      if (!animate || REDUCED) {
        settle(inLayer, outLayer, inWhich);
        updateChrome();
        if (S.status === 'playing') scheduleNext(S.remaining || S.intervalMs);
        return;
      }

      var kind = ANIMATIONS[S.animation] ? S.animation : 'fade';
      var dur = transitionMs();
      L.stage.style.setProperty('--asyvssl-dur', dur + 'ms');

      S.busy = true;
      S.set = { inWhich: inWhich, index: i };
      outLayer.className = 'asyvssl-layer is-top ' + ANIMATIONS[kind].outCls;
      inLayer.className = 'asyvssl-layer is-top ' + ANIMATIONS[kind].inCls;
      // the incoming layer must sit above the outgoing one
      inLayer.style.zIndex = 4;
      outLayer.style.zIndex = 3;

      var finished = false;
      var done = function () {
        if (finished || token !== S.seq) return;
        finished = true;
        clearTimeout(S.settleTimer);
        settle(inLayer, outLayer, inWhich);
        updateChrome();
        if (S.status === 'playing') scheduleNext(nextDwellMs());
      };
      inLayer.addEventListener('animationend', done, { once: true });
      S.settleTimer = setTimeout(done, dur + 200);   // safety net: never hang
      updateChrome();
    });
  }

  function settle(inLayer, outLayer, inWhich) {
    inLayer.className = 'asyvssl-layer is-shown is-top';
    inLayer.style.zIndex = 2;
    outLayer.className = 'asyvssl-layer';
    outLayer.style.zIndex = 1;
    S.cur = inWhich;
    S.busy = false;
    S.set = null;
  }

  // Pause has to stop the picture as well as the clock. A wipe that was still
  // running is landed on its target frame instead of drifting on behind the
  // paused controls.
  function freezeTransition() {
    if (!S.busy || !S.set) return;
    var L = layers();
    var inWhich = S.set.inWhich;
    var inLayer = inWhich === 'A' ? L.a : L.b;
    var outLayer = inWhich === 'A' ? L.b : L.a;
    S.seq++;                        // the pending hand-off must not fire now
    clearTimeout(S.settleTimer);
    S.index = S.set.index;
    if (inLayer && outLayer) settle(inLayer, outLayer, inWhich);
    else { S.busy = false; S.set = null; }
    updateChrome();
  }

  function transitionMs() {
    // Keep the wipe short enough to leave real dwell time on every photo.
    return Math.max(320, Math.min(1000, Math.round(S.intervalMs * 0.3)));
  }

  function nextDwellMs() {
    // The interval counts from the moment a photo starts appearing, so the
    // wipe overlaps the dwell instead of stretching the cadence.
    return Math.max(400, S.intervalMs - transitionMs());
  }

  // ------------------------------------------------------------- playback
  function play() {
    if (!S.photos.length) { hint('Select photos first.', 2600); return; }

    // Pressing Play after "Stop on the last photo" replays from the beginning.
    if (S.status === 'finished') {
      S.index = 0;
      S.remaining = 0;
      showPhoto(0, false);
    } else if (S.index < 0) {
      S.index = 0;
    }

    // Resuming a pause keeps the time this photo had already been on screen,
    // so the frame is never restarted from zero.
    var resuming = S.status === 'paused' && S.remaining > 0;
    var resumeMs = S.remaining;

    S.status = 'playing';
    syncChrome();
    ensureAudio();

    if (S.photos.length === 1) {
      // One photo cannot advance: hold the frame and keep the music going.
      clearTimeout(S.timer);
      S.remaining = 0;
      stopProgress();
      showPhoto(0, false);
      status('Holding the only photo — background music keeps playing.', 'playing');
      return;
    }

    if (resuming) {
      status('Resumed on photo ' + (S.index + 1) + ' of ' + S.photos.length + '.', 'playing');
      if (!S.busy) scheduleNext(resumeMs);
      return;
    }

    S.remaining = 0;
    status('Playing ' + S.photos.length + ' photos, ' + secondsLabel() + ' each, ' + nameLabel(S.animation) + ' transition.', 'playing');
    if (!S.busy) scheduleNext(S.intervalMs);
  }

  function pause(silent) {
    clearTimeout(S.timer);
    S.timer = null;
    freezeTransition();
    S.remaining = S.deadline ? Math.max(0, S.deadline - performance.now()) : 0;
    S.deadline = 0;
    stopProgress();
    pauseAudio();
    if (S.status === 'playing') S.status = 'paused';
    syncChrome();
    if (!silent && S.status === 'paused' && S.photos.length) {
      status('Paused on photo ' + (S.index + 1) + ' of ' + S.photos.length + '.', 'paused');
    }
  }

  function toggle() {
    if (S.status === 'playing') pause();
    else play();
  }

  function next(manual) {
    if (!S.photos.length) return;
    S.remaining = 0;
    var nxt = S.index + 1;
    if (nxt >= S.photos.length) {
      if (S.loopSlides) nxt = 0;
      else if (manual) { finishShow(); hint('That is the last photo. Switch On finish to "Loop" to keep going.', 4200); return; }
      else { finishShow(); return; }
    }
    showPhoto(nxt, true);
  }

  function prev() {
    if (!S.photos.length) return;
    S.remaining = 0;
    var p = S.index - 1;
    if (p < 0) p = S.loopSlides ? S.photos.length - 1 : 0;
    showPhoto(p, true);
  }

  function scheduleNext(ms) {
    clearTimeout(S.timer);
    if (S.status !== 'playing' || S.photos.length < 2) { stopProgress(); return; }
    ms = Math.max(400, ms || S.intervalMs);
    S.deadline = performance.now() + ms;
    S.timer = setTimeout(function () { advance(); }, ms);
    startProgress(ms);
  }

  function advance() {
    if (S.status !== 'playing') return;
    if (S.index >= S.photos.length - 1) {
      if (!S.loopSlides) { finishShow(); return; }
      showPhoto(0, true);
      return;
    }
    showPhoto(S.index + 1, true);
  }

  function finishShow() {
    S.status = 'finished';
    S.deadline = 0;
    clearTimeout(S.timer);
    S.timer = null;
    stopProgress();
    // Playback mode decides the music: a looping track carries on, otherwise
    // the audio stops together with the slideshow.
    var aud = $('asyvsslAudio');
    if (aud && !aud.loop && !aud.paused) { try { aud.pause(); } catch (e) {} }
    syncChrome();
    status('Finished — last of ' + S.photos.length + ' photo' + (S.photos.length === 1 ? '' : 's') + '. Press Play to start again.', 'idle');
  }

  function stopProgress() {
    if (S.raf) { cancelAnimationFrame(S.raf); S.raf = null; }
    var f = $('asyvsslFill');
    if (f) f.style.width = '0%';
  }

  function startProgress(ms) {
    var f = $('asyvsslFill');
    if (!f) return;
    if (S.raf) cancelAnimationFrame(S.raf);
    var tick = function () {
      if (S.status !== 'playing') { S.raf = null; return; }
      var left = S.deadline - performance.now();
      var pct = Math.max(0, Math.min(100, (1 - left / ms) * 100));
      f.style.width = pct.toFixed(1) + '%';
      S.raf = requestAnimationFrame(tick);
    };
    S.raf = requestAnimationFrame(tick);
  }

  function secondsLabel() {
    if (S.intervalMs % 1000 === 0) return (S.intervalMs / 1000) + 's';
    return (S.intervalMs / 1000).toFixed(1) + 's';
  }

  // ------------------------------------------------------------ audio deck
  function ensureAudio() {
    var aud = $('asyvsslAudio');
    if (!aud || !S.audioUrl) return;
    if (aud.paused) {
      var p = aud.play();
      if (p && p.catch) p.catch(function () { hint('The browser needs another press of Play before it allows sound.', 4200); });
    }
  }

  function pauseAudio() {
    var aud = $('asyvsslAudio');
    if (aud && !aud.paused) { try { aud.pause(); } catch (e) {} }
  }

  function stopAudio() {
    var aud = $('asyvsslAudio');
    if (!aud) return;
    try { aud.pause(); aud.currentTime = 0; } catch (e) {}
    status('Music stopped.', S.status === 'playing' ? 'playing' : 'idle');
  }

  function pickAudio(file) {
    var aud = $('asyvsslAudio');
    if (!aud) return;
    if (!file) return;
    if (!isAudioFile(file)) { hint('That file is not an audio format the browser understands.', 4200); return; }

    if (S.audioUrl) { try { URL.revokeObjectURL(S.audioUrl); } catch (e) {} }
    S.audioUrl = URL.createObjectURL(file);
    aud.loop = $('asyvsslLoopMusic').checked;
    aud.volume = (Number($('asyvsslVolume').value) || 0) / 100;
    aud.src = S.audioUrl;

    var name = $('asyvsslAudioName');
    if (name) name.textContent = file.name + (file.size ? '  ·  ' + bytes(file.size) : '');

    if (S.status === 'playing') {
      var p = aud.play();
      if (p && p.catch) p.catch(function () {});
    }
    status('Music ready: ' + file.name + '. It will follow Play and Pause.', 'idle');
  }

  // ------------------------------------------------------------- fullscreen
  function fsElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function toggleFullscreen() {
    var stage = $('asyvsslStage');
    if (!stage) return;
    if (fsElement() === stage || S.theater) { exitFullscreen(); return; }
    enterFullscreen();
  }

  function enterFullscreen() {
    var stage = $('asyvsslStage');
    var api = stage.requestFullscreen || stage.webkitRequestFullscreen || stage.msRequestFullscreen;
    if (api) {
      var res;
      try { res = api.call(stage); } catch (e) { res = null; }
      if (res && res.then) {
        res.then(function () { onFsChange(); }).catch(function () { theater(true); });
      } else {
        // Older WebKit returns nothing; give the event a moment.
        setTimeout(function () { if (fsElement() !== stage) theater(true); else onFsChange(); }, 180);
      }
    } else {
      theater(true);
    }
    revealBar();
  }

  function exitFullscreen() {
    if (S.theater) { theater(false); return; }
    var out = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
    if (out && fsElement()) {
      var res;
      try { res = out.call(document); } catch (e) { res = null; }
      if (res && res.then) res.catch(function () { theater(false); });
    } else {
      theater(false);
    }
    onFsChange();
  }

  function theater(on) {
    var stage = $('asyvsslStage');
    if (!stage) return;
    S.theater = !!on;
    stage.classList.toggle('is-theater', S.theater);
    if (S.theater) {
      hint('Full-screen is not available here, so the studio is enlarged instead.', 5000);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    onFsChange();
  }

  function isFs() { return fsElement() === $('asyvsslStage') || S.theater; }

  function onFsChange() {
    var stage = $('asyvsslStage');
    if (!stage) return;
    var on = isFs();
    stage.classList.toggle('is-fs', on);
    var btn = $('asyvsslFsBtn');
    if (btn) {
      btn.innerHTML = on
        ? '<svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></svg><span>Exit Fullscreen</span>'
        : '<svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg><span>Fullscreen</span>';
      btn.title = on ? 'Exit full screen (Esc)' : 'Play in full screen (F)';
    }
    if (on) revealBar(); else stage.classList.remove('bar-hidden');
  }

  function revealBar() {
    var stage = $('asyvsslStage');
    if (!stage) return;
    stage.classList.remove('bar-hidden');
    clearTimeout(S.barTimer);
    if (!isFs()) return;
    S.barTimer = setTimeout(function () {
      if (isFs() && S.status === 'playing') stage.classList.add('bar-hidden');
    }, 2800);
  }

  // --------------------------------------------------------------- chrome
  function updateChrome() {
    var c = $('asyvsslCounter');
    if (c) c.textContent = S.photos.length ? ('Photo ' + (S.index + 1) + ' of ' + S.photos.length) : 'No photos yet';
    var f = $('asyvsslFileName');
    if (f) f.textContent = (S.index >= 0 && S.photos[S.index]) ? S.photos[S.index].name : 'No photo selected';
    if (S.index >= 0) {
      var act = $('asyvsslThumbs') ? $('asyvsslThumbs').querySelector('.asyvssl-thumb.is-active') : null;
      if (act) act.classList.remove('is-active');
      var now = $('asyvsslThumbs') ? $('asyvsslThumbs').querySelector('.asyvssl-thumb[data-i="' + S.index + '"]') : null;
      if (now) now.classList.add('is-active');
    }
  }

  function syncChrome() {
    var playing = S.status === 'playing';
    var hasPhotos = S.photos.length > 0;
    var playBtn = $('asyvsslPlayBtn');
    if (playBtn) {
      playBtn.innerHTML = playing
        ? '<svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg><span>Pause</span>'
        : '<svg class="asyv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg><span>Play</span>';
      playBtn.classList.toggle('is-main', true);
      playBtn.disabled = !hasPhotos;
      playBtn.title = playing ? 'Pause the slideshow (Space)' : 'Play the slideshow (Space)';
    }
    ['asyvsslPrevBtn', 'asyvsslNextBtn'].forEach(function (id) {
      var b = $(id);
      if (b) b.disabled = !hasPhotos;
    });
    var fs = $('asyvsslFsBtn');
    if (fs) fs.disabled = !hasPhotos;
    var clear = $('asyvsslClearBtn');
    if (clear) clear.disabled = !hasPhotos;
    updateChrome();
  }

  // ------------------------------------------------------------------ open
  function open() {
    var m = $('asyvsslModal');
    if (!m) return;
    m.style.display = 'flex';
    onFsChange();
    syncChrome();
    if (!S.photos.length) status('Select photos from your device to build the sequence.', 'idle');
  }

  function close() {
    var m = $('asyvsslModal');
    if (!m) return;
    if (isFs()) exitFullscreen();
    pause(true);
    clearTimeout(S.settleTimer);
    clearTimeout(S.barTimer);
    stopAudio();
    // Free every blob the browser is holding for this session.
    for (var i = 0; i < S.photos.length; i++) revoke(S.photos[i]);
    S.photos = [];
    S.index = -1;
    S.status = 'idle';
    S.remaining = 0;
    if (S.audioUrl) { try { URL.revokeObjectURL(S.audioUrl); } catch (e) {} S.audioUrl = null; }
    var aud = $('asyvsslAudio');
    if (aud) aud.removeAttribute('src');
    var name = $('asyvsslAudioName');
    if (name) name.textContent = 'No music selected';
    resetStage();
    renderThumbs();
    syncChrome();
    m.style.display = 'none';
  }

  // ------------------------------------------------------------ settings UI
  function applyInterval() {
    var sel = $('asyvsslInterval');
    if (!sel) return;
    var ms;
    if (sel.value === 'custom') {
      var n = Number(($('asyvsslCustomSec') || {}).value);
      if (!n || n < 1) { hint('Type a custom interval of at least 1 second.', 3200); return; }
      ms = Math.min(600, Math.max(1, n)) * 1000;
    } else {
      ms = INTERVAL_CHOICES[sel.value] || 5000;
    }
    S.intervalMs = ms;
    var lbl = $('asyvsslIntervalEcho');
    if (lbl) lbl.textContent = secondsLabel();

    // Applied mid-playback: the new dwell time starts counting now.
    if (S.status === 'playing' && !S.busy && S.photos.length > 1) {
      S.remaining = 0;
      scheduleNext(ms);
    }
    if (S.photos.length || S.status === 'playing') {
      status('Every photo now shows for ' + secondsLabel() + '.', S.status === 'playing' ? 'playing' : 'idle');
    }
  }

  function applyAnimation(name) {
    if (!ANIMATIONS[name]) return;
    S.animation = name;
    document.querySelectorAll('.asyvssl-anim').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-anim') === name);
      b.setAttribute('aria-pressed', b.getAttribute('data-anim') === name ? 'true' : 'false');
    });
    var L = layers();
    if (L.stage) L.stage.style.setProperty('--asyvssl-dur', transitionMs() + 'ms');
    // The running timer is untouched on purpose: switching effects must
    // never restart or duplicate the slideshow clock.
    if (S.photos.length || S.status === 'playing') {
      status('Transition set to ' + nameLabel(name) + '.', S.status === 'playing' ? 'playing' : 'idle');
    }
  }

  function nameLabel(n) {
    return { fade: 'Fade', wave: 'Wave', up: 'Slide Up', left: 'Slide Left', zoom: 'Zoom' }[n] || n;
  }

  function applyFinishMode() {
    var sel = $('asyvsslFinishMode');
    S.loopSlides = !sel || sel.value !== 'stop';
  }

  // ------------------------------------------------------------------ init
  function init() {
    if (!$('asyvsslModal')) return;

    var primary = $('asyvsslPickPrimary');
    var append = $('asyvsslPickAppend');
    var audioIn = $('asyvsslPickAudio');

    if ($('asyvsslSelectBtn')) $('asyvsslSelectBtn').addEventListener('click', function () { primary.value = ''; primary.click(); });
    if ($('asyvsslAddBtn')) $('asyvsslAddBtn').addEventListener('click', function () { append.value = ''; append.click(); });
    if ($('asyvsslClearBtn')) $('asyvsslClearBtn').addEventListener('click', function () { clearAll(false); });
    if ($('asyvsslMusicBtn')) $('asyvsslMusicBtn').addEventListener('click', function () { audioIn.value = ''; audioIn.click(); });

    if (primary) primary.addEventListener('change', function () { addFiles(primary.files, true); });
    if (append) append.addEventListener('change', function () { addFiles(append.files, false); });
    if (audioIn) audioIn.addEventListener('change', function () { pickAudio(audioIn.files && audioIn.files[0]); });

    // allow dropping images straight onto the stage
    var stage = $('asyvsslStage');
    if (stage) {
      stage.addEventListener('dragover', function (e) {
        if (e.dataTransfer && e.dataTransfer.types && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') !== -1) {
          e.preventDefault();
          stage.classList.add('is-dragover');
        }
      });
      stage.addEventListener('dragleave', function () { stage.classList.remove('is-dragover'); });
      stage.addEventListener('drop', function (e) {
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
          e.preventDefault();
          stage.classList.remove('is-dragover');
          addFiles(e.dataTransfer.files, false);
        }
      });
      stage.addEventListener('mousemove', revealBar);
    }

    if ($('asyvsslPlayBtn')) $('asyvsslPlayBtn').addEventListener('click', toggle);
    if ($('asyvsslPrevBtn')) $('asyvsslPrevBtn').addEventListener('click', function () { prev(); });
    if ($('asyvsslNextBtn')) $('asyvsslNextBtn').addEventListener('click', function () { next(true); });
    if ($('asyvsslFsBtn')) $('asyvsslFsBtn').addEventListener('click', toggleFullscreen);
    if ($('asyvsslStopMusicBtn')) $('asyvsslStopMusicBtn').addEventListener('click', stopAudio);

    if ($('asyvsslInterval')) $('asyvsslInterval').addEventListener('change', applyInterval);
    if ($('asyvsslCustomSec')) $('asyvsslCustomSec').addEventListener('change', function () {
      var sel = $('asyvsslInterval');
      if (sel) sel.value = 'custom';      // typing a number always means custom
      applyInterval();
    });
    if ($('asyvsslFinishMode')) $('asyvsslFinishMode').addEventListener('change', applyFinishMode);
    if ($('asyvsslVolume')) $('asyvsslVolume').addEventListener('input', function () {
      var aud = $('asyvsslAudio');
      if (aud) aud.volume = Number($('asyvsslVolume').value) / 100;
      var echo = $('asyvsslVolEcho');
      if (echo) echo.textContent = $('asyvsslVolume').value + '%';
    });
    if ($('asyvsslLoopMusic')) $('asyvsslLoopMusic').addEventListener('change', function () {
      var aud = $('asyvsslAudio');
      if (aud) aud.loop = $('asyvsslLoopMusic').checked;
    });

    document.querySelectorAll('.asyvssl-anim').forEach(function (b) {
      b.addEventListener('click', function () { applyAnimation(b.getAttribute('data-anim')); });
    });

    var aud = $('asyvsslAudio');
    if (aud) {
      aud.addEventListener('error', function () {
        if (!aud.getAttribute('src')) return;
        hint('This browser cannot play that audio file — the slideshow keeps running.', 5200);
        status('Background music could not be played; the slideshow is unaffected.', 'error');
      });
      aud.addEventListener('ended', function () {
        if (!aud.loop) hint('The track finished — the slideshow keeps running.', 4000);
      });
    }

    document.addEventListener('fullscreenchange', function () { onFsChange(); if (!isFs()) S.theater = false; });
    document.addEventListener('webkitfullscreenchange', function () { onFsChange(); if (!isFs()) S.theater = false; });

    // click the backdrop to close, like the other dialogs of the app
    var modal = $('asyvsslModal');
    if (modal) modal.addEventListener('click', function (e) { if (e.target === modal) close(); });

    // keyboard: Space plays/pauses, arrows navigate, F toggles full screen
    document.addEventListener('keydown', function (e) {
      if (modal.style.display === 'none') return;
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) {
        if (e.key === 'Escape') { /* let the field behave normally */ } else return;
      }
      if (e.key === 'Escape') { if (isFs()) { exitFullscreen(); e.preventDefault(); } else { close(); } return; }
      if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); toggle(); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); next(true); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); return; }
      if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFullscreen(); }
    });

    // switching tabs away would keep a hidden timer ticking
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && S.status === 'playing') pause();
    });

    applyInterval();
    applyAnimation('fade');
    var audInit = $('asyvsslAudio');
    if (audInit) {
      audInit.loop = $('asyvsslLoopMusic') ? $('asyvsslLoopMusic').checked : true;
      audInit.volume = (Number(($('asyvsslVolume') || {}).value) || 80) / 100;
    }
    syncChrome();
    onFsChange();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.AsyvSlideshow = { open: open, close: close };
})();
