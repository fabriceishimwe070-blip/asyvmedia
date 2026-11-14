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
    // A browser only says yes to a canonical codec string ("avc1,mp4a" is refused
    // by the spec), so the fully qualified H.264 + AAC MP4 profiles are tried
    // first and the browser's own default MP4 profile right behind them. WebM
    // stays as the last resort, so an older browser still gets a real file.
    var tries = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2',
                 'video/mp4;codecs=avc1.640028,mp4a.40.2',
                 'video/mp4',
                 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    for (var i = 0; i < tries.length; i++) {
      try { if (MediaRecorder.isTypeSupported(tries[i])) return tries[i]; } catch (e) {}
    }
    return '';
  }

  // A file is named after the bytes the recorder really wrote, never after the
  // MIME that was asked for: "ftyp" at offset 4 is an ISO-BMFF/MP4, the EBML tag
  // is a WebM. A fake .mp4 can therefore never leave this studio.
  function sniffContainer(head) {
    var b = head instanceof Uint8Array ? head : new Uint8Array(head || []);
    var ascii = function (o, s) {
      if (b.length < o + s.length) return false;
      for (var i = 0; i < s.length; i++) if (b[o + i] !== s.charCodeAt(i)) return false;
      return true;
    };
    if (b.length >= 12 && ascii(4, 'ftyp')) {
      return { container: 'mp4', ext: 'mp4', brand: String.fromCharCode(b[8], b[9], b[10], b[11]) };
    }
    if (b.length >= 4 && b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) {
      return { container: 'webm', ext: 'webm', brand: 'ebml' };
    }
    return { container: '', ext: '', brand: '' };
  }

  function sniffBlob(blob) {
    var done = function (buf) { return sniffContainer(new Uint8Array(buf || [])); };
    var head = null;
    try { head = blob.slice(0, 16); } catch (e) {}
    try {
      if (head && typeof head.arrayBuffer === 'function') return head.arrayBuffer().then(done);
    } catch (e2) {}
    return new Promise(function (res) {
      try {
        var fr = new FileReader();
        fr.onload = function () { res(done(fr.result)); };
        fr.onerror = function () { res(sniffContainer(new Uint8Array(0))); };
        fr.readAsArrayBuffer(head || blob);
      } catch (e3) { res(sniffContainer(new Uint8Array(0))); }
    });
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

  // ------------------------------------------------------------ the studio's own cadence
  // transitionMs() and nextDwellMs() from asyv_slideshow.js, plus the wave
  // family's 1.15x longer wipe from asyv_slideshow.css. The exported file is cut
  // on exactly the same clock the user watches in the studio.
  function showSchedule(setup) {
    var per = Math.max(800, Number(setup && setup.intervalMs) || 5000);
    var dur = Math.max(320, Math.min(1000, Math.round(per * 0.3)));
    var dwell = Math.max(400, per - dur);
    var anim = (setup && setup.animation) || 'fade';
    var wipe = anim === 'wave' ? Math.round(dur * 1.15) : dur;
    var n = Math.max(1, (setup && setup.photos && setup.photos.length) || 1);
    var cycle = wipe + dwell;
    var tail = Math.min(900, dwell);          // the last picture is allowed to stand
    var slots = [];
    for (var i = 0; i < n; i++) slots.push(i === 0 ? 0 : per + (i - 1) * cycle);
    return {
      animation: anim, per: per, dur: dur, dwell: dwell, wipe: wipe,
      first: per, cycle: cycle, tail: tail, slots: slots, count: n,
      total: per + (n - 1) * cycle + tail
    };
  }

  // The CSS timing functions the five transitions run on, solved for y(x).
  var BEZ = {
    ease: [0.25, 0.1, 0.25, 1],
    wave: [0.45, 0.05, 0.35, 1],
    slide: [0.22, 0.61, 0.36, 1],
    easeOut: [0, 0, 0.58, 1],
    easeIn: [0.42, 0, 1, 1]
  };
  var bezCache = {};
  function easing(name) {
    var k = BEZ[name] ? name : 'ease';
    if (bezCache[k]) return bezCache[k];
    var b = BEZ[k];
    var cx = 3 * b[0], bx = 3 * (b[2] - b[0]) - cx, ax = 1 - cx - bx;
    var cy = 3 * b[1], by = 3 * (b[3] - b[1]) - cy, ay = 1 - cy - by;
    var fx = function (t) { return ((ax * t + bx) * t + cx) * t; };
    var fy = function (t) { return ((ay * t + by) * t + cy) * t; };
    var dx = function (t) { return (3 * ax * t + 2 * bx) * t + cx; };
    var f = function (p) {
      if (p <= 0) return 0;
      if (p >= 1) return 1;
      var t = p, i, e, s;
      for (i = 0; i < 8; i++) {
        e = fx(t) - p;
        if (Math.abs(e) < 1e-5) return fy(t);
        s = dx(t);
        if (Math.abs(s) < 1e-6) break;
        t -= e / s;
      }
      var lo = 0, hi = 1;
      for (i = 0; i < 24; i++) { t = (lo + hi) / 2; if (fx(t) < p) lo = t; else hi = t; }
      return fy((lo + hi) / 2);
    };
    bezCache[k] = f;
    return f;
  }

  // One photo painted the way one .asyvssl-layer paints it: cover-fitted and
  // centred on the #000 stage, then moved, faded, scaled or uncovered exactly
  // as the studio's keyframes describe.
  function drawShowLayer(c, item, W, H, opt) {
    opt = opt || {};
    var alpha = opt.alpha == null ? 1 : Math.max(0, Math.min(1, opt.alpha));
    c.save();
    if (alpha <= 0) { c.restore(); return; }
    c.globalAlpha = alpha;
    if (!item || !item.ok || !item.img) {
      c.globalAlpha = 1;
      c.fillStyle = '#131520'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#94a3b8'; c.font = '600 30px sans-serif'; c.textAlign = 'center';
      c.fillText(String((item && item.name) || 'Photo').slice(0, 44), W / 2, H / 2);
      c.restore(); return;
    }
    if (opt.waveAt != null) {
      // the travelling sinusoidal edge of asyvsslWaveIn
      var amp = (opt.waveAmp || 0) * W;
      var edge = function (y) { return (opt.waveAt * W) + amp * Math.sin(2 * Math.PI * y / (0.6 * H)); };
      c.beginPath();
      c.moveTo(edge(0), -2);
      var segs = 24;
      for (var s = 1; s <= segs; s++) { c.lineTo(edge((s / segs) * H), (s / segs) * H); }
      c.lineTo(-2 * W, H + 2);
      c.lineTo(-2 * W, -2);
      c.closePath();
      c.clip();
    }
    var img = item.img, iw = img.naturalWidth || 16, ih = img.naturalHeight || 9;
    var fit = Math.max(W / iw, H / ih) * (opt.scale || 1);
    var w = iw * fit, h = ih * fit;
    c.drawImage(img, (W - w) / 2 + (opt.dx || 0) * W, (H - h) / 2 + (opt.dy || 0) * H, w, h);
    c.restore();
  }

  // A single moment of a hand-off. p is the linear progress 0..1 across the
  // transition; every number below is read off asyv_slideshow.css.
  function drawHandoff(c, from, to, p, W, H, anim) {
    if (anim === 'none' || p >= 1) { drawShowLayer(c, to, W, H, {}); return; }
    if (anim === 'fade') {
      var e = easing('ease')(p);
      drawShowLayer(c, from, W, H, { alpha: 1 - e });
      drawShowLayer(c, to, W, H, { alpha: e });
      return;
    }
    if (anim === 'wave') {
      drawShowLayer(c, from, W, H, {});                       // uncovered from the right
      var ramp = Math.min(1, Math.min(p, 1 - p) / 0.25);      // keyframes are flat at both ends
      drawShowLayer(c, to, W, H, { waveAt: easing('wave')(p) * 1.1, waveAmp: 0.10 * ramp });
      return;
    }
    if (anim === 'up') {
      var u = easing('slide')(p);
      drawShowLayer(c, from, W, H, { dy: -0.14 * u, alpha: 1 - 0.75 * u });
      drawShowLayer(c, to, W, H, { dy: 1 - u });
      return;
    }
    if (anim === 'left') {
      var l = easing('slide')(p);
      drawShowLayer(c, from, W, H, { dx: -l });
      drawShowLayer(c, to, W, H, { dx: 1 - l });
      return;
    }
    // zoom - the Ken-Burns hand-off: in 1.32 -> 1 (ease-out), out 1 -> .82 (ease-in)
    var zi = easing('easeOut')(p);
    var zo = easing('easeIn')(p);
    drawShowLayer(c, from, W, H, { scale: 1 - 0.18 * zo, alpha: 1 - zo });
    drawShowLayer(c, to, W, H, { scale: 1.32 - 0.32 * zi, alpha: p <= 0.6 ? easing('easeOut')(p / 0.6) : 1 });
  }

  function renderShowToVideo(setup, onStep) {
    return new Promise(function (resolve, reject) {
      var W = 1280, H = 720;                       // the studio stage is 16:9
      var canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      var g = canvas.getContext('2d');
      var sched = showSchedule(setup);
      var photos = setup.photos;
      var anim = photos.length > 1 ? sched.animation : 'none';
      var totalMs = sched.total;

      Promise.all(photos.map(loadImageForShow)).then(function (imgs) {
        var audioEl = null, actx = null, rafId = 0, settled = false;
        var audioLive = false, started = false, armTimer = 0, t0 = 0, srcNode = null;
        var cleanup = function () {
          cancelAnimationFrame(rafId);
          try { if (srcNode) { srcNode.stop(); } } catch (e) {}
          try { if (audioEl) { audioEl.pause(); } } catch (e) {}
          try { if (actx && actx.close) actx.close(); } catch (e) {}
        };
        var closeTracks = function () {
          try { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e2) {}
        };
        var stream;
        try { stream = canvas.captureStream(30); } catch (e) { reject(e); return; }

        // The song is read once and decoded to an AudioBuffer BEFORE the film
        // starts, then replayed from memory. Driving the recorder from a live
        // <audio> element instead makes Chromium release the music in bursts
        // while the file is still buffering, which lands a stuttering, mostly
        // silent soundtrack inside the MP4. A buffer source shares the picture
        // clock exactly: it opens on the very first frame, keeps playing across
        // every transition, loops when the studio's own loop switch is on (a
        // song shorter than the show) and is cut on the last held picture (a
        // song longer than it) - the same behaviour as the live deck.
        var buildBufferAudio = function () {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC || !setup.audio || !setup.audio.url) return Promise.reject(new Error('no sound path'));
          actx = new AC();
          return fetch(resolveAppUrl(setup.audio.url)).then(function (r) {
            if (!r.ok) throw new Error('the song could not be read');
            return r.blob();
          }).then(function (blob) {
            if (blob.size > 120 * 1024 * 1024) throw new Error('that track is too heavy to hold in memory');
            return blob.arrayBuffer ? blob.arrayBuffer() : blob;
          }).then(function (ab) {
            return new Promise(function (ok, bad) {
              var p = actx.decodeAudioData(ab, ok, bad);
              if (p && p.then) p.then(ok, bad);
            });
          }).then(function (buf) {
            var gain = actx.createGain();
            gain.gain.value = Math.max(0, Math.min(1, (Number(setup.volume) || 80) / 100));
            var dest = actx.createMediaStreamDestination();
            gain.connect(dest);
            gain.connect(actx.destination);        // the editor hears the export too
            dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
            srcNode = actx.createBufferSource();
            srcNode.buffer = buf;
            if (setup.audio.loop !== false && buf.duration > 0.2) {
              srcNode.loop = true;
              srcNode.loopStart = 0;
              srcNode.loopEnd = buf.duration;
            }
            srcNode.connect(gain);
            return buf;
          });
        };

        // Last resort for a track this browser refuses to decode here: the live
        // element graph. The music can then join late, so the clock waits for it.
        var buildElementAudio = function () {
          try {
            audioEl = new Audio();
            audioEl.src = resolveAppUrl(setup.audio.url);
            audioEl.loop = setup.audio.loop !== false;
            audioEl.preload = 'auto';
            audioEl.crossOrigin = 'anonymous';
            var AC2 = window.AudioContext || window.webkitAudioContext;
            if (AC2) {
              actx = new AC2();
              if (actx.state === 'suspended' && actx.resume) actx.resume();
              var node = actx.createMediaElementSource(audioEl);
              var gain2 = actx.createGain();
              gain2.gain.value = Math.max(0, Math.min(1, (Number(setup.volume) || 80) / 100));
              var dest2 = actx.createMediaStreamDestination();
              node.connect(gain2);
              gain2.connect(dest2);
              gain2.connect(actx.destination);
              dest2.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
            }
          } catch (e) { audioEl = null; /* no sound graph: the video still carries the images */ }
          return !!audioEl;
        };

        var mime = pickRecMime();
        var rec;
        try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 3500000 } : undefined); }
        catch (e) { cleanup(); closeTracks(); reject(e); return; }

        var parts = [];
        rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) parts.push(ev.data); };
        rec.onerror = function (ev) {
          if (settled) return; settled = true;
          cleanup(); closeTracks();
          reject((ev && ev.error) || new Error('Recording failed.'));
        };
        rec.onstop = function () {
          if (settled) return; settled = true;
          cleanup(); closeTracks();
          var asked = String((rec && rec.mimeType) || mime || 'video/webm').split(';')[0];
          var guess = asked.indexOf('mp4') !== -1 ? 'mp4' : 'webm';
          sniffBlob(new Blob(parts, { type: 'video/' + guess })).then(function (sn) {
            // the bytes win over every claim: name the file after what it is
            var ext = sn.ext || guess;
            resolve({
              blob: new Blob(parts, { type: 'video/' + ext }),
              ext: ext,
              container: sn.container || ext,
              brand: sn.brand || '',
              seconds: Math.round(totalMs / 1000),
              audio: audioLive,
              codec: asked,
              ms: totalMs
            });
          });
        };

        // one frame of the show, on the studio's own timeline
        var paint = function (t) {
          g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
          var idx = 0, i;
          for (i = sched.slots.length - 1; i >= 0; i--) { if (t >= sched.slots[i]) { idx = i; break; } }
          var since = t - sched.slots[idx];
          if (idx === 0 || anim === 'none' || since >= sched.wipe) drawShowLayer(g, imgs[idx], W, H, {});
          else drawHandoff(g, imgs[idx - 1], imgs[idx], since / sched.wipe, W, H, anim);
        };

        // picture and sound share one clock: begin() opens the recorder and the
        // decoded song on the same beat, so the file cannot drift against the show
        var begin = function () {
          if (started) return;
          started = true;
          clearTimeout(armTimer);
          t0 = performance.now();
          if (srcNode) {
            try { srcNode.start(actx.currentTime + 0.005); } catch (e) {}   // same clock as the first frame
          }
          var draw = function (now) {
            var t = now - t0;
            paint(t);
            onStep(Math.min(Math.round(t / 1000), Math.round(totalMs / 1000)), Math.round(totalMs / 1000));
            if (t >= totalMs) {
              try { rec.stop(); } catch (e) {
                if (!settled) { settled = true; cleanup(); closeTracks(); reject(e); }
              }
              return;
            }
            rafId = requestAnimationFrame(draw);
          };
          try { rec.start(250); } catch (e) {
            if (!settled) { settled = true; cleanup(); closeTracks(); reject(e); }
            return;
          }
          rafId = requestAnimationFrame(draw);
        };

        if (!setup.audio || !setup.audio.url) { begin(); return; }
        // Happy path: the track is already in memory, so the clock and the music
        // start together and the recorded audio is sample-accurate.
        buildBufferAudio().then(function () {
          audioLive = true;
          if (actx.state !== 'running' && actx.resume) {
            actx.resume().then(function () { begin(); }, function () { begin(); });
            setTimeout(begin, 1500);
            return;
          }
          begin();
        }, function () {
          // The browser would not decode this track here. Fall back to the live
          // element graph: a full-length song file needs a moment to buffer, so
          // the clock opens on its own "playing" event, never on a short timer,
          // and the track is caught up if it still joins late.
          try { if (actx && actx.close) actx.close(); } catch (e) {}
          actx = null; srcNode = null;
          if (!buildElementAudio()) { begin(); return; }
          var onFlow = function () {
            audioLive = true;
            if (!started) { begin(); return; }
            var lag = (performance.now() - t0) / 1000;
            var d = Number(audioEl.duration);
            if (lag > 0.35 && isFinite(d) && d > 0) {
              try { audioEl.currentTime = audioEl.loop ? lag % d : Math.min(lag, d); } catch (e) {}
            }
          };
          audioEl.addEventListener('playing', onFlow);
          audioEl.addEventListener('error', function () { if (!audioLive) begin(); });
          armTimer = setTimeout(function () { if (!audioLive) begin(); }, 12000);
          try {
            var pl = audioEl.play();
            if (pl && pl['catch']) pl['catch'](function () { /* silent show is still a show */ });
          } catch (e) {}
        });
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

    var onSaved = function (data, asVideo, secs, vid) {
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
        ? 'Exported "' + title + '" as a real ' + (vid && vid.ext ? vid.ext.toUpperCase() : 'MP4') + ' video (' +
          secs + 's, ' + ((vid && vid.blob ? vid.blob.size / 1048576 : 0).toFixed(1)) + ' MB, post #' + data.post_id +
          '): ' + setup.photos.length + ' images in order' +
          (vid && vid.audio ? ' with the song' : (setup.audio ? ' (the browser kept the track silent)' : ' without sound')) +
          '. It lives in the long-video section now - press Edit show on its card to work on it again.'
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
      say('Exporting the video - loading the images and the song into the recorder...', 'playing');
      return renderShowToVideo(setup, function (sec, tot) {
        if (sec !== lastSec) {
          lastSec = sec;
          say('Exporting the video - recording the show frame by frame: ' + sec + ' of ' + tot + 's (keep this tab in front).', 'playing');
        }
      }).then(function (vid) {
        say('Exporting the video - uploading the real ' + vid.ext.toUpperCase() + ' file (' + (vid.blob.size / 1048576).toFixed(1) + ' MB, ' + vid.seconds + 's)...', 'playing');
        return uploadVideoChunks(vid.blob, token, function (p) {
          if (p >= lastPct + 10 || p === 100) {
            lastPct = p;
            say('Exporting the video - uploaded ' + p + '%', 'playing');
          }
        }).then(function () { return vid; });
      }).then(function (vid) {
        var fd = baseFd();
        fd.set('media_url', '');                        // the chunked file is the media
        fd.set('thumbnail_url', cover);                 // the first image becomes the poster
        fd.append('duration_seconds', String(vid.seconds));
        // A show is a long production on purpose: it must land in the app's
        // existing Cinema / long-video section and play in the existing long
        // video player, whatever its length (a short reel is only ever made
        // when the upload itself does not state a type).
        fd.append('media_type', 'long_video');
        fd.append('chunk_upload_id', token);            // same token: upload + publish dedupe
        fd.append('chunk_total_size', String(vid.blob.size));
        fd.append('chunk_original_name', 'slideshow_' + token.slice(0, 8) + '.' + vid.ext);
        return postCreate(fd).then(function (data) { onSaved(data, true, vid.seconds, vid); });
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

  // Everything a saved show needs back on the studio: the sequence, the cadence,
  // the transition family, the volume and the song. "Play" and "Edit" both start
  // here, so a reopened show is always the show that was saved.
  function applyShowToStudio(show) {
    var N = window.AsyvSlideshow;
    if (!N || !show) return false;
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
    return true;
  }

  function playShow(show, autoplayRoll) {
    if (!applyShowToStudio(show)) return;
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

  // A show that was exported as a long video is handed back to the studio for
  // another pass: the project opens paused, so the video card keeps being the
  // thing that plays and the editable sequence stays available separately.
  function loadShowForEditing(show) {
    if (!applyShowToStudio(show)) { say('The Slideshow Studio is not available here.', 'error'); return; }
    currentShowId = show.id;
    setTimeout(function () { thumbsQuiet = null; }, 350);
    say('"' + (show.title || 'This show') + '" is open in the Studio again (' + show.photos.length +
      ' photos, ' + Math.round((show.setup && show.setup.intervalMs) || 5000) / 1000 + 's each) - edit it and press Save to Feed for a new long video.', 'idle');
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
    // the one control the studio already had now states what it truly does:
    // a real video file is cut and published as a long production
    $('asyvsslxSave').title = canRenderVideo()
      ? 'Export this show as a real MP4 video (images, transitions, timing and music) and publish it as a long production - the project stays editable'
      : 'Save this slideshow to the feed (this browser cannot record a video, so the editable show is published)';

    var inTitle = $('asyvsslxTitle');
    if (inTitle) {
      inTitle.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); publishShow(); }
      });
    }
  }

  // ---------------------------------------------------------------- feed card chip
  // The feed hands a card its post in either shape: openPhotoModal(123) or
  // openPhotoModal({"id":123, ...}). Read the id from both, so the add-on can
  // never go blind to a saved show because the page changed its markup.
  function cardPostId(card) {
    var oc = String(card.getAttribute('onclick') || '');
    var m = /Modal\(\s*(\d+)/.exec(oc);
    if (m) return Number(m[1]);
    m = /[{",\s]id["']?\s*:\s*["']?(\d+)/.exec(oc);
    return m ? Number(m[1]) : 0;
  }

  function enhanceCards() {
    // 1) the editable slideshow post: a cover photo the studio can reopen
    document.querySelectorAll('#mainContentArea .photo-exhibition-card').forEach(function (card) {
      if (card.dataset.asyvsslxDone) return;
      var pid = cardPostId(card);
      if (!pid) return;
      var post = cache[pid];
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

    // 2) a show that was exported as a real production: the card plays the file,
    //    this chip hands the same editable project back to the studio (the card
    //    itself is never re-purposed - the click stops here, below the theatre)
    document.querySelectorAll('#mainContentArea .yt-video-card').forEach(function (card) {
      if (card.dataset.asyvsslxDone) return;
      var pid2 = cardPostId(card);
      if (!pid2) return;
      var post2 = cache[pid2];
      if (!post2) return;
      var show2 = photosFromPost(post2);
      if (!show2) return;

      card.dataset.asyvsslxDone = '1';
      var frame2 = card.querySelector('.yt-thumb-container');
      if (!frame2) return;

      var chip2 = el('button', 'asyvsslx-chip asyvsslx-chip-video');
      chip2.type = 'button';
      chip2.title = 'Open this exported show in the Slideshow Studio and edit it again ('
        + show2.photos.length + ' photos)';
      chip2.innerHTML = ICON_STACK + ' Edit show';
      chip2.addEventListener('click', function (e) {
        e.stopPropagation();
        e.preventDefault();
        loadShowForEditing(show2);
      });
      frame2.appendChild(chip2);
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
    },
    edit: function (id) {
      for (var i = 0; i < registry.length; i++) {
        if (registry[i].id === Number(id)) { loadShowForEditing(registry[i]); return true; }
      }
      return false;
    },
    // everything a reviewer can check without pressing a single button: the
    // recorder the browser will use, the studio cadence, the transition maths
    // and the real container of any finished file
    debug: {
      mime: pickRecMime,
      schedule: showSchedule,
      sniff: sniffContainer,
      sniffBlob: sniffBlob,
      easing: easing,
      handoff: drawHandoff,
      render: renderShowToVideo
    }
  };
})();
