// Requires Playwright (or PLAYWRIGHT_MODULE pointing to its installed module),
// a production frontend on :3000, and the Backend Compose stack on :4321.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHmac } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const backend = path.resolve(__dirname, '../../Backend');
const secret = fs.readFileSync(path.join(backend, '.env'), 'utf8').match(/^JWT_SECRET\s*=\s*["']?([^\r\n"']+)/m)?.[1]?.trim();
const fixture = {
  users: ['UI Sender A', 'UI Receiver C', 'UI Other E'].map((displayName) => ({ id: randomUUID(), displayName })),
  conversations: [randomUUID(), randomUUID()], messageIds: [randomUUID(), randomUUID()],
};
if (process.env.CHAT_UI_EXISTING_SENDER_ID) {
  if (!/^[\da-f-]{36}$/i.test(process.env.CHAT_UI_EXISTING_SENDER_ID)) throw new Error('Invalid existing sender ID');
  Object.assign(fixture.users[0], {
    id: process.env.CHAT_UI_EXISTING_SENDER_ID,
    displayName: process.env.CHAT_UI_EXISTING_SENDER_NAME || 'Existing sender', existing: true,
  });
}
const [a, c, e] = fixture.users;
const [ac, ce] = fixture.conversations;
const contexts = [];
const artifactDir = process.env.CHAT_UI_ARTIFACT_DIR;
const token = (userId) => {
  const encoded = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const data = `${encoded({ alg: 'HS256', typ: 'JWT' })}.${encoded({ sub: userId, exp: Math.floor(Date.now() / 1000) + 600 })}`;
  return `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}`;
};
function database(mode) {
  const code = `
    const { AppDataSource, Conversation, ConversationMember, ConversationSummary, ConversationPoll, PollVote, Message, User } = require('/app/dist/chat-service/src/db');
    const f = JSON.parse(process.env.CHAT_UI_FIXTURE);
    (async () => {
      AppDataSource.setOptions({ synchronize: false });
      await AppDataSource.initialize();
      const repo = (entity) => AppDataSource.getRepository(entity);
      try {
        if (process.env.CHAT_UI_FIXTURE_MODE === 'setup') {
          const newUsers = f.users.filter((u) => !u.existing);
          if (newUsers.length) await repo(User).save(newUsers.map((u) => ({ ...u, username: 'ui-' + u.id, email: u.id + '@example.invalid' })));
          const base = Date.now() - 30000;
          for (let i = 0; i < 2; i++) {
            const conversationId = f.conversations[i];
            const pair = i === 0 ? [f.users[0], f.users[1]] : [f.users[1], f.users[2]];
            const createdAt = new Date(base);
            await repo(Conversation).save({ id: conversationId, type: 'DIRECT', createdBy: pair[0].id, title: pair[1].displayName });
            await repo(ConversationMember).save(pair.map((u) => ({ conversationId, userId: u.id, lastReadAt: new Date(base + 1000) })));
            await repo(Message).save({ id: f.messageIds[i], conversationId, senderId: pair[1].id, content: 'Earlier fixture message', contentType: 'TEXT', createdAt });
            await repo(ConversationSummary).save(pair.map((u) => ({ conversationId, userId: u.id, conversationType: 'DIRECT',
              conversationTitle: pair.find((p) => p.id !== u.id).displayName, unreadCount: 0,
              lastMessageId: f.messageIds[i], lastMessageAt: createdAt, lastMessagePreview: 'Earlier fixture message', lastSenderId: pair[1].id })));
          }
          if (f.users.some((u) => u.existing)) {
            const cache = require('/app/dist/chat-service/src/redis');
            await cache.connectRedis();
            for (const u of f.users) if (u.existing) await cache.cacheDeletePattern('convlist:' + u.id + ':*');
            await cache.closeRedis();
          }
        } else {
          const { connectRedis, closeRedis, cacheDeletePattern, getRedisClient } = require('/app/dist/chat-service/src/redis');
          await connectRedis();
          for (const conversationId of f.conversations) {
            for (const poll of await repo(ConversationPoll).findBy({ conversationId })) await repo(PollVote).delete({ pollId: poll.id });
            await repo(ConversationPoll).delete({ conversationId });
            const messages = await repo(Message).findBy({ conversationId });
            const redis = getRedisClient();
            await redis.del(['msgs:' + conversationId, ...messages.map((m) => 'msg:' + m.id)]);
            for (const entity of [Message, ConversationSummary, ConversationMember]) await repo(entity).delete({ conversationId });
            await repo(Conversation).delete(conversationId);
          }
          for (const u of f.users) { if (!u.existing) await repo(User).delete(u.id); await cacheDeletePattern('convlist:' + u.id + ':*'); }
          await closeRedis();
        }
      } finally { await AppDataSource.destroy(); }
    })().catch((error) => { console.error(error); process.exitCode = 1; });
  `;
  const result = spawnSync('docker', ['compose', 'exec', '-T', '-e', 'CHAT_UI_FIXTURE', '-e', 'CHAT_UI_FIXTURE_MODE', 'chat-service', 'node'], {
    cwd: backend, env: { ...process.env, CHAT_UI_FIXTURE: JSON.stringify(fixture), CHAT_UI_FIXTURE_MODE: mode },
    input: code, encoding: 'utf8', timeout: 30000,
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || result.error?.message);
}
function authDatabase(mode) {
  const code = `
    const { AppDataSource, User } = require('/app/dist/db');
    const f = JSON.parse(process.env.CHAT_UI_FIXTURE);
    (async () => {
      AppDataSource.setOptions({ synchronize: false });
      await AppDataSource.initialize();
      try {
        const repo = AppDataSource.getRepository(User);
        if (process.env.CHAT_UI_FIXTURE_MODE === 'setup') {
          const newUsers = f.users.filter((u) => !u.existing);
          if (newUsers.length) await repo.save(newUsers.map((u) => ({ ...u, username: 'ui-' + u.id, email: u.id + '@example.invalid', passwordHash: 'unused-ui-fixture' })));
        } else { for (const u of f.users) if (!u.existing) await repo.delete(u.id); }
      } finally { await AppDataSource.destroy(); }
    })().catch((error) => { console.error(error); process.exitCode = 1; });
  `;
  const result = spawnSync('docker', ['compose', 'exec', '-T', '-e', 'CHAT_UI_FIXTURE', '-e', 'CHAT_UI_FIXTURE_MODE', 'auth-service', 'node'], {
    cwd: backend, env: { ...process.env, CHAT_UI_FIXTURE: JSON.stringify(fixture), CHAT_UI_FIXTURE_MODE: mode },
    input: code, encoding: 'utf8', timeout: 30000,
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || result.error?.message);
}
async function eventually(check, label) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out: ${label}`);
}
async function pageFor(browser, user, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport, locale: 'vi-VN' });
  contexts.push(context);
  const authToken = token(user.id);
  await context.addInitScript(({ user, authToken }) => {
    localStorage.setItem('accessToken', authToken);
    localStorage.setItem('currentUserId', user.id);
    localStorage.setItem('language', 'vi');
    localStorage.setItem('auth-storage', JSON.stringify({ state: {
      authData: { success: true, data: { user, accessToken: authToken } }, tokenData: null,
    }, version: 0 }));
  }, { user, authToken });
  if (process.env.CHAT_UI_DISABLE_NATIVE_UUID === '1') {
    await context.addInitScript(() => {
      Object.defineProperty(window.crypto, 'randomUUID', { value: undefined, configurable: true });
    });
  }
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => console.error('Browser error:', error.message));
  await page.goto('http://localhost:3000/me');
  await page.getByTestId('conversation').first().waitFor();
  return page;
}
async function openConversation(page, name) {
  await page.bringToFront();
  await page.getByTestId('conversation').filter({ hasText: name }).first().click();
  await page.getByPlaceholder('Nhập tin nhắn...').waitFor();
}
async function screenshot(page, name) {
  if (artifactDir) { fs.mkdirSync(artifactDir, { recursive: true }); await page.screenshot({ path: path.join(artifactDir, name) }); }
}

(async () => {
  let browser;
  try {
    authDatabase('setup');
    database('setup');
    browser = await chromium.launch({ headless: true, channel: process.env.CHAT_UI_BROWSER || 'msedge' });
    const sender = await pageFor(browser, a);
    const receiver = await pageFor(browser, c);
    await openConversation(receiver, e.displayName);
    await openConversation(sender, c.displayName);
    const content = 'UI regression: C has not opened this message';
    const responsePromise = sender.waitForResponse((res) => res.url().includes(`/conversations/${ac}/messages`) && res.request().method() === 'POST');
    await sender.getByPlaceholder('Nhập tin nhắn...').fill(content);
    await sender.getByPlaceholder('Nhập tin nhắn...').press('Enter');
    const response = await responsePromise;
    assert.equal(response.status(), 201);
    const sent = await response.json();
    await sender.locator(`[id="msg-${sent.id}"]`).waitFor();
    const badge = receiver.getByRole('tab', { name: /Chưa đọc/ }).getByTestId('unread-tab-badge');
    await eventually(async () => await badge.textContent().catch(() => '') === '1', 'desktop unread tab badge must show 1');
    assert.equal(await sender.getByTestId('message-read-receipt').count(), 0, 'sender must not see the seen footer before C opens the chat');
    const statusColor = await sender.locator(`[id="msg-${sent.id}"] svg`).last().evaluate((element) => getComputedStyle(element).color);
    assert.equal(statusColor, 'rgb(148, 163, 184)', 'an unread outgoing message must use the gray sent indicator');
    await screenshot(receiver, 'desktop-unread-before-open.png');
    await screenshot(sender, 'sender-message-not-read.png');
    console.log('PASS: C stays in E chat; A sees sent, no Seen footer; unread tab shows 1');

    const mobile = await pageFor(browser, c, { width: 390, height: 844 });
    const mobileBadge = mobile.getByRole('tab', { name: /Chưa đọc/ }).getByTestId('unread-tab-badge');
    await eventually(async () => await mobileBadge.textContent().catch(() => '') === '1', 'mobile unread tab badge must show 1');
    await screenshot(mobile, 'mobile-unread-before-open.png');
    await mobile.context().close();
    console.log('PASS: unread count is also visible on the mobile tab');

    // A list refresh can contain the message before a delayed realtime delivery.
    await receiver.reload();
    await openConversation(receiver, e.displayName);
    const replayCount = await receiver.evaluate(async (message) => {
      window.dispatchEvent(new CustomEvent('chat:new', { detail: message }));
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return document.querySelector('[data-testid="unread-tab-badge"]')?.textContent;
    }, sent);
    assert.equal(replayCount, '1', 'a message already included in the fetched summary must not increment unread again');
    console.log('PASS: replaying the message after a list refresh does not double the unread badge');

    await receiver.bringToFront();
    await receiver.getByRole('tab', { name: /Chưa đọc/ }).click();
    await openConversation(receiver, a.displayName);
    await receiver.locator(`[id="msg-${sent.id}"]`).getByText(content, { exact: true }).waitFor();
    await eventually(async () => await badge.count() === 0, 'badge clears after C reads the chat');
    await sender.getByTestId('message-read-receipt').waitFor();
    assert.equal(await sender.getByTestId('message-read-receipt').locator('.MuiAvatar-root').count(), 1);
    console.log('PASS: opening the chat clears the badge and sends the real Seen receipt to A');

    await sender.reload();
    await openConversation(sender, c.displayName);
    await sender.getByTestId('message-read-receipt').waitFor();
    console.log('PASS: real Seen receipt survives a page reload');

    const receiverHeaders = { Authorization: `Bearer ${token(c.id)}` };
    const unreadOnServer = async () => {
      const res = await receiver.request.get('http://localhost:4321/api/conversations?limit=100', { headers: receiverHeaders });
      return (await res.json()).data.find((conversation) => conversation.id === ac).unreadCount;
    };
    assert.equal(await unreadOnServer(), 0, 'the database count must also be zero after reading a message with microseconds');
    await receiver.getByRole('tab', { name: 'Tất cả', exact: true }).click();
    await openConversation(receiver, e.displayName);
    await sender.bringToFront();
    const secondResponsePromise = sender.waitForResponse((res) => res.url().includes(`/conversations/${ac}/messages`) && res.request().method() === 'POST');
    await sender.getByPlaceholder('Nhập tin nhắn...').fill('123');
    await sender.getByPlaceholder('Nhập tin nhắn...').press('Enter');
    assert.equal((await secondResponsePromise).status(), 201);
    await eventually(async () => await badge.textContent().catch(() => '') === '1', 'one new message after reading the previous one must show 1, never 2');
    assert.equal(await unreadOnServer(), 1);
    const history = await receiver.request.get(`http://localhost:4321/api/messages/${ac}`, { headers: receiverHeaders });
    assert.equal((await history.json()).data.items.filter((message) => message.body === '123').length, 1);
    await screenshot(receiver, 'one-message-one-unread.png');
    console.log('PASS: read previous message, leave chat, send 123 once => one stored message and unread count 1');

    const failedDraft = 'Keep this draft after a rejected request';
    const sendUrl = `**/api/conversations/${ac}/messages`;
    await sender.route(sendUrl, (route) => route.request().method() === 'POST'
      ? route.fulfill({ status: 400, json: { message: 'Simulated send rejection' } }) : route.continue());
    const rejected = sender.waitForResponse((res) => res.url().includes(`/conversations/${ac}/messages`) && res.status() === 400);
    await sender.getByPlaceholder('Nhập tin nhắn...').fill(failedDraft);
    await sender.getByPlaceholder('Nhập tin nhắn...').press('Enter');
    await rejected;
    await sender.getByText('Simulated send rejection', { exact: true }).waitFor();
    assert.equal(await sender.getByPlaceholder('Nhập tin nhắn...').inputValue(), failedDraft);
    await sender.locator('[id^="msg-"]').getByText(failedDraft, { exact: true }).waitFor();
    await sender.locator('[id^="msg-"]').getByRole('img', { name: 'Gửi thất bại' }).waitFor();
    await sender.unroute(sendUrl);
    console.log('PASS: a rejected send keeps both the draft and failed bubble and displays the API error');

    const headers = { Authorization: `Bearer ${token(a.id)}` };
    const pollResponse = await sender.request.post(`http://localhost:4321/api/conversations/${ac}/polls`, {
      headers, data: { question: 'Live poll results fixture', options: ['First answer', 'Second answer'] },
    });
    assert.equal(pollResponse.status(), 201);
    const poll = await pollResponse.json();
    const pollMessage = await sender.request.post(`http://localhost:4321/api/conversations/${ac}/messages`, {
      headers, data: { content: `[Bình chọn] ${poll.question}`, attachments: [
        { type: 'poll', contentType: 'application/poll', key: poll.id, name: poll.question },
      ] },
    });
    assert.equal(pollMessage.status(), 201);
    await receiver.getByRole('tab', { name: 'Tất cả', exact: true }).click();
    await openConversation(receiver, a.displayName);
    const observerCount = (count) => receiver.locator(`[aria-label="First answer: ${count} bình chọn"]`);
    await observerCount(0).waitFor();
    await sender.getByText('First answer', { exact: true }).click();
    await sender.getByRole('button', { name: 'Bình chọn', exact: true }).click();
    await observerCount(1).waitFor();
    assert.equal(await receiver.getByRole('button', { name: 'Bình chọn', exact: true }).isVisible(), true,
      'an observer who has not voted must see the updated counts');
    await sender.getByRole('button', { name: 'Thu hồi', exact: true }).click();
    await observerCount(0).waitFor();
    await sender.getByText('First answer', { exact: true }).click();
    await sender.getByRole('button', { name: 'Bình chọn', exact: true }).click();
    await observerCount(1).waitFor();
    await receiver.reload();
    await openConversation(receiver, a.displayName);
    await observerCount(1).waitFor();
    console.log('PASS: non-voters see live per-answer counts after voting and withdrawal; results survive reload');
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    await browser?.close();
    database('cleanup');
    authDatabase('cleanup');
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
