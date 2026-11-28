import type { Metadata } from 'next';
import { AdminMembersPage } from '@/client/components/admin/AdminMembersPage';

export const metadata: Metadata = { title: 'Register Members — ASYVMEDIA Admin' };

export default function AdminMembersRoutePage() {
  return <AdminMembersPage />;
}
