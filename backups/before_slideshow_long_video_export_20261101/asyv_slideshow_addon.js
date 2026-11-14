/* ============================================================
   ASYVMEDIA — Slideshow Studio ADD-ON (behaviour)
   Fully independent of asyv_slideshow.js: it never edits the
   studio's own code, it only talks to the public surface the
   studio already exposes (window.AsyvSlideshow) and to the DOM.

   Three additive capabilities:

   1. SAVE TO FEED - the sequence built in the studio is saved as a
      REAL VIDEO: the images following each other with the chosen
      song are recorded in the browser and uploaded through the
      app's own chunked video path, so the show plays in the feed
      like any other production. If a browser cannot record, the
      show is saved the classic way (cover photo + encoded
      sequence) so nothing is ever lost. Members and admins only
      - the API enforces it for everyone.

   2. PLAY FROM THE FEED - a saved slideshow card in the
      Photography section grows a "Play" chip; one click loads
      the whole sequence into the studio and plays it, with its
      song when the show was saved with one.

   3. AUTOPLAY NEXT - a YouTube-style toggle placed at the end
      of the studio control bar (where the real YouTube player
      puts its Autoplay switch). When it is on, the show rolls
      straight into the next saved slideshow once the current
      one ends, instead of stopping.

   Every element this file creates carries the asyvsslx- prefix,
   so no existing ASYVMEDIA feature is touched or restyled.
   ============================================================ */
(function () {
  'use strict';

  var MARK = 'ASYVSSL_SAVE_V1';        // marker inside a saved post's description
  var VERSION = 2;                     // v2 setups also carry the chosen song
  var LS_AUTO = 'asyvsslx_autoplay_next';
  var LS_TITLE = 'asyvsslx_last_title';

  var cache = {};                      // postId -> raw post (from get_posts)
  var registry = [];                   // ordered saved shows: { id, title, photos, setup }
  var currentShowId = null;            // show loaded from the feed, used by Autoplay next
  var rolling = false;                 // guards against double rolling
  var thumbsQuiet = null;              // debounce so the add-on's own loads are not "user edits"

  function $(id) { return document.getElementById(id); }

  function esc(t) {
    var d = document.createElement('div');
    d.textContent = String(t === undefined || t === null ? '' : t);
    return d.innerHTML;
  }

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined && html !== null) n.innerHTML = html;
    return n;
  }

  var ICON_PLAY = '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>';
  var ICON_STACK = '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/></svg>';
  var ICON_SEND = '<svg class="asyv-i" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>';

  // a fresh 32-hex id, the same shape the app's own publisher uses for retry safety
  function randToken() {
    var s = '';
    try {
      var a = new Uint8Array(16);
      (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(a) : null;
      for (var i = 0; i < 16; i++) s += ('0' + a[i].toString(16)).slice(-2);
      if (s.length === 32) return s;
    } catch (e) {}
    for (var j = 0; j < 32; j++) s += Math.floor(Math.random() * 16).toString(16);
    return s;
  }

  function ensureSaveToken() {
    if (!pendingSaveToken) pendingSaveToken = randToken();
    return pendingSaveToken;
  }

  function studioOpen() {
    var m = $('asyvsslModal');
    return !!m && m.style.display !== 'none' && m.style.display !== '';
  }

  function say(text, kind) {
    var box = $('asyvsslStatus');
    if (!box) return;
    box.className = 'asyvssl-status' + (kind ? ' ' + kind : '');
    box.innerHTML = '<span class="dot"></span><span>' + esc(text) + '</span>';
  }

  // ------------------------------------------------------------ codec
  function b64enc(s) { return btoa(unescape(encodeURIComponent(s))); }
  function b64dec(s) { return decodeURIComponent(escape(atob(s))); }

  function encodeSetup(setup) {
    return MARK + ':' + b64enc(JSON.stringify(setup)).replace(/=+$/, '') + ':' + VERSION;
  }

  function decodeDescription(desc) {
    var m = /ASYVSSL_SAVE_V1:([A-Za-z0-9+/_-]+):(\d+)/.exec(String(desc || ''));
    if (!m) return null;
    try {
      var raw = m[1];
      while (raw.length % 4) raw += '=';
      var obj = JSON.parse(b64dec(raw));
      if (!obj || !Array.isArray(obj.photos) || !obj.photos.length) return null;
      return obj;
    } catch (e) { return null; }
  }

  // ---- observe the library the app already downloads (adds no request) ----
  // A passive read-only wrapper around fetch: whenever the app asks the API
  // for posts, the reply is memorised here so the add-on can recognise saved
  // slideshow posts and build the "next show" order without a second call.
  var nativeFetch = window.fetch;
  if (typeof nativeFetch === 'function') {
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var p = nativeFetch.apply(this, arguments);
      if (url.indexOf('action=get_posts') !== -1) {
        p.then(function (res) {
          try {
            res.clone().json().then(function (data) {
              (data.posts || []).forEach(function (post) {
                if (post && post.id !== undefined) cache[Number(post.id)] = post;
              });
              rebuildRegistry();
            }).catch(function () { /* non-JSON replies are simply ignored */ });
          } catch (e) { /* never disturb the app over the add-on */ }
        }).catch(function () {});
      }
      return p;
    };
  }

  function photosFromPost(post) {
    var setup = decodeDescription(post.description);
    if (!setup) return null;
    return {
      title: post.title,
      id: Number(post.id),
      creator: post.creator_name || '',
      photos: (setup.photos || []).map(function (ph) {
        return { key: '', url: ph.url, name: ph.name || 'Photo', by: ph.by || '', postId: ph.postId || 0, broken: false };
      }),
      setup: setup
    };
  }

  function rebuildRegistry() {
    var out = [];
    Object.keys(cache).forEach(function (k) {
      var show = photosFromPost(cache[k]);
      if (show) out.push(show);
    });
    out.sort(function (a, b) { return a.id - b.id; });   // oldest first, like a queue
    registry = out;
  }

  function registerLocal(show) {
    for (var i = 0; i < registry.length; i++) {
      if (registry[i].id === show.id) { registry[i] = show; return; }
    }
    registry.push(show);
    registry.sort(function (a, b) { return a.id - b.id; });
  }

  // ---------------------------------------------------------------- current sequence
  // Read the photo list straight from the studio's own thumbnails: the DOM is
  // the studio's public record, so this always matches what the user sees.
  function currentSequence() {
    var out = [];
    var box = $('asyvsslThumbs');
    if (!box) return out;
    box.querySelectorAll('.asyvssl-thumb').forEach(function (t) {
      var img = t.querySelector('img');
      if (!img || !img.getAttribute('src')) return;
      if (t.classList.contains('is-broken')) return;
      out.push({
        url: img.getAttribute('src'),
        name: (t.title || 'Photo').split(' — ')[0],
        by: (t.title || '').split(' — ')[1] || '',
        postId: 0
      });
    });
    return out;
  }

  function currentSetup() {
    var intervalSel = $('asyvsslInterval');
    var intervalMs = 5000;
    if (intervalSel) {
      if (intervalSel.value === 'custom') {
        intervalMs = (Number(($('asyvsslCustomSec') || {}).value) || 8) * 1000;
      } else {
        intervalMs = (Number(intervalSel.value) || 5) * 1000;
      }
    }
    var anim = 'fade';
    var active = document.querySelector('.asyvssl-anim.active');
    if (active) anim = active.getAttribute('data-anim') || 'fade';
    var finish = ($('asyvsslFinishMode') || {}).value || 'loop';
    var vol = Number(($('asyvsslVolume') || {}).value);
    return {
      v: VERSION,
      intervalMs: intervalMs,
      animation: anim,
      loop: finish !== 'stop',
      volume: isNaN(vol) ? 80 : vol,
      photos: currentSequence(),
      audio: currentAudio()
    };
  }

  // The studio shows the chosen track on its own <audio> element and a label:
  // that public DOM is read here, so the saved show always carries the song
  // the user actually hears. A property-set src comes back fully resolved, so
  // it is stored back as the app-relative path the feed itself uses.
  function currentAudio() {
    var aud = $('asyvsslAudio');
    var url = aud ? toStoredUrl(aud.getAttribute('src') || '') : '';
    if (!url || isLocalUrl(url)) return null;
    var loopChk = $('asyvsslLoopMusic');
    return {
      url: url,
      name: (($('asyvsslAudioName') || {}).textContent || '').trim(),
      loop: loopChk ? !!loopChk.checked : true
    };
  }

  function toStoredUrl(u) {
    u = String(u || '');
    var here = window.location.origin;
    if (here && u.indexOf(here + '/') === 0) return u.slice(here.length + 1);
    return u;
  }

  // saving a show publishes it: same member/admin rule the API enforces
  function canSaveShow() {
    var r = String(window.ASYV_ROLE || '');
    return r === 'member' || r === 'admin';
  }

  // ---------------------------------------------------------------- save to feed
  var pendingSaveToken = null;   // reused until a save truly succeeds (the server dedupes on it)
  var saveInFlight = false;      // one save at a time - a second click can never duplicate the post

  function isLocalUrl(u) { return /^(blob:|data:)/i.test(String(u || '')); }

  // A cover that only exists inside this browser tab (blob:/data:) is turned into a
  // real upload through the app's own file path, so the saved post keeps working
  // after a refresh and for every other viewer. Library photos are already server
  // files: nothing is converted and the save stays a single fast request.
  function materializeCover(url) {
    if (!isLocalUrl(url)) return Promise.resolve(null);
    return fetch(url).then(function (r) { return r.blob(); }).then(function (b) {
      var type = b.type || 'image/jpeg';
      var ext = type.indexOf('png') !== -1 ? 'png' : (type.indexOf('webp') !== -1 ? 'webp' : 'jpg');
      return new File([b], 'slideshow_cover.' + ext, { type: type });
    });
  }

  // ---------------------------------------------------------------- the show as a real video
  // There is no FFmpeg on this server, so the honest way to "save as video"
  // is to let the browser do the work: the studio's own cadence is redrawn on
  // a canvas while the chosen song runs through WebAudio, MediaRecorder
  // captures both, and the file is uploaded through the app's existing
  // resumable chunk endpoint. What lands in the feed is a real production:
  // images following each other with the music, playable by everybody.
  function canRenderVideo() {
    try {
      var c = document.createElement('canvas');
      return !!(window.MediaRecorder && c.captureStream && c.getContext);
    } catch (e) { return false; }
  }

  function pickRecMime() {
    var tries = ['video/mp4;codecs=avc1,mp4a', 'video/mp4',
                 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    for (var i = 0; i < tries.length; i++) {
      try { if (MediaRecorder.isTypeSupported(tries[i])) return tries[i]; } catch (e) {}
    }
    return '';
  }

  function resolveAppUrl(u) {
    u = String(u || '');
    if (/^(https?:|blob:|data:)/i.test(u)) return u;
    try { return new URL(u, document.baseURI).href; } catch (e) { return u; }
  }

  function loadImageForShow(ph) {
    return new Promise(function (res) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () { res({ ok: true, img: img, name: ph.name }); };
      img.onerror = function () { res({ ok: false, img: null, name: ph.name }); };
      img.src = resolveAppUrl(ph.url);
    });
  }

  // Cover-fit one photo at a given opacity, reproducing the studio's own
  // transition families: fade/wave blend, up/left slide, zoom pushes in.
  function drawCoverPhoto(c, item, alpha, W, H, anim) {
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, alpha));
    if (!item || !item.ok || !item.img) {
      c.globalAlpha = 1;
      c.fillStyle = '#131520'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#94a3b8'; c.font = '600 30px sans-serif'; c.textAlign = 'center';
      c.fillText(String((item && item.name) || 'Photo').slice(0, 44), W / 2, H / 2);
      c.restore(); return;
    }
    var img = item.img, iw = img.naturalWidth || 16, ih = img.naturalHeight || 9;
    var s = Math.max(W / iw, H / ih);
    var dx = (W - iw * s) / 2, dy = (H - ih * s) / 2;
    var p = 1 - Math.max(0, Math.min(1, alpha));      // transition progress 0..1
    if (anim === 'up')   dy += p * H * 0.12;
    if (anim === 'left') dx -= p * W * 0.12;
    if (anim === 'wave') dy += Math.sin(p * Math.PI) * 26;
    if (anim === 'zoom') { var z = 1 + p * 0.08; s *= z; dx = (W - iw * s) / 2; dy = (H - ih * s) / 2; }
    c.drawImage(img, dx, dy, iw * s, ih * s);
    c.restore();
  }

  function renderShowToVideo(setup, onStep) {
    return new Promise(function (resolve, reject) {
      var W = 1280, H = 720;
      var canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      var g = canvas.getContext('2d');
      var per = Math.max(800, Number(setup.intervalMs) || 5000);
      var trans = Math.min(450, Math.floor(per / 3));
      var photos = setup.photos;
      var totalMs = photos.length * per + 250;

      Promise.all(photos.map(loadImageForShow)).then(function (imgs) {
        var audioEl = null, actx = null, rafId = 0, settled = false;
        var cleanup = function () {
          cancelAnimationFrame(rafId);
          try { if (audioEl) { audioEl.pause(); } } catch (e) {}
          try { if (actx && actx.close) actx.close(); } catch (e) {}
        };
        var stream;
        try { stream = canvas.captureStream(30); } catch (e) { reject(e); return; }

        // route the saved song to the speakers AND into the recording
        if (setup.audio && setup.audio.url) {
          try {
            audioEl = new Audio();
            audioEl.src = resolveAppUrl(setup.audio.url);
            audioEl.loop = setup.audio.loop !== false;
            audioEl.crossOrigin = 'anonymous';
            var AC = window.AudioContext || window.webkitAudioContext;
            if (AC) {
              actx = new AC();
              if (actx.state === 'suspended' && actx.resume) actx.resume();
              var node = actx.createMediaElementSource(audioEl);
              var gain = actx.createGain();
              gain.gain.value = Math.max(0, Math.min(1, (Number(setup.volume) || 80) / 100));
              var dest = actx.createMediaStreamDestination();
              node.connect(gain);
              gain.connect(dest);
              gain.connect(actx.destination);
              dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
            }
            var pl = audioEl.play();
            if (pl && pl['catch']) pl['catch'](function () { /* silent show is still a show */ });
          } catch (e) { /* no sound graph: the video simply carries the images */ }
        }

        var mime = pickRecMime();
        var rec;
        try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 3500000 } : undefined); }
        catch (e) { cleanup(); stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e2) {} }); reject(e); return; }

        var parts = [];
        rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) parts.push(ev.data); };
        rec.onerror = function (ev) {
          if (settled) return; settled = true;
          cleanup(); stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
          reject((ev && ev.error) || new Error('Recording failed.'));
        };
        rec.onstop = function () {
          if (settled) return; settled = true;
          cleanup(); stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
          var type = (mime || 'video/webm').split(';')[0];
          resolve({
            blob: new Blob(parts, { type: type }),
            ext: type.indexOf('mp4') !== -1 ? 'mp4' : 'webm',
            seconds: Math.round(totalMs / 1000)
          });
        };

        var t0 = performance.now();
        var draw = function (now) {
          var t = now - t0;
          g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
          var idx = Math.min(photos.length - 1, Math.floor(t / per));
          var p = t - idx * per;
          if (idx > 0 && p < trans) {
            drawCoverPhoto(g, imgs[idx - 1], 1, W, H, setup.animation);
            drawCoverPhoto(g, imgs[idx], Math.max(0, Math.min(1, p / trans)), W, H, setup.animation);
          } else {
            drawCoverPhoto(g, imgs[idx], 1, W, H, setup.animation);
          }
          onStep(Math.min(Math.round(t / 1000), Math.round(totalMs / 1000)), Math.round(totalMs / 1000));
          if (t >= totalMs) {
            try { rec.stop(); } catch (e) {
              if (!settled) { settled = true; cleanup(); reject(e); }
            }
            return;
          }
          rafId = requestAnimationFrame(draw);
        };
        try { rec.start(250); } catch (e) { settled = true; cleanup(); reject(e); return; }
        rafId = requestAnimationFrame(draw);
      }, reject);
    });
  }

  // Upload the recorded file exactly the way the app uploads big videos:
  // small sequential pieces the server stitches into one production.
  function uploadVideoChunks(blob, uploadId, onProg) {
    var maxCs = 4 * 1024 * 1024;
    return fetch('api.php?action=upload_info')
      .then(function (r) { return r.json(); })
      .catch(function () { return {}; })
      .then(function (info) {
        if (info && info.max_chunk_bytes) maxCs = Math.min(Number(info.max_chunk_bytes), 8 * 1024 * 1024);
        var offset = 0;
        var step = function () {
          if (offset >= blob.size) return true;
          var end = Math.min(blob.size, offset + maxCs);
          var fd = new FormData();
          fd.append('upload_id', uploadId);
          fd.append('offset', offset);
          fd.append('total_size', blob.size);
          fd.append('chunk', blob.slice(offset, end), 'chunk.bin');
          return fetch('api.php?action=upload_chunk', { method: 'POST', body: fd })
            .then(function (r) { return r.json().then(function (j) { return { code: r.status, j: j }; }); })
            .then(function (res) {
              var j = res.j || {};
              if (res.code === 409 && j.received != null) { offset = Number(j.received); return step(); }
              if (!j.success) throw new Error(j.error || 'A piece of the video did not reach the server.');
              offset = Math.min(blob.size, Math.max(end, Number(j.received || end)));
              onProg(Math.floor(offset / blob.size * 100));
              return step();
            });
        };
        return step();
      });
  }

  function publishShow() {
    var N = window.AsyvSlideshow;
    if (!N) return;
    if (saveInFlight) return;
    if (!canSaveShow()) { say('Saving shows to the feed is for ASYVMEDIA members only.', 'error'); return; }
    var setup = currentSetup();
    if (!setup.photos.length) { say('Add photos to the slideshow first, then save it to the feed.', 'error'); return; }

    var title = (($('asyvsslxTitle') || {}).value || '').trim();
    if (!title) title = (($('asyvsslxTitle') || {}).placeholder || 'My Slideshow Exhibition');

    // The stored sequence must survive the tab: when the show also contains
    // server-hosted photos the encoded copy carries only those, which keeps the
    // description small and the whole save fast.
    var serverPhotos = setup.photos.filter(function (ph) { return !isLocalUrl(ph.url); });
    var persistPhotos = serverPhotos.length ? serverPhotos : setup.photos;
    var persistSetup = {};
    for (var k in setup) { if (k !== 'photos') persistSetup[k] = setup[k]; }
    persistSetup.photos = persistPhotos;
    var desc = 'Saved from the Slideshow Studio - ' + setup.photos.length +
      ' photos, ' + Math.round(setup.intervalMs / 100) / 10 + 's each, ' + setup.animation +
      ' transition. ' + encodeSetup(persistSetup);

    var token = ensureSaveToken();
    var cover = toStoredUrl(persistPhotos[0].url);

    var baseFd = function () {
      var fd = new FormData();
      fd.append('title', title);
      fd.append('category', 'Photography');
      fd.append('description', desc);
      fd.append('media_url', cover);
      fd.append('thumbnail_url', cover);
      fd.append('publish_token', token);
      return fd;
    };

    var btn = $('asyvsslxSave');
    saveInFlight = true;
    if (btn) { btn.disabled = true; btn.innerHTML = ICON_SEND + ' Saving...'; }
    var done = function () {
      saveInFlight = false;
      if (btn) { btn.disabled = false; btn.innerHTML = ICON_SEND + ' Save to Feed'; }
    };

    var onSaved = function (data, asVideo, secs) {
      pendingSaveToken = null;   // saved for good - the next show gets a fresh token
      try { localStorage.setItem(LS_TITLE, title); } catch (e) {}
      registerLocal({
        id: Number(data.post_id), title: title, creator: '',
        photos: setup.photos.map(function (ph, i) {
          return { key: 'x' + i, url: ph.url, name: ph.name, by: ph.by, postId: ph.postId, broken: false };
        }),
        setup: setup
      });
      say(asVideo
        ? 'Saved as a VIDEO "' + title + '" (post #' + data.post_id + '): ' + setup.photos.length + ' images following each other' + (setup.audio ? ' with the song' : '') + ', ' + secs + 's long.'
        : 'Saved to the feed as "' + title + '" (post #' + data.post_id + ')' + (setup.audio ? ' with its song' : '') + '. It now lives in Photography like any production.', 'playing');
      refreshFeed();
    };

    var postCreate = function (fd) {
      var timeoutId = null, opts = { method: 'POST', body: fd };
      try {
        var ctl = new AbortController();
        opts.signal = ctl.signal;
        timeoutId = setTimeout(function () { ctl.abort(); }, 60000);
      } catch (e) {}
      return fetch('api.php?action=create_post', opts)
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (timeoutId) clearTimeout(timeoutId);
          if (!data || !data.success) {
            var err = new Error((data && data.error) || 'The studio could not save this slideshow.');
            err.serverSaid = true;
            throw err;
          }
          return data;
        }, function (e) { if (timeoutId) clearTimeout(timeoutId); throw e; });
    };

    // Classic path: the show stays an editable slideshow post (cover image +
    // encoded sequence). Device covers are uploaded as real files first.
    var imageSave = function () {
      var fd = baseFd();
      fd.append('duration_seconds', '0');
      fd.append('media_type', 'image');
      return materializeCover(setup.photos[0].url)
        .then(function (file) {
          if (file) {
            fd.append('media_file', file, file.name);
            var fb = serverPhotos.length ? toStoredUrl(serverPhotos[0].url) : '';
            fd.set('media_url', fb);
            fd.set('thumbnail_url', fb);
          }
          return postCreate(fd);
        })
        .catch(function (err) {
          if (serverPhotos.length && !(err && err.serverSaid)) {
            var fd2 = baseFd();
            fd2.set('media_url', toStoredUrl(serverPhotos[0].url));
            fd2.set('thumbnail_url', toStoredUrl(serverPhotos[0].url));
            fd2.append('duration_seconds', '0');
            fd2.append('media_type', 'image');
            return postCreate(fd2);
          }
          throw err;
        })
        .then(function (data) { onSaved(data, false); });
    };

    // Happy path: the whole show is recorded into a real video file and
    // uploaded; media_url stays empty so the server assembles the chunks.
    var videoSave = function () {
      var lastSec = -1, lastPct = -1;
      return renderShowToVideo(setup, function (sec, tot) {
        if (sec !== lastSec) {
          lastSec = sec;
          say('Saving as video - recording the show: ' + sec + ' of ' + tot + 's (keep this tab in front).', 'playing');
        }
      }).then(function (vid) {
        say('Saving as video - uploading (' + (vid.blob.size / 1048576).toFixed(1) + ' MB)...', 'playing');
        return uploadVideoChunks(vid.blob, token, function (p) {
          if (p >= lastPct + 10 || p === 100) {
            lastPct = p;
            say('Saving as video - uploaded ' + p + '%', 'playing');
          }
        }).then(function () { return vid; });
      }).then(function (vid) {
        var fd = baseFd();
        fd.set('media_url', '');                        // the chunked file is the media
        fd.set('thumbnail_url', cover);                 // the first image becomes the poster
        fd.append('duration_seconds', String(vid.seconds));
        fd.append('chunk_upload_id', token);            // same token: upload + publish dedupe
        fd.append('chunk_total_size', String(vid.blob.size));
        fd.append('chunk_original_name', 'slideshow_' + token.slice(0, 8) + '.' + vid.ext);
        // media_type is left to the app: <=60s lands in Shorts, longer in Cinema
        return postCreate(fd).then(function (data) { onSaved(data, true, vid.seconds); });
      });
    };

    var run = canRenderVideo()
      ? videoSave().catch(function (err) {
          say('The browser could not make the video (' + ((err && err.message) || 'unknown') + ') - saving the show the classic way...', 'idle');
          return imageSave();
        })
      : imageSave();

    run.catch(function (err) {
      say((err && err.serverSaid && err.message)
        ? err.message
        : 'The save did not go through - press Save again to retry the same show (no duplicate post is made).', 'error');
    }).then(done, done);
  }

  function refreshFeed() {
    // Reload the visible feed through the app's own routine when it is reachable
    if (typeof window.loadFeed === 'function') { try { window.loadFeed(true); } catch (e) {} }
  }

  // ---------------------------------------------------------------- play a saved show
  // A rolled show must actually END (instead of looping forever) or the
  // Autoplay next watcher would never see the "Finished" line. The show's own
  // loop preference is restored right after the hand-off.
  function setFinishMode(mode) {
    var fin = $('asyvsslFinishMode');
    if (!fin) return null;
    var prev = fin.value;
    fin.value = mode;
    fin.dispatchEvent(new Event('change'));
    return prev;
  }

  function playShow(show, autoplayRoll) {
    var N = window.AsyvSlideshow;
    if (!N || !show) return;
    thumbsQuiet = true;                // this thumb churn comes from the add-on
    var items = show.photos.map(function (ph) {
      return { url: ph.url, name: ph.name, by: ph.by || show.creator, postId: ph.postId };
    });
    N.openWith(items);
    // apply the saved cadence through the studio's own visible controls
    var sel = $('asyvsslInterval');
    if (sel && show.setup) {
      var secs = String(Math.round(show.setup.intervalMs / 1000));
      if (show.setup.animation) {
        var animBtn = document.querySelector('.asyvssl-anim[data-anim="' + show.setup.animation + '"]');
        if (animBtn) animBtn.click();
      }
      if (sel.querySelector('option[value="' + secs + '"]')) {
        sel.value = secs;
        sel.dispatchEvent(new Event('change'));
      } else {
        var cust = $('asyvsslCustomSec');
        if (cust) { cust.value = secs; sel.value = 'custom'; sel.dispatchEvent(new Event('change')); }
      }
    }
    // restore the saved show completely: volume and the song it was saved with
    applySavedAudio(show.setup);
    if (autoplayRoll) {
      var prevLoopMode = setFinishMode('stop');
      var rollBtn = $('asyvsslPlayBtn');
      if (rollBtn && !rollBtn.disabled) rollBtn.click();
      setTimeout(function () {
        setFinishMode(prevLoopMode === null ? 'loop' : prevLoopMode);
        currentShowId = show.id;      // readable again once the studio settled
        thumbsQuiet = null;           // this load is over: thumb edits count again
        if (show.photos.length < 2 && autoOn) {
          // a one-photo show is held forever by the studio, so the queue timer
          // has to carry the roll that the "Finished" line would normally start
          setTimeout(rollToNextShow, Math.max(1200, Number(show.setup && show.setup.intervalMs) || 5000));
        }
      }, 350);
    } else {
      var playBtn = $('asyvsslPlayBtn');
      if (playBtn && !playBtn.disabled) playBtn.click();
      setTimeout(function () { currentShowId = show.id; thumbsQuiet = null; }, 350);
    }
  }

  // Put the saved show's own music back on the studio's audio deck. The studio
  // drives the very same element from the library, so this only re-uses what
  // is already there: src, loop switch, volume slider and the track label.
  function applySavedAudio(setup) {
    var aud = $('asyvsslAudio');
    if (!aud || !setup) return;
    var vol = $('asyvsslVolume');
    if (vol && setup.volume != null) { vol.value = setup.volume; vol.dispatchEvent(new Event('change')); }
    var a = setup.audio;
    if (!a || !a.url) return;
    aud.setAttribute('src', a.url);
    try { aud.load(); } catch (e) {}
    aud.loop = a.loop !== false;
    var loopChk = $('asyvsslLoopMusic');
    if (loopChk) loopChk.checked = a.loop !== false;
    if (a.name) {
      var name = $('asyvsslAudioName');
      if (name) name.textContent = a.name;
    }
  }

  // The studio starts its own music on Play only when the track was chosen
  // inside this session; a song restored from a saved show needs the same
  // follow-through, so every press of Play makes sure the deck keeps going.
  function hookAudioResume() {
    var b = $('asyvsslPlayBtn'), aud = $('asyvsslAudio');
    if (!b || !aud || b.dataset.asyvsslxAudio) return;
    b.dataset.asyvsslxAudio = '1';
    b.addEventListener('click', function () {
      setTimeout(function () {
        if (!aud.getAttribute('src') || !aud.paused) return;
        var p = aud.play();
        if (p && p['catch']) p['catch'](function () {});
      }, 80);
    });
  }

  function nextSavedShow(afterId) {
    if (!registry.length) return null;
    var idx = -1;
    for (var i = 0; i < registry.length; i++) {
      if (registry[i].id === afterId) { idx = i; break; }
    }
    if (idx === -1) return registry[0];
    return registry[(idx + 1) % registry.length];
  }

  function rollToNextShow() {
    if (rolling) return;
    var nxt = nextSavedShow(currentShowId);
    if (!nxt || nxt.id === currentShowId) return;      // nothing else saved
    rolling = true;
    say('Autoplay next - loading "' + nxt.title + '"...', 'playing');
    setTimeout(function () {
      try { playShow(nxt, true); } finally { rolling = false; }
    }, 900);
  }

  // ---------------------------------------------------------------- Autoplay next button
  var autoOn = true;
  try { autoOn = localStorage.getItem(LS_AUTO) !== '0'; } catch (e) {}

  var autoBtn = null;

  function makeAutoBtn() {
    var b = el('button', 'asyvsslx-auto' + (autoOn ? ' is-on' : ''));
    b.type = 'button';
    b.id = 'asyvsslxAutoBtn';
    b.title = 'When this show ends, roll straight into the next saved slideshow';
    b.innerHTML = ICON_PLAY + '<span class="asyvsslx-auto-txt">Autoplay next</span><span class="sw" aria-hidden="true"><i></i></span>';
    b.setAttribute('aria-pressed', autoOn ? 'true' : 'false');
    b.addEventListener('click', function () {
      autoOn = !autoOn;
      b.classList.toggle('is-on', autoOn);
      b.setAttribute('aria-pressed', autoOn ? 'true' : 'false');
      try { localStorage.setItem(LS_AUTO, autoOn ? '1' : '0'); } catch (e) {}
      say(autoOn
        ? 'Autoplay next is on - the show rolls into the next saved slideshow.'
        : 'Autoplay next is off - the show stops where it ends.', autoOn ? 'playing' : 'idle');
    });
    return b;
  }

  function ensureAutoBtn() {
    var overlay = $('asyvsslOverlay');
    if (!overlay || overlay.querySelector('#asyvsslxAutoBtn')) return;
    autoBtn = overlay.querySelector('#asyvsslxAutoBtn') || makeAutoBtn();
    overlay.appendChild(autoBtn);
    syncAutoBtn();
  }

  function syncAutoBtn() {
    if (!autoBtn) return;
    var box = $('asyvsslThumbs');
    var has = !!(box && box.querySelector('.asyvssl-thumb'));
    autoBtn.disabled = !has;
  }

  // The studio's own end-of-show paths (manual Next on the last photo and the
  // automatic advance) are intercepted from the outside by wrapping the
  // buttons' behaviour - the studio file itself is untouched.
  function hookEndPaths() {
    var N = window.AsyvSlideshow;
    if (!N) return;

    // The Next button and the timer both call internal code we cannot see,
    // so the end is detected where it becomes visible: the studio announces
    // "Finished" in its status line and holds the last photo. Watching the
    // status line keeps this add-on 100% external.
    var statusBox = $('asyvsslStatus');
    if (!statusBox) return;
    if (statusBox.dataset.asyvsslxWatch) return;
    statusBox.dataset.asyvsslxWatch = '1';

    new MutationObserver(function () {
      if (!studioOpen() || !autoOn) return;
      var txt = statusBox.textContent || '';
      if (txt.indexOf('Finished \u2014 last of') !== 0) return;
      // only a show that the feed started may roll: a hand-built list that
      // stops on "On finish: Stop" stays exactly where the user left it
      if (currentShowId === null || !registry.length) return;
      rollToNextShow();
    }).observe(statusBox, { childList: true, subtree: true });
  }

  // ---------------------------------------------------------------- save group in the panel
  function ensureSaveGroup() {
    if (!canSaveShow()) return;        // publishing is for members and admins only
    var panel = document.querySelector('.asyvssl-panel');
    if (!panel || panel.querySelector('#asyvsslxSaveGroup')) return;

    var lastTitle = '';
    try { lastTitle = localStorage.getItem(LS_TITLE) || ''; } catch (e) {}

    var g = el('div', 'asyvssl-group');
    g.id = 'asyvsslxSaveGroup';
    g.innerHTML =
      '<h4>' + ICON_STACK + ' Save to Feed</h4>' +
      '<div class="asyvsslx-save-row">' +
        '<input type="text" id="asyvsslxTitle" class="asyvsslx-title" maxlength="100" placeholder="' + esc(lastTitle || 'My Slideshow Exhibition') + '" title="The title the slideshow is published with">' +
        '<button type="button" class="asyvsslx-btn primary" id="asyvsslxSave">' + ICON_SEND + ' Save to Feed</button>' +
      '</div>';
    panel.appendChild(g);

    $('asyvsslxSave').addEventListener('click', publishShow);

    var inTitle = $('asyvsslxTitle');
    if (inTitle) {
      inTitle.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); publishShow(); }
      });
    }
  }

  // ---------------------------------------------------------------- feed card chip
  function enhanceCards() {
    document.querySelectorAll('#mainContentArea .photo-exhibition-card').forEach(function (card) {
      if (card.dataset.asyvsslxDone) return;
      var m = /openPhotoModal\((\d+)/.exec(card.getAttribute('onclick') || '');
      if (!m) return;
      var post = cache[Number(m[1])];
      if (!post) return;
      var show = photosFromPost(post);
      if (!show) return;

      card.dataset.asyvsslxDone = '1';
      var frame = card.querySelector('.photo-frame');
      if (!frame) return;

      var count = show.photos.length;
      var badge = el('span', 'asyvsslx-badge');
      badge.innerHTML = ICON_STACK + ' SLIDESHOW ' + count;
      frame.appendChild(badge);

      var chip = el('button', 'asyvsslx-chip');
      chip.type = 'button';
      chip.title = 'Play this saved slideshow (' + count + ' photos)';
      chip.innerHTML = ICON_PLAY + ' Play';
      chip.addEventListener('click', function (e) {
        e.stopPropagation();
        e.preventDefault();
        currentShowId = show.id;
        playShow(show, false);
      });
      frame.appendChild(chip);
    });
  }

  // keep the save button honest about whether there is anything to save,
  // and forget the current show whenever the list itself changes - a fresh
  // manual build is not a saved show, so the next "Finished" may roll again
  function watchThumbs() {
    var box = $('asyvsslThumbs');
    if (!box) return;
    var sync = function () {
      syncAutoBtn();
      var btn = $('asyvsslxSave');
      if (btn) btn.disabled = !box.querySelector('.asyvssl-thumb');
    };
    new MutationObserver(function () {
      sync();
      if (thumbsQuiet === true) return;              // the add-on loading a show itself
      clearTimeout(thumbsQuiet);
      thumbsQuiet = setTimeout(function () {
        thumbsQuiet = null;
        currentShowId = null;                        // a hand-edited list is a new build
      }, 700);
    }).observe(box, { childList: true });
    sync();
  }

  // ================================================================
  // VIDEO THEATER - "UP NEXT" POST-ROLL CARD (the YouTube one)
  // When a production finishes while the existing "Autoplay next"
  // checkbox in the sidebar is ticked, the page's own handler jumps
  // straight to the next video. This add-on intercepts that single
  // bubble-phase event from the outside (capture listener), holds
  // the last frame dimmed, and shows the familiar YouTube card:
  // next thumbnail, title, creator, an 8-second countdown ring,
  // "Play now" and "Cancel". When the countdown ends the page's own
  // switchTheaterVideo() is called - no player code was changed.
  // ================================================================
  var upNextTimer = null;
  var upNextNode = null;

  function cancelUpNext() {
    clearInterval(upNextTimer); upNextTimer = null;
    if (upNextNode && upNextNode.parentNode) upNextNode.parentNode.removeChild(upNextNode);
    upNextNode = null;
  }

  function showUpNextCard(next) {
    var frame = document.querySelector('.theater-player-frame');
    if (!frame || typeof window.switchTheaterVideo !== 'function') return;
    cancelUpNext();

    var card = el('div', 'asyvsslx-upnext');
    card.innerHTML =
      '<div class="asyvsslx-un-head">Up next in <span class="asyvsslx-un-num">8</span>s</div>' +
      '<div class="asyvsslx-un-body">' +
        '<div class="asyvsslx-un-thumb"><video muted loop playsinline preload="metadata" autoplay src="' + esc(next.media_url) + '"></video></div>' +
        '<div class="asyvsslx-un-info">' +
          '<div class="asyvsslx-un-title">' + esc(next.title || 'Untitled production') + '</div>' +
          '<div class="asyvsslx-un-who">' + esc(next.creator_name || 'ASYVMEDIA creator') + '</div>' +
        '</div>' +
        '<svg class="asyvsslx-un-ring" viewBox="0 0 36 36" aria-hidden="true">' +
          '<circle class="ring-bg" cx="18" cy="18" r="15.5"></circle>' +
          '<circle class="ring-fg" cx="18" cy="18" r="15.5"></circle>' +
        '</svg>' +
      '</div>' +
      '<div class="asyvsslx-un-actions">' +
        '<button type="button" class="asyvsslx-un-btn" data-act="cancel">Cancel</button>' +
        '<button type="button" class="asyvsslx-un-btn primary" data-act="play">' + ICON_PLAY + ' Play now</button>' +
      '</div>';
    frame.appendChild(card);
    upNextNode = card;

    var ring = card.querySelector('.ring-fg');
    var num = card.querySelector('.asyvsslx-un-num');
    var C = 2 * Math.PI * 15.5;
    ring.style.strokeDasharray = C.toFixed(2);
    var total = 8000, started = Date.now();

    var go = function () {
      cancelUpNext();
      try { window.switchTheaterVideo(Number(next.id)); } catch (e) {}
    };

    card.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return;
      if (b.getAttribute('data-act') === 'cancel') {
        cancelUpNext();
        // the viewer chose to stay: hold the finished frame like YouTube does
        var v = $('theaterPlayerVideo');
        if (v) { try { v.pause(); } catch (err) {} }
      } else {
        go();
      }
    });

    upNextTimer = setInterval(function () {
      var left = total - (Date.now() - started);
      if (left <= 0) { go(); return; }
      ring.style.strokeDashoffset = (C * (1 - left / total)).toFixed(2);
      num.textContent = String(Math.ceil(left / 1000));
    }, 100);
  }

  function hookTheaterAutoplayCard() {
    var v = $('theaterPlayerVideo');
    if (!v) return;

    // capture runs before the page's own bubble handler; when the card takes
    // over the hand-off the original auto-switch is stopped mid-flight
    document.addEventListener('ended', function (e) {
      if (!e.target || e.target !== v) return;
      var t = $('theaterAutoplayToggle');
      if (!t || !t.checked) return;                       // autoplay off: change nothing
      if (typeof window.switchTheaterVideo !== 'function') return;
      var items = (typeof theaterRelatedItems !== 'undefined') ? theaterRelatedItems : null;
      if (!Array.isArray(items) || !items.length) return; // nothing queued: change nothing
      var modal = $('videoTheaterModal');
      if (modal && modal.style.display === 'none') return;
      e.stopPropagation();
      showUpNextCard(items[0]);
    }, true);

    // any new playback (manual click, sidebar, card) clears a pending card
    v.addEventListener('play', function () { cancelUpNext(); });

    // closing the theater must not leave a dangling timer
    var modal = $('videoTheaterModal');
    if (modal && window.MutationObserver) {
      new MutationObserver(function () {
        if (modal.style.display === 'none') cancelUpNext();
      }).observe(modal, { attributes: true, attributeFilter: ['style'] });
    }

    relocateAutoplaySwitch();
  }

  // The real YouTube keeps the Autoplay switch on the player itself, bottom
  // right over the video - not inside the related list. The page's original
  // checkbox stays alive and untouched underneath (it still drives every
  // autoplay decision); this is only a synced copy laid on the player, and
  // the CSS hides the old sidebar label.
  function relocateAutoplaySwitch() {
    var frame = document.querySelector('.theater-player-frame');
    var orig = $('theaterAutoplayToggle');
    if (!frame || !orig || frame.querySelector('#asyvsslxAutoSwitch')) return;

    // retire the sidebar label visually (its checkbox stays live underneath)
    var sideLabel = orig.closest ? orig.closest('label') : null;
    var hideSide = function () {
      document.querySelectorAll('#theaterRelatedSidebar label, .theater-sidebar-column label').forEach(function (l) {
        if (l.querySelector('#theaterAutoplayToggle') && l.style.display !== 'none') l.style.display = 'none';
      });
    };
    hideSide();

    var wrap = el('div', 'asyvsslx-unsw');
    wrap.id = 'asyvsslxAutoSwitch';
    wrap.title = 'Autoplay the next related production when this one ends';
    wrap.innerHTML =
      '<span class="asyvsslx-unsw-txt">Autoplay</span>' +
      '<button type="button" class="asyvsslx-unsw-track' + (orig.checked ? ' on' : '') + '" aria-pressed="' + (orig.checked ? 'true' : 'false') + '"><i></i></button>';
    frame.appendChild(wrap);

    var track = wrap.querySelector('button');
    var paint = function (on) {
      track.classList.toggle('on', !!on);
      track.setAttribute('aria-pressed', on ? 'true' : 'false');
    };
    track.addEventListener('click', function () {
      orig.checked = !orig.checked;   // the original switch of the page stays the source of truth
      paint(orig.checked);
    });
    // keep the copy honest if anything else flips the original
    orig.addEventListener('change', function () { paint(orig.checked); });
    setInterval(function () {
      paint(orig.checked);
      hideSide();
      if (sideLabel && sideLabel.style.display !== 'none') sideLabel.style.display = 'none';
    }, 1500);
  }

  // ---------------------------------------------------------------- init
  function init() {
    if (!$('asyvsslModal')) return;         // studio not on this page: stay inert
    ensureAutoBtn();
    ensureSaveGroup();
    watchThumbs();
    hookEndPaths();
    hookAudioResume();
    hookTheaterAutoplayCard();
    enhanceCards();

    var modal = $('asyvsslModal');
    new MutationObserver(function () {
      if (studioOpen()) {
        ensureAutoBtn();
        ensureSaveGroup();
        enhanceCards();
      } else {
        currentShowId = null;              // a new manual build is not a saved show
      }
    }).observe(modal, { attributes: true, attributeFilter: ['style'] });

    var host = $('mainContentArea');
    if (host && window.MutationObserver) {
      var t = null;
      new MutationObserver(function () {
        clearTimeout(t);
        t = setTimeout(enhanceCards, 120);
      }).observe(host, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.AsyvSlideshowAddon = {
    publish: publishShow,
    shows: function () { return registry.slice(); },
    play: function (id) {
      for (var i = 0; i < registry.length; i++) {
        if (registry[i].id === Number(id)) { playShow(registry[i], false); return true; }
      }
      return false;
    }
  };
})();
