import type { Metadata } from 'next';
import { ForgotPasswordPage } from '@/client/components/auth/ForgotPasswordPage';

export const metadata: Metadata = { title: 'Creator Password Recovery — ASYVMEDIA' };

export default function Page() {
  return <ForgotPasswordPage />;
}
