export const THEME_MODES = ['light', 'dark', 'system'] as const;
export const THEME_ACCENTS = ['brand', 'sky', 'emerald', 'amber', 'rose', 'violet'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export type ThemeAccent = (typeof THEME_ACCENTS)[number];

const LS_MODE = 'asyvth_mode';
const LS_ACCENT = 'asyvth_accent';

declare global {
  interface Window {
    ASYV_THEME?: { server_mode?: string; server_accent?: string; mode?: string; accent?: string };
    ASYV_LOGGED_IN?: boolean;
    ASYV_ROLE?: string;
  }
}

function read(key: string): string {
  try {
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function write(key: string, value: string): void {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    // Private browsing: the page still paints correctly, it just will not persist.
  }
}

export function currentTheme(): { mode: ThemeMode | ''; accent: ThemeAccent; theme: 'light' | 'dark' } {
  if (typeof window === 'undefined') return { mode: '', accent: 'brand', theme: 'dark' };
  const server = window.ASYV_THEME || {};
  const loggedIn = Boolean(window.ASYV_LOGGED_IN);
  const serverMode = server.server_mode && THEME_MODES.includes(server.server_mode as ThemeMode)
    ? (server.server_mode as ThemeMode)
    : '';
  const serverAccent = server.server_accent && THEME_ACCENTS.includes(server.server_accent as ThemeAccent)
    ? (server.server_accent as ThemeAccent)
    : '';
  const localMode = read(LS_MODE);
  const localAccent = read(LS_ACCENT);
  const mode = (loggedIn && serverMode) || (THEME_MODES.includes(localMode as ThemeMode) ? (localMode as ThemeMode) : '') || serverMode;
  const accent = (loggedIn && serverAccent) || (THEME_ACCENTS.includes(localAccent as ThemeAccent) ? (localAccent as ThemeAccent) : '') || serverAccent || 'brand';
  const prefersDark = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const theme = mode === 'light' ? 'light' : mode === 'system' ? (prefersDark ? 'dark' : 'light') : 'dark';
  return { mode, accent, theme };
}

export function applyTheme(animate = true): { mode: ThemeMode | ''; accent: ThemeAccent; theme: 'light' | 'dark' } {
  const state = currentTheme();
  const root = document.documentElement;
  if (state.theme === 'light') root.setAttribute('data-theme', 'light');
  else root.removeAttribute('data-theme');
  if (state.accent !== 'brand') root.setAttribute('data-accent', state.accent);
  else root.removeAttribute('data-accent');
  if (animate) {
    root.classList.add('asyvth-switching');
    window.setTimeout(() => root.classList.remove('asyvth-switching'), 420);
  }
  document.querySelectorAll<HTMLElement>('[data-asyvth-mode]').forEach((node) => {
    const active = node.dataset.asyvthMode === state.mode;
    node.setAttribute('aria-pressed', active ? 'true' : 'false');
    node.classList.toggle('is-current', active);
  });
  document.querySelectorAll<HTMLElement>('[data-asyvth-accent]').forEach((node) => {
    node.setAttribute('aria-pressed', node.dataset.asyvthAccent === state.accent ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLElement>('.asyvth-dot').forEach((node) => {
    node.style.display = state.mode ? 'none' : 'inline-block';
  });
  document.querySelectorAll<HTMLElement>('[data-asyvth-follows]').forEach((node) => {
    node.textContent = state.theme === 'light' ? 'Your device is in light mode' : 'Your device is in dark mode';
  });
  return state;
}

async function saveToAccount(mode: string, accent: string, clear = false): Promise<void> {
  if (!window.ASYV_LOGGED_IN) return;
  const form = new FormData();
  if (clear) {
    form.append('theme_mode', '');
    form.append('theme_accent', '');
  } else {
    if (mode) form.append('theme_mode', mode);
    if (accent) form.append('theme_accent', accent);
  }
  try {
    await fetch('/api?action=set_theme', { method: 'POST', body: form, credentials: 'same-origin' });
  } catch {
    // The local preference and optimistic shadow stay authoritative for this device.
  }
}

// currentTheme() treats the server values as authoritative while signed in, so
// update that shadow before applying. Otherwise a click is ignored until the
// async save finishes, and Reset never takes effect at all.
function syncThemeShadow(mode: ThemeMode | '', accent: ThemeAccent | '', clear = false): void {
  window.ASYV_THEME = window.ASYV_THEME || {};
  if (clear) {
    window.ASYV_THEME.server_mode = '';
    window.ASYV_THEME.server_accent = '';
    return;
  }
  if (mode) window.ASYV_THEME.server_mode = mode;
  if (accent) window.ASYV_THEME.server_accent = accent;
}

export function setTheme(mode: ThemeMode | '', accent: ThemeAccent | ''): ReturnType<typeof applyTheme> {
  if (mode) write(LS_MODE, mode);
  if (accent) write(LS_ACCENT, accent);
  syncThemeShadow(mode, accent);
  void saveToAccount(mode, accent);
  const state = applyTheme(true);
  window.dispatchEvent(new CustomEvent('asyv-theme-change'));
  return state;
}

export function resetTheme(): ReturnType<typeof applyTheme> {
  write(LS_MODE, '');
  write(LS_ACCENT, '');
  syncThemeShadow('', '', true);
  void saveToAccount('', '', true);
  const state = applyTheme(true);
  window.dispatchEvent(new CustomEvent('asyv-theme-change'));
  return state;
}

/** Runs before hydration so the first painted frame already has the right theme. */
export const themeBootScript = `
(function(){
  var keys = { mode: 'asyvth_mode', accent: 'asyvth_accent' };
  var modes = ['light','dark','system'];
  var accents = ['brand','sky','emerald','amber','rose','violet'];
  function get(k){ try { return localStorage.getItem(k) || ''; } catch(e){ return ''; } }
  var server = window.ASYV_THEME || {};
  var logged = !!window.ASYV_LOGGED_IN;
  var mode = (logged && modes.indexOf(server.server_mode||'') !== -1) ? server.server_mode
    : (modes.indexOf(get(keys.mode)) !== -1 ? get(keys.mode) : (server.server_mode||''));
  var accent = (logged && accents.indexOf(server.server_accent||'') !== -1) ? server.server_accent
    : (accents.indexOf(get(keys.accent)) !== -1 ? get(keys.accent) : (server.server_accent||''));
  var dark = mode === 'dark' || (mode === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  if (mode === 'light') document.documentElement.setAttribute('data-theme','light');
  if (accent && accent !== 'brand') document.documentElement.setAttribute('data-accent',accent);
})();
`;
