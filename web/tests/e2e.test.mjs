import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://localhost:3001';
const TEST_PASSWORD = 'E2ePass123!';

async function api(action, options = {}) {
  const {
    method = 'GET',
    query = {},
    payload = {},
    cookie = '',
    form = null,
    headers = {},
    raw = false,
  } = options;
  const url = new URL(`${BASE}/api`);
  url.searchParams.set('action', action);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  const requestHeaders = { ...headers };
  if (cookie) requestHeaders.cookie = cookie;
  let body;
  if (form) {
    body = form;
  } else if (method !== 'GET') {
    requestHeaders['content-type'] = 'application/json';
    body = JSON.stringify({ ...payload, action });
  }
  const response = await fetch(url, { method, headers: requestHeaders, body });
  if (raw) return response;
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: response.status, data, headers: response.headers, text };
}

function cookieOf(result) {
  const raw = result.headers.get('set-cookie');
  if (!raw) throw new Error('Expected a Set-Cookie header');
  return raw.split(';')[0];
}

function assertOk(result, label) {
  assert.ok(
    result.status >= 200 && result.status < 300,
    `${label}: HTTP ${result.status} ${typeof result.data === 'string' ? result.data : JSON.stringify(result.data)}`,
  );
  return result.data;
}

async function login(identifier, password) {
  const result = await api('login', { method: 'POST', payload: { identifier, password } });
  assertOk(result, `login ${identifier}`);
  return cookieOf(result);
}

const stamp = Date.now().toString().slice(-9);
const memberUsername = `e2e_${stamp}`;
const memberEmail = `${memberUsername}@example.test`;
const viewerName = `E2E Viewer ${stamp}`;
const localMediaRel = 'uploads/e2e-download.txt';
const localMediaAbs = path.resolve(process.cwd(), '..', 'uploads', 'e2e-download.txt');

test('end-to-end pages, API actions and workflows', async (t) => {
  let adminCookie = '';
  let memberCookie = '';
  let viewerCookie = '';
  let elenaCookie = '';
  let memberId = 0;
  let viewerId = 0;
  let createdPostId = 0;
  let callId = 0;
  let downloadRequestId = 0;

  try {
    // ---------------------------------------------------------------- pages
    const pageChecks = [
      ['/', /ASYVMEDIA/],
      ['/login', /Sign in to ASYVMEDIA/],
      ['/forgot-password', /Creator Password Recovery/],
      ['/member', /ASYVMEDIA/],
      ['/studio', /ASYVMEDIA/],
      ['/admin', /ASYVMEDIA/],
      ['/admin/members', /ASYVMEDIA/],
      ['/admin_members', /ASYVMEDIA/],
      ['/live', /Live Streams — ASYVMEDIA/],
      ['/live/1', /Live Stream — ASYVMEDIA/],
      ['/slideshow', /Slideshow Studio — ASYVMEDIA/],
    ];
    for (const [pagePath, pattern] of pageChecks) {
      const response = await fetch(`${BASE}${pagePath}`);
      const html = await response.text();
      assert.equal(response.status, 200, `${pagePath} returned ${response.status}`);
      assert.match(html, pattern, `${pagePath} did not contain expected content`);
    }
    t.diagnostic(`checked ${pageChecks.length} routes`);

    // Legacy endpoint alias and exact unknown-action response.
    const alias = await fetch(`${BASE}/api.php?action=get_current_user`);
    assert.equal(alias.status, 200);
    assert.equal((await alias.json()).user, null);
    const unknown = await api('definitely_not_an_action');
    assert.equal(unknown.status, 404);
    assert.match(unknown.data.error, /Action unrecognized/);

    // ----------------------------------------------------------------- auth
    const adminLogin = await api('admin_login', {
      method: 'POST',
      payload: { identifier: 'admin123', password: '123456' },
    });
    adminCookie = cookieOf(adminLogin);
    assertOk(adminLogin, 'admin_login');

    const badLogin = await api('login', {
      method: 'POST',
      payload: { identifier: 'admin123', password: 'wrong-password' },
    });
    assert.equal(badLogin.status, 401);
    assert.match(badLogin.data.error, /Invalid credentials/);

    const adminCreate = await api('admin_create_member', {
      method: 'POST',
      cookie: adminCookie,
      payload: {
        name: 'E2E Test Creator',
        username: memberUsername,
        email: memberEmail,
        password: TEST_PASSWORD,
        specialty: 'Verification Crew',
      },
    });
    const createdMember = assertOk(adminCreate, 'admin_create_member');
    memberId = Number(createdMember.user.id);
    assert.ok(memberId > 0);

    memberCookie = await login(memberUsername, TEST_PASSWORD);
    const current = assertOk(await api('get_current_user', { cookie: memberCookie }), 'get_current_user');
    assert.equal(current.user.role, 'member');
    assert.equal(current.user.username, memberUsername);

    const theme = assertOk(
      await api('set_theme', {
        method: 'POST',
        cookie: memberCookie,
        payload: { theme_mode: 'dark', theme_accent: 'sky' },
      }),
      'set_theme',
    );
    assert.equal(theme.stored, 'account');

    // ------------------------------------------------------- admin dashboards
    for (const [action, field] of [
      ['admin_get_stats', 'stats'],
      ['admin_get_financial_overview', 'payout_requests'],
      ['admin_get_users', 'users'],
      ['admin_get_audit_logs', 'logs'],
      ['admin_list_download_requests', 'requests'],
      ['admin_download_logs', 'downloads'],
      ['admin_get_transcode_queue', 'jobs'],
    ]) {
      const data = assertOk(await api(action, { cookie: adminCookie }), action);
      assert.ok(data[field] !== undefined, `${action} missing ${field}`);
    }
    const audit = assertOk(await api('admin_get_audit_logs', { cookie: adminCookie }), 'audit logs');
    assert.ok(audit.logs.length > 0, 'audit log insert failed');
    assert.ok(audit.logs.some((row) => row.action === 'admin_create_member'));

    // ------------------------------------------------------------------ feed
    const feed = assertOk(await api('get_posts', { query: { feed: 'all' } }), 'get_posts');
    assert.ok(Array.isArray(feed.posts) && feed.posts.length > 0);
    const details = assertOk(
      await api('get_post_details', { query: { id: 1 }, cookie: memberCookie }),
      'get_post_details',
    );
    assert.equal(Number(details.post.id), 1);
    assertOk(await api('record_view', { method: 'POST', cookie: memberCookie, payload: { post_id: 1 } }), 'record_view');
    const searched = assertOk(await api('get_posts', { query: { search: 'cinema' } }), 'search');
    assert.ok(Array.isArray(searched.posts));

    // -------------------------------------------------- test production/media
    await mkdir(path.dirname(localMediaAbs), { recursive: true });
    await writeFile(localMediaAbs, 'ASYVMEDIA end-to-end download verification\n', 'utf8');
    const localPost = assertOk(
      await api('create_post', {
        method: 'POST',
        cookie: memberCookie,
        payload: {
          title: `E2E Local Media ${stamp}`,
          description: 'Created by the automated verification suite.',
          category: 'Cinematic Reel',
          media_type: 'long_video',
          media_url: localMediaRel,
          visibility: 'draft',
        },
      }),
      'create_post draft',
    );
    createdPostId = Number(localPost.post_id);
    assert.ok(createdPostId > 0);
    assert.equal(localPost.visibility, 'draft');

    assertOk(
      await api('set_post_visibility', {
        method: 'POST',
        cookie: memberCookie,
        payload: { post_id: createdPostId, visibility: 'published' },
      }),
      'set_post_visibility',
    );
    const published = assertOk(
      await api('get_post_details', { query: { id: createdPostId }, cookie: memberCookie }),
      'published details',
    );
    assert.equal(published.post.visibility, 'published');

    const transcodeStatus = assertOk(
      await api('transcode_status', { query: { post_id: createdPostId } }),
      'transcode_status',
    );
    assert.ok(Array.isArray(transcodeStatus.renditions));
    assertOk(await api('media_engine_status'), 'media_engine_status');

    // Resumable chunk upload -> publish -> delete.
    const uploadId = stamp.padEnd(32, '0').slice(0, 32);
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    );
    const uploadForm = new FormData();
    uploadForm.append('upload_id', uploadId);
    uploadForm.append('offset', '0');
    uploadForm.append('chunk', new Blob([png], { type: 'image/png' }), 'e2e.png');
    const uploadChunk = await api('upload_chunk', {
      method: 'POST',
      cookie: memberCookie,
      form: uploadForm,
    });
    assertOk(uploadChunk, 'upload_chunk');
    const uploadStatus = assertOk(
      await api('upload_status', { method: 'POST', cookie: memberCookie, payload: { upload_id: uploadId } }),
      'upload_status',
    );
    assert.equal(uploadStatus.received, png.length);
    const blocked = await api('upload_chunk', {
      method: 'POST',
      cookie: memberCookie,
      headers: { origin: 'https://evil.example' },
      form: uploadForm,
    });
    assert.equal(blocked.status, 403, 'cross-origin upload should be blocked');

    const publishedImage = assertOk(
      await api('create_post', {
        method: 'POST',
        cookie: memberCookie,
        payload: {
          title: `E2E Uploaded Image ${stamp}`,
          category: 'Street',
          media_type: 'image',
          chunk_upload_id: uploadId,
          chunk_original_name: 'e2e.png',
          visibility: 'published',
        },
      }),
      'publish uploaded image',
    );
    const imagePostId = Number(publishedImage.post_id);
    assert.ok(imagePostId > 0);
    assertOk(
      await api('delete_post', { method: 'POST', cookie: memberCookie, payload: { post_id: imagePostId } }),
      'delete_post',
    );

    // Interactions on the local test production.
    for (const action of ['toggle_like', 'toggle_dislike', 'toggle_watch_later']) {
      assertOk(
        await api(action, { method: 'POST', cookie: memberCookie, payload: { post_id: createdPostId } }),
        action,
      );
    }
    assertOk(
      await api('toggle_subscribe', {
        method: 'POST',
        cookie: memberCookie,
        payload: { creator_id: 2, subscribed: 1 },
      }),
      'toggle_subscribe',
    );
    assertOk(
      await api('toggle_follow', { method: 'POST', cookie: memberCookie, payload: { following_id: 2 } }),
      'toggle_follow',
    );
    const comments = assertOk(
      await api('get_comments', { query: { post_id: createdPostId } }),
      'get_comments',
    );
    assert.ok(Array.isArray(comments.comments));
    const addedComment = assertOk(
      await api('add_comment', {
        method: 'POST',
        cookie: memberCookie,
        payload: { post_id: createdPostId, comment_text: 'Verification comment' },
      }),
      'add_comment',
    );
    assert.ok(addedComment.comment || addedComment.message);

    const flowers = assertOk(
      await api('send_flowers', {
        method: 'POST',
        cookie: memberCookie,
        payload: { post_id: createdPostId, quantity: 3, message: 'Verification flowers' },
      }),
      'send_flowers',
    );
    assert.equal(Number(flowers.flowers_count), 3);
    assertOk(
      await api('send_super_thanks', {
        method: 'POST',
        cookie: memberCookie,
        payload: { post_id: createdPostId, message: 'E2E appreciation' },
      }),
      'send_super_thanks',
    );

    // ------------------------------------------------------------------ chat
    elenaCookie = await login('elenavance', '123456');
    const sent = assertOk(
      await api('send_message', {
        method: 'POST',
        cookie: memberCookie,
        payload: { receiver_id: 2, message_text: `E2E message ${stamp}` },
      }),
      'send_message',
    );
    assert.ok(sent.message_id > 0);
    const contacts = assertOk(await api('get_chat_contacts', { cookie: elenaCookie }), 'get_chat_contacts');
    assert.ok(contacts.contacts.some((row) => Number(row.id) === memberId));
    const messages = assertOk(
      await api('get_messages', { query: { other_user_id: memberId }, cookie: elenaCookie }),
      'get_messages',
    );
    assert.ok(messages.messages.some((row) => String(row.message_text).includes(`E2E message ${stamp}`)));
    assert.ok(Number.isFinite(Number((await api('get_unread_message_count', { cookie: memberCookie })).data.unread_count ?? 0)));
    const notifications = assertOk(await api('get_notifications', { cookie: elenaCookie }), 'get_notifications');
    assert.ok(Array.isArray(notifications.notifications));
    assertOk(await api('mark_notifications_read', { method: 'POST', cookie: elenaCookie }), 'mark_notifications_read');
    assertOk(
      await api('admin_send_broadcast', {
        method: 'POST',
        cookie: adminCookie,
        payload: { message: `E2E broadcast ${stamp}`, link: '/' },
      }),
      'admin_send_broadcast',
    );

    // ----------------------------------------------------------------- calls
    // Call UI is removed, but the legacy API remains safe and records calls
    // without requesting any third-party token.
    const initiated = assertOk(
      await api('initiate_call', {
        method: 'POST',
        cookie: elenaCookie,
        payload: { receiver_id: memberId, call_type: 'video' },
      }),
      'initiate_call',
    );
    assert.ok(Number(initiated.call_id) > 0);
    const incoming = assertOk(
      await api('check_incoming_call', { cookie: memberCookie }),
      'check_incoming_call',
    );
    assert.equal(incoming.has_call, true);
    callId = Number(incoming.call.id);
    const accepted = assertOk(
      await api('accept_call', {
        method: 'POST',
        cookie: memberCookie,
        payload: { call_id: callId },
      }),
      'accept_call',
    );
    assert.match(String(accepted.message), /not available/i);
    const status = assertOk(
      await api('get_call_status', { query: { call_id: callId }, cookie: elenaCookie }),
      'get_call_status',
    );
    assert.equal(status.call.status, 'accepted');
    assertOk(await api('end_call', { method: 'POST', cookie: elenaCookie, payload: { call_id: callId } }), 'end_call');
    const history = assertOk(await api('get_call_history', { cookie: memberCookie }), 'get_call_history');
    assert.ok(history.calls.some((row) => Number(row.id) === callId));
    assertOk(
      await api('reject_call', { method: 'POST', cookie: memberCookie, payload: { call_id: 999999 } }),
      'reject_call missing call',
    );

    // ------------------------------------------------------------------ live
    const streams = assertOk(await api('get_live_streams'), 'get_live_streams');
    assert.ok(streams.streams.length > 0);
    const liveDetails = assertOk(
      await api('get_live_stream_details', { query: { stream_id: 1 } }),
      'get_live_stream_details',
    );
    assert.equal(Number(liveDetails.stream.id), 1);

    // Local live transport: chunk uploads are owner-only and viewers poll the
    // appended WebM bytes through the no-store media route.
    const unauthChunk = new FormData();
    unauthChunk.append('stream_id', '1');
    unauthChunk.append('is_append', '0');
    unauthChunk.append('video_chunk', new Blob(['NO AUTH'], { type: 'video/webm' }), 'chunk.webm');
    const rejectedChunk = await api('upload_live_chunk', { method: 'POST', form: unauthChunk });
    assert.equal(rejectedChunk.status, 401, 'chunk uploads require a member session');

    const chunkForm = new FormData();
    chunkForm.append('stream_id', '1');
    chunkForm.append('is_append', '0');
    chunkForm.append('mime_type', 'video/webm;codecs=vp8,opus');
    chunkForm.append('video_chunk', new Blob(['FAKEWEBM'], { type: 'video/webm' }), 'chunk.webm');
    const uploadedChunk = assertOk(
      await api('upload_live_chunk', { method: 'POST', cookie: adminCookie, form: chunkForm }),
      'upload_live_chunk',
    );
    const detailsAfterChunk = assertOk(
      await api('get_live_stream_details', { query: { stream_id: 1 } }),
      'get_live_stream_details after chunk',
    );
    assert.equal(detailsAfterChunk.stream.has_live_chunk, true);
    assert.ok(Number(detailsAfterChunk.stream.live_chunk_bytes) >= 8);
    assert.ok(Number(detailsAfterChunk.stream.live_chunk_version) > 0);
    assert.match(String(detailsAfterChunk.stream.live_mime_type), /^video\/webm/);
    const mediaPath = String(uploadedChunk.chunk_url).replace(/^uploads\//, '/media/');
    const rangedChunk = await fetch(`${BASE}${mediaPath}`, { headers: { Range: 'bytes=0-3' } });
    assert.equal(rangedChunk.status, 206, 'live chunks support byte ranges');
    assert.match(String(rangedChunk.headers.get('cache-control')), /no-store/);
    assert.equal(await rangedChunk.text(), 'FAKE');

    const joined = await api('live_signal_send', {
      method: 'POST',
      payload: { stream_id: 1, client_id: `e2e-${stamp}`, signal_type: 'test', signal_data: '{}' },
    });
    assertOk(joined, 'live_signal_send');
    const signals = assertOk(
      await api('live_signal_poll', {
        query: { stream_id: 1, for_role: 'broadcaster', client_id: `e2e-${stamp}`, after_id: 0 },
      }),
      'live_signal_poll',
    );
    assert.ok(signals.signals.length > 0);
    assertOk(
      await api('send_live_chat', {
        method: 'POST',
        cookie: memberCookie,
        payload: { stream_id: 1, message: `E2E live chat ${stamp}` },
      }),
      'send_live_chat',
    );
    const chat = assertOk(await api('get_live_chat', { query: { stream_id: 1 } }), 'get_live_chat');
    assert.ok(chat.chat.some((row) => String(row.message_text).includes(`E2E live chat ${stamp}`)));
    assertOk(
      await api('send_super_chat', {
        method: 'POST',
        cookie: memberCookie,
        payload: { stream_id: 1, color_tier: 'gold', message: 'E2E highlighted chat' },
      }),
      'send_super_chat',
    );
    const heartbeat = assertOk(
      await api('heartbeat_live_viewer', {
        method: 'POST',
        cookie: memberCookie,
        payload: { stream_id: 1, viewer_session_token: `e2e${stamp}` },
      }),
      'heartbeat_live_viewer',
    );
    assert.ok(Number(heartbeat.viewer_count) >= 1);
    const broadcasterToken = assertOk(
      await api('get_broadcaster_token', {
        method: 'POST',
        cookie: adminCookie,
        payload: { stream_id: 1 },
      }),
      'get_broadcaster_token',
    );
    assert.equal(broadcasterToken.transport, 'local_chunk');
    assert.equal(broadcasterToken.token, undefined);

    // ---------------------------------------------------------- monetization
    const overview = assertOk(
      await api('get_creator_monetization_overview', { cookie: memberCookie }),
      'get_creator_monetization_overview',
    );
    assert.equal(Number(overview.monetization.available_payout), 0);
    const application = assertOk(
      await api('apply_for_monetization', { method: 'POST', cookie: memberCookie }),
      'apply_for_monetization',
    );
    assert.equal(application.status, 'pending_review');
    const payout = await api('request_creator_payout', {
      method: 'POST',
      cookie: memberCookie,
      payload: { amount: 50, payout_account_details: 'E2E verification account' },
    });
    assert.equal(payout.status, 400, 'payouts cannot exceed recorded earnings');
    const financial = assertOk(
      await api('admin_get_financial_overview', { cookie: adminCookie }),
      'financial overview',
    );
    assert.ok(Array.isArray(financial.payout_requests));
    assertOk(await api('get_member_dashboard_data', { cookie: memberCookie }), 'get_member_dashboard_data');
    assertOk(
      await api('update_member_profile', {
        method: 'POST',
        cookie: memberCookie,
        payload: { bio: `E2E bio ${stamp}`, specialty: 'Verification Crew' },
      }),
      'update_member_profile',
    );

    // Profile photo can come from a local computer upload or an online URL.
    const avatarPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
      'base64',
    );
    const avatarForm = new FormData();
    avatarForm.append('bio', `E2E local photo ${stamp}`);
    avatarForm.append('avatar_file', new Blob([avatarPng], { type: 'image/png' }), 'avatar.png');
    const localPhoto = assertOk(
      await api('update_member_profile', { method: 'POST', cookie: memberCookie, form: avatarForm }),
      'update_member_profile local photo',
    );
    assert.match(String(localPhoto.user.avatar), /^uploads\/images\/avatar_\d+_\d+\.png$/);
    const avatarUrl = String(localPhoto.user.avatar).replace(/^uploads\//, '/media/');
    const urlForm = new FormData();
    urlForm.append('bio', `E2E online photo ${stamp}`);
    urlForm.append('avatar_url', avatarUrl);
    const onlinePhoto = assertOk(
      await api('update_member_profile', { method: 'POST', cookie: memberCookie, form: urlForm }),
      'update_member_profile online photo',
    );
    assert.equal(String(onlinePhoto.user.avatar), avatarUrl);
    const conflict = await api('update_member_profile', {
      method: 'POST',
      cookie: memberCookie,
      form: (() => {
        const conflictForm = new FormData();
        conflictForm.append('avatar_file', new Blob([avatarPng], { type: 'image/png' }), 'avatar.png');
        conflictForm.append('avatar_url', avatarUrl);
        return conflictForm;
      })(),
    });
    assert.equal(conflict.status, 400, 'a local file and a URL cannot be submitted together');

    // -------------------------------------------------------------- downloads
    const beforeAccess = assertOk(await api('get_download_access', { cookie: memberCookie }), 'download access before');
    assert.equal(beforeAccess.allowed, false);
    assert.equal(beforeAccess.status, 'none');
    const requestAccess = assertOk(
      await api('request_download_access', {
        method: 'POST',
        cookie: memberCookie,
        payload: { name: 'E2E Test Creator', email: memberEmail },
      }),
      'request_download_access',
    );
    assert.ok(requestAccess.success || requestAccess.request_id);
    const requests = assertOk(
      await api('admin_list_download_requests', { cookie: adminCookie }),
      'download requests',
    );
    const requestRow = requests.requests.find((row) => Number(row.user_id) === memberId);
    assert.ok(requestRow);
    downloadRequestId = Number(requestRow.id);
    assertOk(
      await api('admin_decide_download_request', {
        method: 'POST',
        cookie: adminCookie,
        payload: { request_id: downloadRequestId, decision: 'accepted', message: 'E2E approval' },
      }),
      'admin_decide_download_request',
    );
    const afterAccess = assertOk(await api('get_download_access', { cookie: memberCookie }), 'download access after');
    assert.equal(afterAccess.allowed, true);

    const mediaResponse = await fetch(`${BASE}/uploads/e2e-download.txt`);
    assert.equal(mediaResponse.status, 200);
    assert.match(await mediaResponse.text(), /ASYVMEDIA end-to-end/);
    const download = await api('download_post', {
      method: 'POST',
      cookie: memberCookie,
      payload: { post_id: createdPostId },
      raw: true,
    });
    assert.equal(download.status, 200, `download_post returned ${download.status}`);
    assert.match(download.headers.get('content-disposition') || '', /attachment; filename=/);
    assert.match(await download.text(), /ASYVMEDIA end-to-end/);
    const logs = assertOk(await api('admin_download_logs', { cookie: adminCookie }), 'download logs');
    assert.ok(logs.downloads.some((row) => Number(row.post_id) === createdPostId));

    // ------------------------------------------------------- password recovery
    const recovery = assertOk(
      await api('request_password_code', {
        method: 'POST',
        payload: { identifier: memberUsername },
      }),
      'request_password_code',
    );
    assert.match(String(recovery.code), /^\d{6}$/);
    assertOk(
      await api('reset_password', {
        method: 'POST',
        payload: {
          email: memberEmail,
          identifier: memberUsername,
          code: recovery.code,
          password: 'UpdatedPass123!',
        },
      }),
      'reset_password',
    );
    const relogin = await api('login', {
      method: 'POST',
      payload: { identifier: memberUsername, password: 'UpdatedPass123!' },
    });
    assertOk(relogin, 'login after password reset');
    memberCookie = cookieOf(relogin);

    const missingUser = await api('request_password_code', {
      method: 'POST',
      payload: { identifier: `missing_${stamp}` },
    });
    assert.equal(missingUser.status, 404);
    assert.equal(missingUser.data.error, 'No media creator found with that email or username.');
    const badCode = await api('reset_password', {
      method: 'POST',
      payload: { email: memberEmail, code: '000000', password: 'AnotherPass123!' },
    });
    assert.equal(badCode.status, 400);
    assert.equal(badCode.data.error, 'Invalid or expired recovery code.');
    const shortPass = await api('reset_password', {
      method: 'POST',
      payload: { email: memberEmail, code: '000000', password: '12345' },
    });
    assert.equal(shortPass.status, 400);
    assert.equal(shortPass.data.error, 'Password must be at least 6 characters.');

    // ------------------------------------------------------------ public user
    const publicLogin = await api('public_login', {
      method: 'POST',
      payload: { name: viewerName },
    });
    viewerCookie = cookieOf(publicLogin);
    const publicUser = assertOk(await api('get_current_user', { cookie: viewerCookie }), 'public current user');
    assert.equal(publicUser.user.role, 'public');
    viewerId = Number(publicUser.user.id);

    t.diagnostic('all API workflows passed');
  } finally {
    // --------------------------------------------------------------- cleanup
    if (createdPostId) {
      await api('delete_post', {
        method: 'POST',
        cookie: memberCookie,
        payload: { post_id: createdPostId },
      }).catch(() => undefined);
    }
    if (memberId) {
      await api('admin_delete_user', {
        method: 'POST',
        cookie: adminCookie,
        payload: { user_id: memberId },
      }).catch(() => undefined);
    }
    if (viewerId) {
      await api('admin_delete_user', {
        method: 'POST',
        cookie: adminCookie,
        payload: { user_id: viewerId },
      }).catch(() => undefined);
    }
    for (const cookie of [adminCookie, memberCookie, viewerCookie, elenaCookie]) {
      if (!cookie) continue;
      await api('logout', { method: 'POST', cookie }).catch(() => undefined);
    }
    await unlink(localMediaAbs).catch(() => undefined);
  }
});
