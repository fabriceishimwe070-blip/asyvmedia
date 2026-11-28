import type { Metadata } from 'next';
import { SlideshowRoute } from '@/client/components/slideshow/SlideshowRoute';

export const metadata: Metadata = { title: 'Slideshow Studio — ASYVMEDIA' };

export default function SlideshowPage() {
  return <SlideshowRoute />;
}
