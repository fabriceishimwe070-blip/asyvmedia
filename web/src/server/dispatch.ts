import type { ActionContext, ActionHandler } from './types';
import { withErrors, ok } from '@/lib/http';
import * as auth from './actions/auth';
import * as posts from './actions/posts';
import * as uploads from './actions/uploads';
import * as chat from './actions/chat';
import * as calls from './actions/calls';
import * as live from './actions/live';
import * as money from './actions/money';
import * as admin from './actions/admin';
import * as transcode from './actions/transcode';
import * as downloads from './actions/downloads';
import * as password from './actions/password';

const actions: Record<string, ActionHandler> = {
  // Auth / theme
  get_current_user: auth.getCurrentUser,
  login_public: auth.loginPublic,
  public_login: auth.loginPublic,
  admin_login: auth.adminLogin,
  login: auth.memberLogin,
  member_login: auth.memberLogin,
  member_register: auth.memberRegister,
  logout: auth.logout,
  set_theme: auth.setTheme,

  // Feed / posts
  get_posts: posts.getPosts,
  get_post_details: posts.getPostDetails,
  create_post: posts.createPost,
  upload_post: posts.createPost,
  delete_post: posts.deletePost,
  set_post_visibility: posts.setPostVisibility,
  record_view: posts.recordView,
  toggle_like: posts.toggleLike,
  toggle_dislike: posts.toggleDislike,
  toggle_subscribe: posts.toggleSubscribe,
  toggle_follow: posts.toggleFollow,
  toggle_watch_later: posts.toggleWatchLater,
  get_comments: posts.getComments,
  add_comment: posts.addComment,

  // Upload infrastructure
  upload_info: uploads.uploadInfo,
  upload_chunk: uploads.uploadChunk,
  upload_status: uploads.uploadStatus,
  import_media_url: uploads.importMediaUrl,

  // Chat / notifications
  get_chat_contacts: chat.getChatContacts,
  get_messages: chat.getMessages,
  send_message: chat.sendMessage,
  send_voice_note: chat.sendVoiceNote,
  get_unread_message_count: chat.getUnreadMessageCount,
  get_notifications: chat.getNotifications,
  mark_notifications_read: chat.markNotificationsRead,

  // Calls
  initiate_call: calls.initiateCall,
  check_incoming_call: calls.checkIncomingCall,
  accept_call: calls.acceptCall,
  reject_call: calls.rejectCall,
  end_call: calls.endCall,
  get_call_status: calls.getCallStatus,
  get_call_history: calls.getCallHistory,

  // Live
  get_live_streams: live.getLiveStreams,
  get_live_stream_details: live.getLiveStreamDetails,
  join_live_stream: live.joinLiveStream,
  get_broadcaster_token: live.getBroadcasterToken,
  create_live_stream: live.createLiveStream,
  upload_live_frame: live.uploadLiveFrame,
  upload_live_chunk: live.uploadLiveChunk,
  live_signal_send: live.liveSignalSend,
  live_signal_poll: live.liveSignalPoll,
  end_live_stream: live.endLiveStream,
  save_ended_live_stream: live.saveEndedLiveStream,
  get_live_chat: live.getLiveChat,
  send_live_chat: live.sendLiveChat,
  send_super_chat: live.sendSuperChat,
  heartbeat_live_viewer: live.heartbeatLiveViewer,

  // Monetization / studio
  get_creator_monetization_overview: money.getCreatorMonetizationOverview,
  apply_for_monetization: money.applyForMonetization,
  request_creator_payout: money.requestCreatorPayout,
  send_super_thanks: money.sendSuperThanks,
  send_flowers: money.sendFlowers,
  get_member_dashboard_data: money.getMemberDashboardData,
  update_member_profile: money.updateMemberProfile,

  // Admin
  admin_get_stats: admin.adminGetStats,
  admin_get_financial_overview: admin.adminGetFinancialOverview,
  admin_process_payout: admin.adminProcessPayout,
  admin_get_users: admin.adminGetUsers,
  admin_create_member: admin.adminCreateMember,
  admin_delete_user: admin.adminDeleteUser,
  admin_get_audit_logs: admin.adminGetAuditLogs,
  admin_send_broadcast: admin.adminSendBroadcast,
  admin_list_download_requests: admin.adminListDownloadRequests,
  admin_decide_download_request: admin.adminDecideDownloadRequest,
  admin_download_logs: admin.adminDownloadLogs,
  request_download_access: admin.requestDownloadAccess,

  // Transcode
  media_engine_status: transcode.mediaEngineStatus,
  transcode_status: transcode.transcodeStatus,
  transcode_run: transcode.transcodeRun,
  transcode_retry: transcode.transcodeRetry,
  admin_get_transcode_queue: transcode.adminGetTranscodeQueue,
  admin_process_transcode_queue: transcode.adminProcessTranscodeQueue,
  admin_transcode_backfill: transcode.adminTranscodeBackfill,

  // Downloads
  get_download_access: downloads.getDownloadAccess,
  download_post: downloads.downloadPost,

  // Password recovery (replaces the direct PHP form handler)
  request_password_code: password.requestPasswordCode,
  request_code: password.requestPasswordCode,
  reset_password: password.resetPassword,
  reset_pass: password.resetPassword,
};

export const API_ACTIONS = Object.keys(actions);

export async function dispatch(ctx: ActionContext): Promise<Response> {
  return withErrors(async () => {
    const action = String(ctx.input.action ?? ctx.url.searchParams.get('action') ?? '');
    const handler = actions[action];
    if (!handler) {
      return ok({ error: `Action unrecognized: ${action || '(none)'}` }, 404);
    }
    const result = await handler(ctx);
    return result instanceof Response ? result : ok(result);
  });
}
