import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL || 'http://localhost:3000';

async function get(action) {
  const response = await fetch(`${BASE}/api?action=${encodeURIComponent(action)}`);
  return { response, body: await response.json() };
}

async function post(action, payload) {
  const response = await fetch(`${BASE}/api?action=${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...payload, action }),
  });
  return { response, body: await response.json() };
}

test('home page renders', async () => {
  const response = await fetch(BASE);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /ASYVMEDIA/);
});

test('get_posts returns a feed', async () => {
  const { response, body } = await get('get_posts');
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(body.posts), 'posts should be an array');
});

test('anonymous current user is null', async () => {
  const { response, body } = await get('get_current_user');
  assert.equal(response.status, 200);
  assert.equal(body.user, null);
});

test('admin login, session and logout', async (t) => {
  const login = await post('admin_login', { identifier: 'admin123', password: '123456' });
  assert.equal(login.response.status, 200, JSON.stringify(login.body));
  const cookie = login.response.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie?.startsWith('asyv_session='), 'a session cookie should be issued');

  const current = await fetch(`${BASE}/api?action=get_current_user`, { headers: { cookie } });
  const user = await current.json();
  assert.equal(user.user?.role, 'admin');

  const logout = await fetch(`${BASE}/api?action=logout`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'logout' }),
  });
  assert.equal(logout.status, 200);

  const after = await fetch(`${BASE}/api?action=get_current_user`, { headers: { cookie } });
  assert.equal((await after.json()).user, null);
  t.diagnostic('session lifecycle passed');
});

test('unknown actions fail clearly', async () => {
  const { response, body } = await get('definitely_not_an_action');
  assert.equal(response.status, 404);
  assert.match(body.error, /Action unrecognized/);
});

test('media engine reports honestly', async () => {
  const { response, body } = await get('media_engine_status');
  assert.equal(response.status, 200);
  assert.equal(typeof body.engine?.available, 'boolean');
  assert.ok(Array.isArray(body.engine?.tiers));
});
