import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginPage } from '@/client/components/auth/LoginPage';

export const metadata: Metadata = { title: 'Sign In — ASYVMEDIA Studio' };

export default function Page() {
  return (
    <Suspense fallback={<div className="auth-container"><div className="auth-card">Loading...</div></div>}>
      <LoginPage />
    </Suspense>
  );
}
