import type { Metadata } from 'next';
import { FeedPage } from '@/client/components/FeedPage';

export const metadata: Metadata = { title: 'ASYVMEDIA — Village Cinema, Vertical Shorts & Monetization' };

export default function HomePage() {
  return <FeedPage />;
}
