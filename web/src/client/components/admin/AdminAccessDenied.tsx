'use client';

import Link from 'next/link';

export function AdminAccessDenied() {
  return (
    <div className="admin-container" style={{ paddingTop: 48, paddingBottom: 48 }}>
      <div className="admin-section" style={{ maxWidth: 720, margin: '0 auto', textAlign: 'center' }}>
        <div style={{ fontSize: 40, marginBottom: 12 }}>🛡️</div>
        <h1 style={{ fontSize: 24, fontWeight: 900, color: 'white', marginBottom: 10 }}>
          Administrator Access Required
        </h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: 20, fontSize: 14 }}>
          This area is reserved for ASYVMEDIA administrators. Please sign in with an admin account to continue.
        </p>
        <Link href="/login?role=admin" className="btn-ig-gradient" style={{ display: 'inline-flex', textDecoration: 'none' }}>
          Sign in as Admin
        </Link>
      </div>
    </div>
  );
}
