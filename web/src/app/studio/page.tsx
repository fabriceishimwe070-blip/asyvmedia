import type { Metadata } from 'next';
import { StudioPage } from '@/client/components/studio/StudioPage';

export const metadata: Metadata = { title: 'ASYVMEDIA — Creator Studio' };

export default function Page() {
  return <StudioPage />;
}
