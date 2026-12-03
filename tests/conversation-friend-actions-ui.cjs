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
  let failRemove = true;
  let blockedUsers = [];
  let failBlock = true;
  let failUnblock = true;
  let releaseBlock;
  const blockGate = new Promise(resolve => { releaseBlock = resolve; });
  let releaseRemoval;
  const removalGate = new Promise(resolve => { releaseRemoval = resolve; });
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
    if (method !== 'GET') mutations.push({ path, method, body: route.request().postData() ? route.request().postDataJSON() : null });
    if (path === '/users/me') return respond(route, viewer);
    if (path === '/auth/session') return respond(route, { userId: viewer.id, sessionId: 'friend-test' });
    if (path === `/messages/direct-${stranger.id}`) return respond(route, {
      success: true,
      data: {
        items: [{ messageId: 'friend-history-message', conversationId: `direct-${stranger.id}`,
          senderId: stranger.id, senderName: stranger.displayName, body: 'Earlier direct message',
          contentType: 'TEXT', createdAt: Date.now() - 60_000, attachments: [] }],
        hasMore: false, nextCursor: null,
      },
    });
    if (path === '/conversations') return respond(route, { success: true, data: conversations, meta: { total: conversations.length, page: 1, hasNext: false } });
    const conversation = conversations.find(item => path === `/conversations/${item.id}`);
    if (conversation) return respond(route, { data: conversation });
    if (path === '/friends') return respond(route, { success: true, data: friends });
    if (path === '/friends/blocked') return respond(route, { success: true, data: blockedUsers });
    if (path === `/friends/${stranger.id}/block`) {
      if (method === 'POST') {
        if (failBlock) return respond(route, { message: 'Block failed' }, 400);
        await blockGate;
        blockedUsers = [{ ...stranger, blockedAt: new Date().toISOString() }];
        friends = friends.filter(item => item.id !== stranger.id);
        pendingRequests = pendingRequests.filter(item => item.senderId !== stranger.id);
        sentRequests = sentRequests.filter(item => item.receiverId !== stranger.id);
      } else if (method === 'DELETE') {
        if (failUnblock) return respond(route, { message: 'Unblock failed' }, 400);
        blockedUsers = [];
      }
      return respond(route, { success: true });
    }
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
    if (path === `/friends/${friend.id}` && method === 'DELETE') {
      if (failRemove) return respond(route, { message: 'Friend removal failed' }, 400);
      await removalGate;
      friends = friends.filter(item => item.id !== friend.id);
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
  const contactsNav = () => page.locator('[aria-label^="Lời mời kết bạn:"]');
  const openContacts = () => contactsNav().click();
  const openChats = () => contactsNav().locator('xpath=preceding-sibling::*[1]').click();
  const open = async name => {
    await page.getByTestId('conversation').filter({ hasText: name }).first().click();
    await page.getByText(/Thông tin (hội thoại|nhóm)/, { exact: true }).waitFor();
  };
  try {
    await page.goto(process.env.FRIEND_ACTIONS_UI_URL || 'http://localhost:3000/me', { waitUntil: 'domcontentloaded', timeout: 60000 });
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
    assert.equal(await button('Chặn').count(), 0, 'groups must not offer user blocking');
    assert.equal(await page.getByPlaceholder('Nhập tin nhắn...', { exact: true }).isEnabled(), true, 'group composer remains available');
    await button('Thêm thành viên').first().click();
    await page.getByRole('dialog', { name: 'Thêm thành viên', exact: true }).waitFor();
    assert.equal(await button('Thêm bạn').count(), 0);
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: 'Thêm thành viên', exact: true }).waitFor({ state: 'hidden' });
    await openContacts();
    const friendCard = () => page.locator('.MuiCard-root').filter({ hasText: friend.displayName });
    const removeDialog = () => page.getByRole('dialog', { name: 'Xác nhận xóa bạn', exact: true });
    const deletions = () => mutations.filter(item => item.method === 'DELETE');
    const openRemoval = async () => {
      await friendCard().getByRole('button', { name: 'Xóa', exact: true }).click();
      await removeDialog().waitFor();
      assert.match(await removeDialog().innerText(), /Existing Friend/);
    };
    await openRemoval();
    assert.equal(deletions().length, 0, 'opening confirmation must not remove a friend');
    await removeDialog().getByRole('button', { name: 'Hủy', exact: true }).click();
    await removeDialog().waitFor({ state: 'hidden' });
    assert.equal(deletions().length, 0, 'cancel must not send a deletion request');
    assert.equal(await friendCard().count(), 1);
    await openRemoval();
    await page.keyboard.press('Escape');
    await removeDialog().waitFor({ state: 'hidden' });
    assert.equal(deletions().length, 0, 'Escape must cancel without removing a friend');

    await openRemoval();
    await removeDialog().getByRole('button', { name: 'Xóa bạn', exact: true }).click();
    await removeDialog().getByRole('alert').waitFor();
    assert.match(await removeDialog().getByRole('alert').innerText(), /Friend removal failed/);
    assert.equal(await friendCard().count(), 1, 'a failed request must keep the friend and dialog');
    assert.equal(deletions().length, 1);

    failRemove = false;
    await removeDialog().getByRole('button', { name: 'Xóa bạn', exact: true }).click();
    await removeDialog().getByRole('button', { name: 'Đang xóa...', exact: true }).waitFor();
    assert.ok(await removeDialog().getByRole('button', { name: 'Đang xóa...', exact: true }).isDisabled());
    assert.ok(await removeDialog().getByRole('button', { name: 'Hủy', exact: true }).isDisabled());
    await page.keyboard.press('Escape');
    assert.ok(await removeDialog().isVisible(), 'confirmation must stay open while removal is pending');
    releaseRemoval();
    await removeDialog().waitFor({ state: 'hidden' });
    await friendCard().waitFor({ state: 'hidden' });
    assert.equal(deletions().length, 2, 'confirming and retrying must each send only one request');
    assert.ok(deletions().every(item => item.path === `/friends/${friend.id}`), 'only the selected friend may be removed');
    await openChats();
    await open(friend.displayName);
    await button('Thêm bạn').waitFor();

    await openContacts();
    const strangerCard = () => page.locator('.MuiCard-root').filter({ hasText: stranger.displayName });
    const blockDialog = () => page.getByRole('dialog', { name: 'Chặn người dùng', exact: true });
    const unblockDialog = () => page.getByRole('dialog', { name: 'Bỏ chặn người dùng', exact: true });
    const blockMutations = () => mutations.filter(item => item.path.endsWith('/block'));
    await strangerCard().getByRole('button', { name: 'Chặn', exact: true }).click();
    await blockDialog().waitFor();
    assert.match(await blockDialog().innerText(), /New Contact/);
    assert.equal(blockMutations().length, 0, 'opening the dialog must not block anyone');
    await blockDialog().getByRole('button', { name: 'Hủy', exact: true }).click();
    await blockDialog().waitFor({ state: 'hidden' });
    assert.equal(blockMutations().length, 0);

    await strangerCard().getByRole('button', { name: 'Chặn', exact: true }).click();
    await blockDialog().getByRole('button', { name: 'Chặn', exact: true }).click();
    await blockDialog().getByRole('alert').waitFor();
    assert.match(await blockDialog().getByRole('alert').innerText(), /Block failed/);
    assert.equal(await strangerCard().count(), 1, 'failed blocks must preserve the friend');
    failBlock = false;
    await blockDialog().getByRole('button', { name: 'Chặn', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[role="dialog"] button.MuiButton-contained')?.disabled);
    assert.ok(await blockDialog().getByRole('button', { name: 'Hủy', exact: true }).isDisabled());
    await page.keyboard.press('Escape');
    assert.ok(await blockDialog().isVisible());
    releaseBlock();
    await blockDialog().waitFor({ state: 'hidden' });
    await strangerCard().waitFor({ state: 'hidden' });
    assert.equal(blockMutations().length, 2, 'only explicit confirmation and retry may send block requests');
    await button('Người đã chặn').click();
    await strangerCard().getByRole('button', { name: 'Bỏ chặn', exact: true }).waitFor();

    await page.reload();
    await open(stranger.displayName);
    await button('Bỏ chặn').waitFor();
    await page.getByText('Bạn đã chặn người này. Hãy bỏ chặn để gửi tin nhắn.', { exact: true }).waitFor();
    assert.ok(await button('Gọi thoại').isDisabled(), 'blocking disables audio calls after reload');
    assert.ok(await button('Gọi video').isDisabled(), 'blocking disables video calls after reload');
    await button('Chọn nhiều tin nhắn').click();
    await page.getByRole('group', { name: 'Thao tác với tin nhắn đã chọn', exact: true }).waitFor();
    await button('Hủy chọn').click();
    await page.getByText('Bạn đã chặn người này. Hãy bỏ chặn để gửi tin nhắn.', { exact: true }).waitFor();
    assert.equal(await page.getByPlaceholder('Nhập tin nhắn...', { exact: true }).count(), 0, 'blocked direct chats must have no composer');
    assert.equal(await button('Thêm bạn').count(), 0, 'blocked state must survive a reload');
    await button('Bỏ chặn').click();
    await unblockDialog().getByRole('button', { name: 'Hủy', exact: true }).click();
    await unblockDialog().waitFor({ state: 'hidden' });
    assert.equal(blockMutations().length, 2);
    await button('Bỏ chặn').click();
    await unblockDialog().getByRole('button', { name: 'Bỏ chặn', exact: true }).click();
    await unblockDialog().getByRole('alert').waitFor();
    assert.match(await unblockDialog().getByRole('alert').innerText(), /Unblock failed/);
    failUnblock = false;
    await unblockDialog().getByRole('button', { name: 'Bỏ chặn', exact: true }).click();
    await unblockDialog().waitFor({ state: 'hidden' });
    await button('Thêm bạn').waitFor();
    assert.equal(await page.getByPlaceholder('Nhập tin nhắn...', { exact: true }).isEnabled(), true, 'unblocking restores the composer');
    assert.ok(await button('Gọi thoại').isEnabled(), 'unblocking restores audio calls');
    assert.ok(await button('Gọi video').isEnabled(), 'unblocking restores video calls');
    assert.equal(friends.some(item => item.id === stranger.id), false, 'unblocking must not restore a friendship');

    await button('Chặn').click();
    await blockDialog().getByRole('button', { name: 'Chặn', exact: true }).click();
    await blockDialog().waitFor({ state: 'hidden' });
    await button('Bỏ chặn').waitFor();
    await page.getByText('Bạn đã chặn người này. Hãy bỏ chặn để gửi tin nhắn.', { exact: true }).waitFor();
    assert.equal(await page.getByPlaceholder('Nhập tin nhắn...', { exact: true }).count(), 0, 'blocking an open chat must remove its composer immediately');
    assert.ok(await button('Gọi thoại').isDisabled(), 'blocking an open chat immediately disables audio calls');
    assert.ok(await button('Gọi video').isDisabled(), 'blocking an open chat immediately disables video calls');
    await openContacts();
    await button('Người đã chặn').click();
    await strangerCard().getByRole('button', { name: 'Bỏ chặn', exact: true }).click();
    await unblockDialog().getByRole('button', { name: 'Bỏ chặn', exact: true }).click();
    await unblockDialog().waitFor({ state: 'hidden' });
    await page.getByText('Bạn chưa chặn người dùng nào', { exact: true }).waitFor();
    assert.ok(blockMutations().every(item => item.path === `/friends/${stranger.id}/block`));
    assert.deepEqual(errors, []);
    console.log('PASS: direct stranger, send failure/retry, sent request, existing friend, realtime acceptance, incoming acceptance, and group add-member dialog');
    console.log('PASS: remove confirmation, cancel, Escape, failure/retry, pending controls, selected-friend removal, and shared friendship state');
    console.log('PASS: block/unblock from friends, direct chats and blocked users, confirmation, cancellation, failure/retry, busy controls, persisted state, group exclusion, and no automatic friendship restoration');
  } catch (error) {
    console.error(JSON.stringify({ mutations, errors, text: (await page.locator('body').innerText()).slice(0, 2000) }));
    throw error;
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
