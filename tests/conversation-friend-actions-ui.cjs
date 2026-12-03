// Requires Playwright (or PLAYWRIGHT_MODULE) and a frontend running on :3000.
// API fixtures are intercepted; no backend data is changed.
/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner supports an external Playwright installation. */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const viewer = { id: 'friend-viewer', username: 'viewer', displayName: 'Friend Viewer', isActive: true };
const stranger = { id: 'friend-stranger', displayName: 'New Contact' };
const friend = { id: 'friend-existing', displayName: 'Existing Friend' };
const incoming = { id: 'friend-incoming', displayName: 'Incoming Contact' };
const member = user => ({ userId: user.id, displayName: user.displayName, role: user.id === viewer.id ? 'OWNER' : 'MEMBER' });
const conversations = [stranger, friend, incoming].map(peer => ({
  id: `direct-${peer.id}`, type: 'DIRECT', name: peer.displayName, unreadCount: 0,
  members: [member(viewer), member(peer)],
}));
conversations.push({ id: 'friend-group', type: 'GROUP', name: 'Friend Test Group', unreadCount: 0, members: [member(viewer), member(stranger)] });
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: viewer.id, sid: 'friend-test', exp: Math.floor(Date.now() / 1000) + 3600 })}.fixture`;

async function main() {
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  const mutations = [];
  let friends = [friend];
  let sentRequests = [];
  let pendingRequests = [{ id: 'incoming-request', senderId: incoming.id, receiverId: viewer.id, sender: incoming, status: 'pending' }];
  let failSend = true;
  page.on('pageerror', error => errors.push(error.message));
  const respond = (route, body, status = 200) => route.fulfill({
    status, contentType: 'application/json', body: JSON.stringify(body),
    headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' },
  });
  await page.route('**/ws/**', route => route.abort());
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
    if (method !== 'GET') mutations.push({ path, method, body: route.request().postDataJSON() });
    if (path === '/users/me') return respond(route, viewer);
    if (path === '/auth/session') return respond(route, { userId: viewer.id, sessionId: 'friend-test' });
    if (path === '/conversations') return respond(route, { success: true, data: conversations, meta: { total: conversations.length, page: 1, hasNext: false } });
    const conversation = conversations.find(item => path === `/conversations/${item.id}`);
    if (conversation) return respond(route, { data: conversation });
    if (path === '/friends') return respond(route, { success: true, data: friends });
    if (path === '/friends/requests/pending') return respond(route, { success: true, data: pendingRequests });
    if (path === '/friends/requests/sent') return respond(route, { success: true, data: sentRequests });
    if (path === '/friends/requests' && method === 'POST') {
      assert.equal(route.request().postDataJSON().receiverId, stranger.id);
      if (failSend) return respond(route, { message: 'Friend request failed' }, 400);
      sentRequests = [{ id: 'sent-request', senderId: viewer.id, receiverId: stranger.id, receiver: stranger, status: 'pending' }];
      return respond(route, { success: true });
    }
    if (path === '/friends/requests/incoming-request' && method === 'PUT') {
      assert.deepEqual(route.request().postDataJSON(), { action: 'accepted' });
      friends.push(incoming);
      pendingRequests = [];
      return respond(route, { success: true });
    }
    if (path.endsWith('/group-calls/active')) return respond(route, null);
    return respond(route, { success: true, data: [], meta: { hasMore: false, nextCursor: null } });
  });
  await page.addInitScript(({ viewer, token }) => {
    localStorage.setItem('accessToken', token);
    localStorage.setItem('refreshToken', 'fixture-refresh');
    localStorage.setItem('currentUserId', viewer.id);
    localStorage.setItem('language', 'vi');
  }, { viewer, token });
  const button = name => page.getByRole('button', { name, exact: true });
  const open = async name => {
    await page.getByTestId('conversation').filter({ hasText: name }).first().click();
    await page.getByText(/Thông tin (hội thoại|nhóm)/, { exact: true }).waitFor();
  };
  try {
    await page.goto(process.env.FRIEND_ACTIONS_UI_URL || 'http://localhost:3000/me');
    await page.getByTestId('conversation').filter({ hasText: stranger.displayName }).first().click();
    if (!await button('Thêm bạn').count()) await button('Thông tin').click();
    await button('Thêm bạn').waitFor();
    assert.equal(await button('Thêm thành viên').count(), 0);
    await button('Thêm bạn').click();
    await page.getByText('Friend request failed', { exact: true }).waitFor();
    await page.waitForFunction(() => !document.querySelector('button[aria-label="Thêm bạn"]')?.disabled);
    failSend = false;
    await button('Thêm bạn').click();
    await button('Đã gửi lời mời').waitFor();
    assert.ok(await button('Đã gửi lời mời').isDisabled());
    assert.equal(mutations.filter(item => item.path === '/friends/requests').length, 2);

    await open(friend.displayName);
    assert.equal(await button('Thêm bạn').count(), 0, 'friends must have no add-friend action');
    assert.equal(await button('Thêm thành viên').count(), 0, 'direct chats must have no add-member action');
    await open(stranger.displayName);
    await button('Đã gửi lời mời').waitFor();
    friends.push(stranger);
    sentRequests = [];
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('friend:updated', { detail: { type: 'friend_request_accepted' } })));
    await button('Đã gửi lời mời').waitFor({ state: 'hidden' });
    assert.equal(await button('Thêm bạn').count(), 0, 'acceptance events must hide the action without reloading');

    await open(incoming.displayName);
    await button('Chấp nhận').click();
    await button('Chấp nhận').waitFor({ state: 'hidden' });
    assert.equal(await button('Thêm bạn').count(), 0);
    assert.ok(mutations.some(item => item.path === '/friends/requests/incoming-request' && item.method === 'PUT'));
    assert.equal(mutations.filter(item => /\/conversations\/.*\/(members|invites)/.test(item.path)).length, 0, 'friend actions must never call group APIs');

    await open('Friend Test Group');
    await button('Thêm thành viên').first().click();
    await page.getByRole('dialog', { name: 'Thêm thành viên', exact: true }).waitFor();
    assert.equal(await button('Thêm bạn').count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS: direct stranger, send failure/retry, sent request, existing friend, realtime acceptance, incoming acceptance, and group add-member dialog');
  } catch (error) {
    console.error(JSON.stringify({ mutations, errors, text: (await page.locator('body').innerText()).slice(0, 2000) }));
    throw error;
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
