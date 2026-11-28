import { prisma } from '@/lib/db';
import { randomToken } from '@/lib/utils';

export async function recordCreatorRevenue(params: {
  creatorId: number;
  contentId?: number | null;
  contentType: string;
  grossAmount: number;
  creatorSharePct: number;
  platformSharePct: number;
  referenceTxId: string;
  notes?: string;
}) {
  const round4 = (n: number) => Math.round(n * 10000) / 10000;
  const creatorAmount = round4(params.grossAmount * (params.creatorSharePct / 100));
  const platformAmount = round4(params.grossAmount * (params.platformSharePct / 100));
  const eventUuid = `REV-${randomToken(8).slice(0, 4)}-${randomToken(6).slice(0, 4)}-${randomToken(6).slice(0, 4)}`;

  await prisma.creator_revenue_events.create({
    data: {
      event_uuid: eventUuid,
      creator_id: params.creatorId,
      organization_id: 1,
      content_id: params.contentId ?? null,
      content_type: params.contentType,
      reference_transaction_id: params.referenceTxId,
      gross_amount: params.grossAmount,
      platform_share_percentage: params.platformSharePct,
      platform_share_amount: platformAmount,
      creator_share_percentage: params.creatorSharePct,
      creator_share_amount: creatorAmount,
      net_creator_amount: creatorAmount,
      currency: 'USD',
      status: 'confirmed',
      notes: params.notes || null,
    },
  });

  const existing = await prisma.creator_monetization.findUnique({ where: { creator_id: params.creatorId } });
  if (existing) {
    await prisma.creator_monetization.update({
      where: { id: existing.id },
      data: {
        total_estimated_earnings: { increment: creatorAmount },
        confirmed_earnings: { increment: creatorAmount },
        available_payout: { increment: creatorAmount },
      },
    });
  } else {
    await prisma.creator_monetization.create({
      data: {
        creator_id: params.creatorId,
        organization_id: 1,
        status: 'approved',
        total_estimated_earnings: creatorAmount,
        confirmed_earnings: creatorAmount,
        available_payout: creatorAmount,
      },
    });
  }

  const allowedSources = ['advertisement', 'super_chat', 'super_thanks', 'channel_membership'];
  const sourceType = allowedSources.includes(params.contentType) ? params.contentType : 'advertisement';
  await prisma.platform_revenue.create({
    data: {
      organization_id: 1,
      revenue_source: sourceType,
      source_reference_id: params.referenceTxId,
      gross_amount: params.grossAmount,
      platform_amount: platformAmount,
      creator_payout_obligation: creatorAmount,
      net_platform_profit: platformAmount,
    },
  });

  return { eventUuid, creatorAmount, platformAmount };
}
