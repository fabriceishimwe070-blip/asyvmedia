'use client';

import { useEffect, useRef, useState } from 'react';
import { applyTheme, currentTheme, resetTheme, setTheme, type ThemeAccent, type ThemeMode } from '../theme';

const SWATCHES: Array<{ key: ThemeAccent; color: string; title: string }> = [
  { key: 'brand', color: '#cc2366', title: 'Cinema Brand (as it is today)' },
  { key: 'sky', color: '#38bdf8', title: 'Sky Blue' },
  { key: 'emerald', color: '#34d399', title: 'Emerald' },
  { key: 'amber', color: '#f59e0b', title: 'Amber' },
  { key: 'rose', color: '#f43f5e', title: 'Rose' },
  { key: 'violet', color: '#a78bfa', title: 'Violet' },
];

const ICONS = {
  sun: (
    <svg className="asyvth-ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l1.41 1.41" /></svg>
  ),
  moon: (
    <svg className="asyvth-ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>
  ),
  system: (
    <svg className="asyvth-ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" /></svg>
  ),
  check: (
    <svg className="asyvth-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
  ),
  trigger: (
    <svg className="asyvth-ico" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" stroke="none" /></svg>
  ),
  reset: (
    <svg className="asyvth-ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
  ),
};

export function ThemeSelector({ inline = false, loggedIn }: { inline?: boolean; loggedIn?: boolean }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  // Server rendering cannot read localStorage or the boot script, so start
  // with the same neutral state on both sides and adopt the real theme after
  // hydration. applyTheme() updates the DOM attributes before paint.
  const [state, setState] = useState<{ mode: ThemeMode | ''; accent: ThemeAccent }>({ mode: '', accent: 'brand' });

  useEffect(() => {
    const sync = () => {
      setState(currentTheme());
      applyTheme(false);
    };
    sync();
    // Creator Studio renders a header popup and an inline selector at once.
    // Keep both in step when either one is used.
    window.addEventListener('asyv-theme-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('asyv-theme-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const modes: Array<{ key: ThemeMode; icon: React.ReactNode; label: string; sub: React.ReactNode }> = [
    { key: 'light', icon: ICONS.sun, label: 'Light', sub: 'Bright surfaces, dark text' },
    { key: 'dark', icon: ICONS.moon, label: 'Dark', sub: 'The classic ASYVMEDIA night studio' },
    { key: 'system', icon: ICONS.system, label: 'System', sub: <span data-asyvth-follows>Your device decides</span> },
  ];

  return (
    <div ref={wrapRef} className={`asyvth-wrap${inline ? ' asyvth-wrap-inline' : ''}`}>
      {!inline && (
        <button
          type="button"
          className="icon-button asyvth-trigger"
          data-asyvth-toggle
          aria-haspopup="true"
          title="Appearance: light, dark or follow your device"
          style={{ padding: '8px 10px' }}
          onClick={() => setOpen((value) => !value)}
        >
          {ICONS.trigger}
          <span className="asyvth-dot" aria-hidden="true" />
        </button>
      )}
      <div
        className={`asyvth-panel${inline ? ' asyvth-inline' : ''}${open && !inline ? ' is-open' : ''}`}
        role="group"
        aria-label="Theme settings"
      >
        {inline && <div className="asyvth-head" style={{ paddingTop: 0 }}>Appearance</div>}
        <div className="asyvth-opts">
          {modes.map((mode) => (
            <button
              type="button"
              key={mode.key}
              className="asyvth-opt"
              data-asyvth-mode={mode.key}
              aria-pressed={state.mode === mode.key ? 'true' : 'false'}
              onClick={() => {
                setState(setTheme(mode.key, '') || currentTheme());
                setOpen(false);
              }}
            >
              {mode.icon}
              <span>{mode.label}<span className="asyvth-sub">{mode.sub}</span></span>
              {ICONS.check}
            </button>
          ))}
        </div>
        <div className="asyvth-head">Accent</div>
        <div className="asyvth-swatches">
          {SWATCHES.map((swatch) => (
            <button
              type="button"
              key={swatch.key}
              className="asyvth-swatch"
              data-asyvth-accent={swatch.key}
              title={swatch.title}
              aria-label={swatch.title}
              aria-pressed={state.accent === swatch.key ? 'true' : 'false'}
              style={{ background: swatch.color }}
              onClick={() => setState(setTheme('', swatch.key) || currentTheme())}
            />
          ))}
        </div>
        <div className="asyvth-opts" style={{ marginTop: 8 }}>
          <button
            type="button"
            className="asyvth-opt"
            data-asyvth-reset
            onClick={() => {
              setState(resetTheme() || currentTheme());
              setOpen(false);
            }}
          >
            {ICONS.reset}
            <span>Use the default look</span>
          </button>
        </div>
        <p className="asyvth-note asyvth-status">
          {loggedIn ? 'Saved on this device and inside your account.' : 'Saved on this device - sign in to keep it everywhere.'}
        </p>
      </div>
    </div>
  );
}
