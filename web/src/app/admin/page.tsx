import type { Metadata } from 'next';
import { AdminPage } from '@/client/components/admin/AdminPage';

export const metadata: Metadata = { title: 'Admin Super-Control Center — ASYVMEDIA' };

export default function AdminRoutePage() {
  return <AdminPage />;
}
