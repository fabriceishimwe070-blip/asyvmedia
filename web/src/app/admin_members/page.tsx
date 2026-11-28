import type { Metadata } from 'next';
import { AdminMembersPage } from '@/client/components/admin/AdminMembersPage';

export const metadata: Metadata = { title: 'Register Members — ASYVMEDIA Admin' };

/** Legacy admin_members.php alias; /admin/members is the canonical route. */
export default function LegacyAdminMembersPage() {
  return <AdminMembersPage />;
}
