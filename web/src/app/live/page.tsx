import type { Metadata } from 'next';
import { LivePage } from '@/client/components/live/LivePage';

export const metadata: Metadata = { title: 'Live Streams — ASYVMEDIA' };

/** Canonical /live?stream_id=<id> (defaults to the latest live stream). */
export default async function LiveIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ stream_id?: string | string[] }>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.stream_id) ? params.stream_id[0] : params.stream_id;
  return <LivePage streamId={raw ?? null} />;
}
