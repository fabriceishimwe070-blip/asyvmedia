<?php
// ==========================================================
// ASYVMEDIA THEME BOOT  (additive include - one line per page)
// ----------------------------------------------------------
// Emitted inside <head> BEFORE the stylesheets so a returning
// visitor never sees a flash of the wrong theme:
//   * reads the account's saved choice (or the visitor's own
//     localStorage copy) and sets html[data-theme] immediately
//   * links the additive theme layer
//   * exposes the preference to theme.js
// Nothing in this file alters existing markup, CSS or logic.
// ==========================================================

$asyvThemeUser = function_exists('getCurrentUser') ? getCurrentUser() : null;

$asyvThemeModes = ['light', 'dark', 'system'];
$asyvThemeAccents = ['brand', 'sky', 'emerald', 'amber', 'rose', 'violet'];

$asyvThemeMode = $asyvThemeUser && in_array($asyvThemeUser['role'], ['admin', 'member', 'public'], true)
    ? (string)($asyvThemeUser['theme_mode'] ?? '')
    : '';
if (!in_array($asyvThemeMode, $asyvThemeModes, true)) {
    $asyvThemeMode = '';
}

$asyvThemeAccent = (string)($asyvThemeUser['theme_accent'] ?? '');
if (!in_array($asyvThemeAccent, $asyvThemeAccents, true)) {
    $asyvThemeAccent = '';
}

$asyvThemeLoggedIn = !empty($asyvThemeUser['id']);
?>
  <script>
    /* Applied before the first paint: the saved look is already on <html>
       when the stylesheets load, so there is no flash of the wrong theme. */
    (function (d) {
      var MODE = <?= json_encode($asyvThemeMode) ?>;      // what the account row holds
      var ACCENT = <?= json_encode($asyvThemeAccent) ?>;  // what the account row holds
      var LOGGED = <?= $asyvThemeLoggedIn ? 'true' : 'false' ?>;
      var local = '', localAccent = '';
      try { local = window.localStorage.getItem('asyvth_mode') || ''; } catch (e) {}
      try { localAccent = window.localStorage.getItem('asyvth_accent') || ''; } catch (e) {}
      /* A signed-in account is the source of truth; a visitor relies on
         their own localStorage copy. Same order theme.js uses. */
      var stored = (LOGGED && MODE) ? MODE
        : ((local === 'light' || local === 'dark' || local === 'system') ? local : MODE);
      var accent = (LOGGED && ACCENT) ? ACCENT
        : (localAccent || ACCENT);
      var dark = true;
      try { dark = !!(window.matchMedia && !window.matchMedia('(prefers-color-scheme: light)').matches); } catch (e) {}
      var theme = stored === 'light' ? 'light' : (stored === 'system' && !dark ? 'light' : '');
      var root = d.documentElement;
      if (theme) root.setAttribute('data-theme', theme);
      if (accent && accent !== 'brand') root.setAttribute('data-accent', accent);
      window.ASYV_THEME = { mode: stored, accent: accent, server_mode: MODE, server_accent: ACCENT };
      window.ASYV_LOGGED_IN = LOGGED;
    })(document);
  </script>
  <link rel="stylesheet" href="theme.css">
  <script src="theme.js" defer></script>
