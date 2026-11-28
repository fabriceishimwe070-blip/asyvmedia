'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { api, errorMessage } from '@/client/api';
import { useApp } from '@/client/AppContext';
import { ThemeSelector } from '@/client/components/ThemeSelector';

type LoginRole = 'member' | 'admin' | 'public';

const SHOW_DEMO_LOGINS = process.env.NEXT_PUBLIC_SHOW_DEMO_LOGINS === '1';

function normalizeRole(value: string | null): LoginRole {
  if (value === 'admin' || value === 'public' || value === 'member') return value;
  return 'member';
}

/** The API keeps the legacy PHP redirect strings; map them to app routes. */
function destinationForRedirect(redirect: unknown, role: LoginRole): string {
  if (role === 'admin') return '/admin';
  const raw = typeof redirect === 'string' ? redirect.trim() : '';
  if (raw.includes('admin.php')) return '/admin';
  if (raw.includes('member.php')) return '/member';
  return role === 'public' ? '/' : '/member';
}

export function LoginPage() {
  const searchParams = useSearchParams();
  const { user } = useApp();

  const initialRole = normalizeRole(searchParams.get('role'));
  const [currentRole, setCurrentRole] = useState<LoginRole>(initialRole);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [publicName, setPublicName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setCurrentRole(initialRole);
  }, [initialRole]);

  const demoLabel =
    currentRole === 'admin'
      ? 'Admin: admin123 / Password: 123456'
      : 'Creator: Elena Vance (@elenavance) / Password: 123456';

  function switchLoginRole(role: LoginRole) {
    setCurrentRole(role);
  }

  function fillDemoCreds() {
    if (currentRole === 'admin') {
      setUsername('admin123');
      setPassword('123456');
    } else {
      setUsername('elenavance');
      setPassword('123456');
    }
  }

  async function handleAuthSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    const u = username.trim();
    const p = password;
    try {
      const action = currentRole === 'admin' ? 'admin_login' : 'login';
      const data = await api<{ redirect?: string }>(action, {
        username: u,
        identifier: u,
        password: p,
      });
      window.location.href = destinationForRedirect(data.redirect ?? 'member.php', currentRole);
    } catch (err) {
      window.alert(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePublicAuthSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api('public_login', { name: publicName.trim() });
      window.location.href = '/';
    } catch (err) {
      window.alert(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <header className="yt-header">
        <div className="header-left">
          <Link href="/" className="brand-badge">
            <div className="brand-logo-icon">A</div>
            <div>
              <span className="brand-title">ASYVMEDIA</span>
              <span className="brand-region-tag">AUTHENTICATION</span>
            </div>
          </Link>
        </div>

        <div className="header-right">
          <ThemeSelector loggedIn={Boolean(user)} />
          <Link href="/" className="icon-button">← Back to Feed</Link>
        </div>
      </header>

      <div className="auth-container">
        <div className="auth-card">
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <h1 style={{ fontSize: 24, fontWeight: 900, color: 'white' }}>Sign in to ASYVMEDIA</h1>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>Choose your role access level</p>
          </div>

          <div className="role-switcher-grid">
            <button
              type="button"
              className={`role-btn ${currentRole === 'member' ? 'active' : ''}`}
              id="tabRoleMember"
              onClick={() => switchLoginRole('member')}
            >
              🎬 Media Creator
            </button>
            <button
              type="button"
              className={`role-btn ${currentRole === 'admin' ? 'active' : ''}`}
              id="tabRoleAdmin"
              onClick={() => switchLoginRole('admin')}
            >
              🛡️ Admin
            </button>
            <button
              type="button"
              className={`role-btn ${currentRole === 'public' ? 'active' : ''}`}
              id="tabRolePublic"
              onClick={() => switchLoginRole('public')}
            >
              👥 Viewer
            </button>
          </div>

          {SHOW_DEMO_LOGINS ? (
            <div className="demo-creds-box" id="demoCredsBox" style={{ display: currentRole === 'public' ? 'none' : 'block' }}>
              <div style={{ fontWeight: 800, color: 'white', marginBottom: 2 }}>⚡ One-Click Demo Access</div>
              <div id="demoCredsLabel">{demoLabel}</div>
              <button type="button" className="demo-fill-btn" onClick={fillDemoCreds}>Auto-Fill These Credentials</button>
            </div>
          ) : null}

          <form
            id="authFormStandard"
            style={{ display: currentRole === 'public' ? 'none' : 'block' }}
            onSubmit={handleAuthSubmit}
          >
            <div className="form-group">
              <label className="form-label" htmlFor="loginUsername">Username or Email</label>
              <input
                type="text"
                id="loginUsername"
                name="username"
                className="form-input"
                placeholder="username or email"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="loginPassword">Password</label>
              <input
                type="password"
                id="loginPassword"
                name="password"
                className="form-input"
                placeholder="••••••••"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, fontSize: 12 }}>
              <span style={{ color: 'var(--text-dim)', fontSize: 11 }}>Password assistance</span>
              <Link href="/forgot-password" style={{ color: 'var(--ig-pink)', fontWeight: 700, textDecoration: 'none' }}>Forgot password?</Link>
            </div>
            <button
              type="submit"
              id="btnSubmitAuth"
              className="btn-ig-gradient"
              style={{ width: '100%', justifyContent: 'center', padding: 12, marginTop: 4 }}
              disabled={submitting}
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>

          <form
            id="authFormPublic"
            style={{ display: currentRole === 'public' ? 'block' : 'none' }}
            onSubmit={handlePublicAuthSubmit}
          >
            <div className="form-group">
              <label className="form-label" htmlFor="publicNameInput">Your Name</label>
              <input
                type="text"
                id="publicNameInput"
                name="name"
                className="form-input"
                placeholder="e.g. Alex Rivera"
                required
                value={publicName}
                onChange={(e) => setPublicName(e.target.value)}
                autoComplete="name"
              />
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 12 }}>
              Public viewers only enter their name to like, comment, and save media.
            </p>
            <button
              type="submit"
              className="btn-ig-gradient"
              style={{ width: '100%', justifyContent: 'center', padding: 12 }}
              disabled={submitting}
            >
              {submitting ? 'Signing In...' : 'Start Exploring as Viewer'}
            </button>
          </form>

          <div style={{ textAlign: 'center', marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>Creator accounts are created by the administrator.</span>
          </div>
        </div>
      </div>
    </>
  );
}
