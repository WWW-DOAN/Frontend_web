// Requires Playwright (or PLAYWRIGHT_MODULE) and a frontend running on :3000.
// API fixtures are intercepted in the browser; this test does not change backend data.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const currentUser = { id: 'profile-viewer', username: 'viewer', displayName: 'Profile Viewer', phone: '0901234567', isActive: true };
const peerA = { id: 'profile-peer-a', username: 'peer_a', displayName: 'Profile Peer A', gender: 'female', dateOfBirth: '2000-01-02', bio: 'Hello from peer A' };
const peerB = { id: 'profile-peer-b', username: 'peer_b', displayName: 'Profile Peer B', gender: 'male' };
const direct = (id, peer) => ({
  id, type: 'DIRECT', name: peer.displayName, title: peer.displayName, unreadCount: 0,
  members: [
    { userId: currentUser.id, displayName: currentUser.displayName, role: 'OWNER' },
    { userId: peer.id, displayName: peer.displayName, role: 'MEMBER' },
  ],
});
const conversations = [direct('direct-a', peerA), direct('direct-b', peerB), {
  id: 'profile-group', type: 'GROUP', name: 'Profile Group', title: 'Profile Group', unreadCount: 0,
  members: [
    { userId: currentUser.id, displayName: currentUser.displayName, role: 'OWNER' },
    { userId: peerA.id, displayName: peerA.displayName, role: 'MEMBER' },
  ],
}];
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: currentUser.id, sid: 'test-session', exp: Math.floor(Date.now() / 1000) + 3600 })}.fixture`;

async function main() {
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  const requests = [];
  const profileUpdates = [];
  let registration;
  page.on('pageerror', error => errors.push(error.message));
  let mode = 'success';
  let releaseProfile;
  let fileChoosers = 0;
  page.on('filechooser', chooser => { fileChoosers++; void chooser.setFiles([]); });
  const respond = (route, body, status = 200) => route.fulfill({
    status, contentType: 'application/json', body: JSON.stringify(body),
    headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' },
  });
  await page.route('**/ws/**', route => route.abort());
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    requests.push(path);
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
    if (path === '/users/me') {
      if (route.request().method() === 'PUT') {
        const update = route.request().postDataJSON();
        profileUpdates.push(update);
        Object.assign(currentUser, update);
        return respond(route, { success: true, data: currentUser });
      }
      return respond(route, currentUser);
    }
    if (path === '/auth/register/send-otp') {
      registration = route.request().postDataJSON();
      return respond(route, { success: true, email: registration.email, cooldown: 60, expiresIn: 300 });
    }
    if (path === '/auth/session') return respond(route, { userId: currentUser.id, sessionId: 'test-session' });
    if (path === '/conversations') return respond(route, { success: true, data: conversations, meta: { total: conversations.length, page: 1, hasNext: false } });
    const conversation = conversations.find(item => path === `/conversations/${item.id}`);
    if (conversation) return respond(route, { data: conversation });
    if (path === `/users/${peerA.id}` || path === `/users/${peerB.id}`) {
      const peer = path.endsWith(peerA.id) ? peerA : peerB;
      const requestMode = mode;
      if (requestMode === 'delayed') await new Promise(resolve => { releaseProfile = resolve; });
      if (requestMode === 'not-found') return respond(route, { message: 'User not found' }, 404);
      if (requestMode === 'error') return respond(route, { message: 'Test error' }, 500);
      try { return await respond(route, peer); } catch { return; } // A closed dialog aborts its request.
    }
    if (path.endsWith('/group-calls/active')) return respond(route, null);
    return respond(route, { success: true, data: [], meta: { hasMore: false, nextCursor: null } });
  });
  await page.addInitScript(({ currentUser, token }) => {
    localStorage.setItem('accessToken', token);
    localStorage.setItem('refreshToken', 'fixture-refresh');
    localStorage.setItem('currentUserId', currentUser.id);
    localStorage.setItem('language', 'vi');
  }, { currentUser, token });
  const profileButtons = () => page.getByRole('button', { name: 'Xem hồ sơ', exact: true });
  const dialog = () => page.getByRole('dialog', { name: 'Thông tin cá nhân' });
  const close = async () => {
    await dialog().getByRole('button', { name: 'Đóng', exact: true }).last().click();
    await dialog().waitFor({ state: 'hidden' });
  };
  const waitForProfileRequest = async () => {
    const deadline = Date.now() + 5000;
    while (!releaseProfile && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
    assert.ok(releaseProfile, 'the profile button must request the selected user');
  };
  try {
    await page.goto(process.env.PROFILE_UI_URL || 'http://localhost:3000/me');
    await page.getByText(peerA.displayName, { exact: true }).first().click();
    await profileButtons().first().waitFor({ state: 'visible' });

    mode = 'delayed';
    await profileButtons().first().click();
    await dialog().getByRole('status').waitFor();
    await waitForProfileRequest();
    mode = 'success';
    releaseProfile();
    await dialog().getByText('@peer_a', { exact: true }).waitFor();
    assert.match(await dialog().innerText(), /Hello from peer A/);
    assert.match(await dialog().innerText(), /Nữ/);
    assert.match(await dialog().innerText(), /2\/1\/2000/);
    assert.doesNotMatch(await dialog().innerText(), /female|Điện thoại|Email/);
    await close();

    if (await profileButtons().count() < 2) {
      await page.getByRole('button', { name: 'Thông tin', exact: true }).click();
    }
    await profileButtons().nth(1).waitFor({ state: 'visible' });
    await profileButtons().nth(1).focus();
    await page.keyboard.press('Enter');
    await dialog().getByText('@peer_a', { exact: true }).waitFor();
    assert.equal(fileChoosers, 0, 'a direct avatar must open the profile instead of the group avatar uploader');
    await close();

    mode = 'not-found';
    await profileButtons().first().click();
    await dialog().getByRole('alert').waitFor();
    assert.match(await dialog().getByRole('alert').innerText(), /Không tìm thấy/);
    await close();

    mode = 'error';
    await profileButtons().first().click();
    await dialog().getByRole('alert').waitFor();
    mode = 'success';
    await dialog().getByRole('button', { name: 'Thử lại' }).click();
    await dialog().getByText('@peer_a', { exact: true }).waitFor();
    await close();

    mode = 'delayed';
    releaseProfile = undefined;
    await profileButtons().first().click();
    await dialog().getByRole('status').waitFor();
    await waitForProfileRequest();
    const releaseOldProfile = releaseProfile;
    await close();
    mode = 'success';
    await page.getByText(peerB.displayName, { exact: true }).first().click();
    await profileButtons().first().click();
    await dialog().getByText('@peer_b', { exact: true }).waitFor();
    releaseOldProfile();
    assert.match(await dialog().innerText(), /Nam/);
    assert.match(await dialog().innerText(), /Chưa cập nhật/);
    assert.doesNotMatch(await dialog().innerText(), /peer_a|Hello from peer A/);
    await close();

    await page.setViewportSize({ width: 390, height: 844 });
    await profileButtons().first().click();
    await dialog().getByText('@peer_b', { exact: true }).waitFor();
    const bounds = await dialog().boundingBox();
    assert.ok(bounds.width <= 390);
    await close();

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByText('Profile Group', { exact: true }).first().click();
    await page.getByRole('button', { name: 'Nhấn vào ảnh để đổi avatar', exact: true }).waitFor();
    assert.equal(await profileButtons().count(), 0, 'a group avatar must retain its group behavior');

    await page.getByRole('button', { name: 'Mở hồ sơ', exact: true }).click();
    await page.getByText('Thông tin tài khoản', { exact: true }).click();
    await page.getByText(currentUser.phone, { exact: true }).waitFor();
    const ownProfile = () => page.getByRole('dialog', { name: 'Thông tin tài khoản', exact: true });
    const editProfile = () => page.getByRole('dialog', { name: 'Chỉnh sửa thông tin', exact: true });
    const openOwnProfile = async () => {
      await page.getByRole('button', { name: 'Mở hồ sơ', exact: true }).click();
      await page.getByText('Hồ sơ của bạn', { exact: true }).click();
      await ownProfile().waitFor({ state: 'visible' });
    };
    const editOwnProfile = async () => {
      await openOwnProfile();
      await ownProfile().getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
      await editProfile().waitFor({ state: 'visible' });
      return editProfile().getByRole('textbox', { name: 'Số điện thoại', exact: true });
    };

    let phone = await editOwnProfile();
    assert.equal(await phone.inputValue(), '0901234567', 'editing must load the phone returned by GET /users/me');
    if (process.env.PROFILE_UI_SCREENSHOT) await page.screenshot({ path: process.env.PROFILE_UI_SCREENSHOT, animations: 'disabled' });
    await phone.fill(' 0987654321 ');
    await editProfile().getByRole('button', { name: 'Lưu', exact: true }).click();
    await editProfile().waitFor({ state: 'hidden' });
    assert.equal(profileUpdates.at(-1).phone, '0987654321', 'saving must include the trimmed phone in PUT /users/me');
    await page.getByText('0987654321', { exact: true }).waitFor();

    phone = await editOwnProfile();
    assert.equal(await phone.inputValue(), '0987654321');
    await phone.fill('0912345678');
    await editProfile().getByRole('button', { name: 'Hủy', exact: true }).click();
    await editProfile().waitFor({ state: 'hidden' });
    assert.equal(profileUpdates.length, 1, 'cancel must not change the stored phone');

    phone = await editOwnProfile();
    assert.equal(await phone.inputValue(), '0987654321', 'reopening after cancel must restore the saved phone');
    await phone.fill('');
    await editProfile().getByRole('button', { name: 'Lưu', exact: true }).click();
    await editProfile().waitFor({ state: 'hidden' });
    assert.equal(profileUpdates.at(-1).phone, null, 'clearing the field must explicitly clear the nullable database column');
    await openOwnProfile();
    await ownProfile().getByText('Chưa cập nhật', { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await ownProfile().waitFor({ state: 'hidden' });

    await page.reload();
    phone = await editOwnProfile();
    assert.equal(await phone.inputValue(), '', 'a cleared phone must remain empty after reloading from the API');
    await editProfile().getByRole('button', { name: 'Hủy', exact: true }).click();
    await editProfile().waitFor({ state: 'hidden' });
    console.log('PASS: own phone display, edit, save, cancel, clear-to-null and reload');

    await page.goto(new URL('/register', page.url()).href);
    await page.locator('input[name="username"]').fill('phone_test_user');
    await page.locator('input[name="email"]').fill('phone-test@example.com');
    await page.getByRole('textbox', { name: 'Số điện thoại', exact: true }).fill('0901234567');
    await page.locator('input[name="password"]').fill('PhoneTest123!');
    await page.locator('input[name="confirmPsw"]').fill('PhoneTest123!');
    await page.locator('input[name="displayName"]').fill('Phone Test User');
    await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
    await page.getByText('Xác thực mã OTP', { exact: true }).waitFor();
    assert.equal(registration.phone, '0901234567', 'registration must include the phone in the OTP request');
    console.log('PASS: phone input and payload in OTP registration');

    assert.deepEqual(errors, []);
    console.log('PASS: profile from chat header and sidebar, keyboard access, loading, errors, retry, request cancellation, mobile layout and group avatar behavior');
  } catch (error) {
    console.error(JSON.stringify({ url: page.url(), requests, errors, text: (await page.locator('body').innerText()).slice(0, 1500) }));
    throw error;
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
