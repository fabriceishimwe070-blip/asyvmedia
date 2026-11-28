import type { Metadata } from 'next';
import { LivePage } from '@/client/components/live/LivePage';

export const metadata: Metadata = { title: 'Live Stream — ASYVMEDIA' };

/** /live/[id] renders the same page as /live?stream_id=<id>. */
export default async function LiveStreamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LivePage streamId={id} />;
}
