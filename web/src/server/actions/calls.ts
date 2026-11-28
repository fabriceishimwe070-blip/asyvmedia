import { prisma } from '@/lib/db';
import { ApiError } from '@/lib/http';
import { requireMemberOrAdmin } from '@/lib/auth';
import { int, randomToken, text, timeAgoShort } from '@/lib/utils';
import { serialize } from '@/lib/serialize';
import type { ActionContext, ActionHandler } from '../types';

async function party(id: number) {
  const user = await prisma.users.findUnique({ where: { id } });
  if (!user) throw new ApiError('User not found.', 404);
  return user;
}

function brief(user: { id: number; name: string; avatar: string }) {
  return { id: user.id, name: user.name, avatar: user.avatar };
}

async function callPayload(callId: number, ctx: ActionContext) {
  const call = await prisma.calls.findUnique({ where: { id: callId } });
  if (!call) throw new ApiError('Call record not found.', 404);
  const caller = await party(call.caller_id);
  const receiver = await party(call.receiver_id);
  void ctx;
  return {
    success: true,
    call_id: call.id,
    call_type: call.call_type,
    message: 'Call recorded. Voice and video calling is not available in this local deployment.',
    caller: brief(caller),
    receiver: brief(receiver),
  };
}

export const initiateCall: ActionHandler = async (ctx) => {
  const { user, input } = ctx;
  const me = requireMemberOrAdmin(user);
  const receiverId = int(input.receiver_id);
  if (receiverId <= 0 || receiverId === me.id) throw new ApiError('Invalid receiver specified.', 400);
  const receiver = await prisma.users.findUnique({ where: { id: receiverId } });
  if (!receiver || !['member', 'admin'].includes(receiver.role)) {
    throw new ApiError('User is not available for private calls.', 404);
  }
  try {
    const cutoff = new Date(Date.now() - 45_000);
    await prisma.calls.updateMany({
      where: {
        status: 'ringing',
        created_at: { lt: cutoff },
        OR: [{ caller_id: me.id }, { receiver_id: me.id }],
      },
      data: { status: 'cancelled', ended_at: new Date() },
    });
    const callType = text(input.call_type, 10) === 'audio' ? 'audio' : 'video';
    const roomName = `asyv_call_${me.id}_${receiverId}_${randomToken(6).slice(0, 12)}`;
    const call = await prisma.calls.create({
      data: {
        room_name: roomName,
        caller_id: me.id,
        receiver_id: receiverId,
        call_type: callType,
        status: 'ringing',
      },
    });
    await prisma.notifications.create({
      data: {
        user_id: receiverId,
        sender_id: me.id,
        type: 'call',
        title: callType === 'video' ? 'Incoming Video Call' : 'Incoming Voice Call',
        message: `${me.name} is calling you (${callType} call)...`,
        link: `index.php?call=${call.id}`,
      },
    });
    return await callPayload(call.id, ctx);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(`Failed to initiate call: ${error instanceof Error ? error.message : String(error)}`, 500);
  }
};

export const checkIncomingCall: ActionHandler = async ({ user }) => {
  if (!user || !['member', 'admin'].includes(user.role)) return { has_call: false };
  try {
    const cutoff = new Date(Date.now() - 45_000);
    await prisma.calls.updateMany({
      where: { status: 'ringing', created_at: { lt: cutoff } },
      data: { status: 'missed', ended_at: new Date() },
    });
    const call = await prisma.calls.findFirst({
      where: { receiver_id: user.id, status: 'ringing', created_at: { gte: cutoff } },
      orderBy: { id: 'desc' },
    });
    if (!call) return { has_call: false };
    const caller = await prisma.users.findUnique({ where: { id: call.caller_id } });
    return {
      has_call: true,
      call: {
        id: call.id,
        room_name: call.room_name,
        caller_id: call.caller_id,
        caller_name: caller?.name ?? 'Unknown caller',
        caller_avatar: caller?.avatar ?? '',
        call_type: call.call_type,
        created_at: call.created_at.toISOString(),
      },
    };
  } catch (error) {
    return { has_call: false, error: error instanceof Error ? error.message : String(error) };
  }
};

export const acceptCall: ActionHandler = async (ctx) => {
  const me = requireMemberOrAdmin(ctx.user);
  const callId = int(ctx.input.call_id);
  if (callId <= 0) throw new ApiError('Invalid call specified.', 400);
  const call = await prisma.calls.findUnique({ where: { id: callId } });
  if (!call) throw new ApiError('Call record not found.', 404);
  if (call.receiver_id !== me.id) {
    throw new ApiError('Unauthorized: you are not the intended recipient of this call.', 403);
  }
  if (call.status !== 'ringing') {
    throw new ApiError(`Call is no longer available (status: ${call.status}).`, 400);
  }
  await prisma.calls.update({
    where: { id: callId },
    data: { status: 'accepted', started_at: new Date() },
  });
  return await callPayload(callId, ctx);
};

export const rejectCall: ActionHandler = async ({ user, input }) => {
  const me = requireMemberOrAdmin(user);
  const callId = int(input.call_id);
  if (callId <= 0) throw new ApiError('Invalid call specified.', 400);
  const call = await prisma.calls.findUnique({ where: { id: callId } });
  if (call && call.caller_id === me.id) {
    await prisma.calls.update({ where: { id: callId }, data: { status: 'cancelled', ended_at: new Date() } });
  } else if (call && call.receiver_id === me.id) {
    await prisma.calls.update({ where: { id: callId }, data: { status: 'rejected', ended_at: new Date() } });
  }
  return { success: true };
};

export const endCall: ActionHandler = async ({ user, input }) => {
  const me = requireMemberOrAdmin(user);
  const callId = int(input.call_id);
  if (callId <= 0) throw new ApiError('Invalid call specified.', 400);
  const call = await prisma.calls.findUnique({ where: { id: callId } });
  if (call && (call.caller_id === me.id || call.receiver_id === me.id)) {
    const seconds = call.started_at
      ? Math.max(0, Math.floor((Date.now() - call.started_at.getTime()) / 1000))
      : 0;
    await prisma.calls.update({
      where: { id: callId },
      data: { status: 'ended', ended_at: new Date(), duration_seconds: seconds },
    });
  }
  return { success: true };
};

export const getCallStatus: ActionHandler = async ({ user, url }) => {
  const me = requireMemberOrAdmin(user);
  const callId = int(url.searchParams.get('call_id'));
  if (callId <= 0) throw new ApiError('Invalid call specified.', 400);
  const call = await prisma.calls.findFirst({
    where: { id: callId, OR: [{ caller_id: me.id }, { receiver_id: me.id }] },
  });
  if (!call) throw new ApiError('Call not found or unauthorized.', 404);
  const caller = await prisma.users.findUnique({ where: { id: call.caller_id } });
  const receiver = await prisma.users.findUnique({ where: { id: call.receiver_id } });
  return {
    call: {
      ...serialize(call),
      caller_name: caller?.name,
      caller_avatar: caller?.avatar,
      receiver_name: receiver?.name,
      receiver_avatar: receiver?.avatar,
    },
  };
};

export const getCallHistory: ActionHandler = async ({ user }) => {
  if (!user || !['member', 'admin'].includes(user.role)) return { calls: [] };
  const calls = await prisma.calls.findMany({
    where: { OR: [{ caller_id: user.id }, { receiver_id: user.id }] },
    orderBy: { id: 'desc' },
    take: 30,
  });
  const enriched = await Promise.all(
    calls.map(async (call) => {
      const partnerId = call.caller_id === user.id ? call.receiver_id : call.caller_id;
      const partner = await prisma.users.findUnique({ where: { id: partnerId } });
      return {
        ...serialize(call),
        direction: call.caller_id === user.id ? 'outgoing' : 'incoming',
        partner_id: partnerId,
        partner_name: partner?.name ?? 'Unknown',
        partner_avatar: partner?.avatar ?? '',
      };
    }),
  );
  return { calls: enriched };
};

export function callTimeAgo(value: Date | null) {
  return timeAgoShort(value);
}
