/* ============================================================
   ASYVMEDIA THEME CONTROLLER (add-on, ES5, no dependencies)
   ------------------------------------------------------------
   Owns three things and nothing else:
     1. resolve  - stored preference (localStorage for everybody,
                   the account row for logged-in users) -> light/dark
     2. apply    - sets html[data-theme] / html[data-accent] only
     3. persist  - remembers the choice and mirrors it into the account

   Nothing here touches media playback, uploads, feeds or any existing
   handler: it only reads and writes two attributes on <html>.
   ============================================================ */
(function (window, document) {
  'use strict';

  var LS_MODE = 'asyvth_mode';
  var LS_ACCENT = 'asyvth_accent';
  var MODES = ['light', 'dark', 'system'];
  var ACCENTS = ['brand', 'sky', 'emerald', 'amber', 'rose', 'violet'];
  var mq = null;
  try { mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null; } catch (e) { mq = null; }

  function readLS(key) {
    try { return window.localStorage.getItem(key) || ''; } catch (e) { return ''; }
  }
  function writeLS(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* private mode */ }
  }

  // The server hands the account's own choice through window.ASYV_THEME
  // (see theme_head.php). A visitor's pick lives only in localStorage and
  // is carried into the account the first time they sign in.
  //   server_mode / server_accent : exactly what the account row holds
  //   mode / accent               : what this page should paint
  // For a signed-in account the row wins, so the same look follows the
  // person onto a different browser or device.
  function serverValue(key) {
    var v = (window.ASYV_THEME || {})[key] || '';
    return v;
  }
  function storedMode() {
    var srv = serverValue('server_mode');
    if (window.ASYV_LOGGED_IN && MODES.indexOf(srv) !== -1) {
      writeLS(LS_MODE, srv);
      return srv;
    }
    var local = readLS(LS_MODE);
    if (MODES.indexOf(local) !== -1) return local;
    return MODES.indexOf(srv) !== -1 ? srv : '';
  }
  function storedAccent() {
    var srv = serverValue('server_accent');
    if (window.ASYV_LOGGED_IN && ACCENTS.indexOf(srv) !== -1) {
      writeLS(LS_ACCENT, srv);
      return srv;
    }
    var local = readLS(LS_ACCENT);
    if (ACCENTS.indexOf(local) !== -1) return local;
    return ACCENTS.indexOf(srv) !== -1 ? srv : '';
  }

  function systemPrefersDark() {
    return !!(mq && mq.matches);
  }

  // light | dark - what the CSS actually needs
  function resolveTheme(mode) {
    mode = MODES.indexOf(mode) !== -1 ? mode : storedMode();
    if (mode === 'light') return 'light';
    if (mode === 'dark') return 'dark';
    if (mode === 'system') return systemPrefersDark() ? 'dark' : 'light';
    return '';   // never chosen: the original ASYVMEDIA look
  }

  function apply(animate) {
    var root = document.documentElement;
    var theme = resolveTheme();
    var accent = storedAccent();

    if (animate) {
      root.classList.add('asyvth-switching');
      window.setTimeout(function () { root.classList.remove('asyvth-switching'); }, 420);
    }

    // 'dark' is what the site already is, so the attribute is only needed
    // for light; removing it never changes anything visually in dark.
    if (theme === 'light') root.setAttribute('data-theme', 'light');
    else root.removeAttribute('data-theme');

    if (accent && accent !== 'brand') root.setAttribute('data-accent', accent);
    else root.removeAttribute('data-accent');

    syncUi(theme, accent);
    return theme;
  }

  // Keep every selector on the page honest about the current state.
  function syncUi(theme, accent) {
    var chosen = storedMode() || '';
    var opts = document.querySelectorAll('[data-asyvth-mode]');
    for (var i = 0; i < opts.length; i++) {
      var m = opts[i].getAttribute('data-asyvth-mode');
      opts[i].setAttribute('aria-pressed', m === chosen ? 'true' : 'false');
      opts[i].classList.toggle('is-current', m === chosen);
    }
    var sw = document.querySelectorAll('[data-asyvth-accent]');
    for (var j = 0; j < sw.length; j++) {
      var a = sw[j].getAttribute('data-asyvth-accent');
      sw[j].setAttribute('aria-pressed', a === (accent || 'brand') ? 'true' : 'false');
    }
    var dots = document.querySelectorAll('.asyvth-dot');
    for (var k = 0; k < dots.length; k++) {
      dots[k].style.display = chosen ? 'none' : 'inline-block';
    }
    var hints = document.querySelectorAll('[data-asyvth-follows]');
    for (var l = 0; l < hints.length; l++) {
      hints[l].textContent = theme === 'light' ? 'Your device is in light mode' : 'Your device is in dark mode';
    }
  }

  function persist(mode, accent) {
    if (mode) writeLS(LS_MODE, mode);
    if (accent) writeLS(LS_ACCENT, accent);
    pushToAccount(mode, accent);
  }

  // Logged-in browsers keep the choice in the account row so it survives
  // logout, another device and next week. Visitors simply keep localStorage.
  function postPrefs(fd) {
    try {
      fetch('api.php?action=set_theme', { method: 'POST', body: fd }).catch(function () {});
    } catch (e) { /* the local copy already saved the choice */ }
  }

  function pushToAccount(mode, accent) {
    if (!window.ASYV_LOGGED_IN) return;
    var fd = new FormData();
    if (mode) fd.append('theme_mode', mode);
    if (accent) fd.append('theme_accent', accent);
    if (mode || accent) postPrefs(fd);
  }

  // "Use the default look" has to blank the account row too, otherwise the
  // server would hand the old theme back on the next page load.
  function clearAccountPrefs() {
    if (!window.ASYV_LOGGED_IN) return;
    var fd = new FormData();
    fd.append('theme_mode', '');
    fd.append('theme_accent', '');
    postPrefs(fd);
  }

  function setMode(mode, accent, animate, scope) {
    if (MODES.indexOf(mode) === -1 && mode) return;
    if (ACCENTS.indexOf(accent) === -1 && accent) return;
    persist(mode, accent);
    var theme = apply(animate !== false);
    say('Look saved - ' + labelOf(storedMode()) + '.', '', scope);
    return theme;
  }

  function labelOf(mode) {
    return mode === 'light' ? 'Light theme'
      : mode === 'dark' ? 'Dark theme'
      : mode === 'system' ? 'System theme (' + (systemPrefersDark() ? 'dark' : 'light') + ')'
      : 'Default';
  }

  // A page can carry two selectors (header + settings), so the note is
  // written into the panel the user actually used.
  function say(text, kind, scope) {
    var box = null;
    try {
      if (scope && scope.closest) box = scope.closest('.asyvth-wrap');
      else if (scope && scope.querySelector) box = scope;
    } catch (e) { box = null; }
    var node = box && box.querySelector ? box.querySelector('.asyvth-status') : document.querySelector('.asyvth-status');
    if (node) { node.textContent = text; node.className = 'asyvth-note asyvth-status' + (kind === 'error' ? ' asyvth-err' : ''); }
  }

  // ---------------------------------------------------------------- panel wiring
  function closeAllPanels(except) {
    var panels = document.querySelectorAll('.asyvth-panel:not(.asyvth-inline)');
    for (var i = 0; i < panels.length; i++) {
      if (panels[i] !== except) panels[i].classList.remove('is-open');
    }
  }

  function onClick(e) {
    var t = e.target;
    while (t && t !== document) {
      if (t.getAttribute && t.hasAttribute && t.hasAttribute('data-asyvth-toggle')) {
        e.preventDefault();
        var wrap = t.closest ? t.closest('.asyvth-wrap') : null;
        var panel = wrap ? wrap.querySelector('.asyvth-panel') : document.getElementById('asyvthPanel');
        if (panel) { panel.classList.toggle('is-open'); }
        return;
      }
      if (t.getAttribute && t.hasAttribute && t.hasAttribute('data-asyvth-mode')) {
        e.preventDefault();
        setMode(t.getAttribute('data-asyvth-mode'), '', true, t);
        closeAllPanels(null);
        return;
      }
      if (t.getAttribute && t.hasAttribute && t.hasAttribute('data-asyvth-accent')) {
        e.preventDefault();
        setMode('', t.getAttribute('data-asyvth-accent'), true, t);
        return;
      }
      if (t.getAttribute && t.hasAttribute && t.hasAttribute('data-asyvth-reset')) {
        e.preventDefault();
        try { window.localStorage.removeItem(LS_MODE); window.localStorage.removeItem(LS_ACCENT); } catch (err) {}
        clearAccountPrefs();
        apply(true);
        say('Back to the classic ASYVMEDIA look.', '', t);
        return;
      }
      t = t.parentNode;
    }
  }

  function onDocDown(e) {
    var wrap = e.target.closest ? e.target.closest('.asyvth-wrap') : null;
    if (!wrap) closeAllPanels(null);
  }

  function onKey(e) {
    if (e.key === 'Escape') closeAllPanels(null);
  }

  // OS appearance flips while "system" is chosen
  function onSystemChange() {
    if (storedMode() === 'system') { apply(true); syncUi(resolveTheme(), storedAccent()); }
  }

  function init() {
    apply(false);
    document.addEventListener('click', onClick, true);
    document.addEventListener('click', onDocDown, false);
    document.addEventListener('keydown', onKey, false);
    if (mq) {
      if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
      else if (mq.addListener) mq.addListener(onSystemChange);
    }
    window.addEventListener('storage', function (ev) {
      if (ev && (ev.key === LS_MODE || ev.key === LS_ACCENT || ev.key === null)) apply(true);
    });

    // A visitor who chose a look and then signed in: hand it to the account once.
    var srv = (window.ASYV_THEME || {});
    if (window.ASYV_LOGGED_IN && !srv.server_mode && readLS(LS_MODE)) {
      pushToAccount(readLS(LS_MODE), readLS(LS_ACCENT) || '');
    }
  }

  window.AsyvTheme = {
    modes: MODES,
    accents: ACCENTS,
    apply: function () { return apply(true); },
    set: setMode,
    current: function () { return { mode: storedMode() || '', accent: storedAccent() || 'brand', theme: resolveTheme() }; },
    label: labelOf
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window, document);
