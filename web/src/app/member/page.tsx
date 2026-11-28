import type { Metadata } from 'next';
import { StudioPage } from '@/client/components/studio/StudioPage';

export const metadata: Metadata = { title: 'ASYVMEDIA — Creator Studio' };

/** Canonical route for member.php; /studio remains as a convenience alias. */
export default function MemberPage() {
  return <StudioPage />;
}
