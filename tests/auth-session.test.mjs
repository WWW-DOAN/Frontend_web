import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { request, refreshAccessToken } from '../src/common/api/http.ts';

const storage = () => {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
    clear: () => values.clear(),
  };
};
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});

beforeEach(() => {
  globalThis.localStorage = storage();
  globalThis.sessionStorage = storage();
  globalThis.window = new EventTarget();
  window.location = { pathname: '/me', href: '/me' };
  window.sessionStorage = sessionStorage;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  process.env.NEXT_PUBLIC_API_BASE_URL = 'http://session.test/api';
  localStorage.setItem('accessToken', 'old-access');
  localStorage.setItem('refreshToken', 'old-refresh');
  localStorage.setItem('currentUserId', 'user-1');
});

test('a revoked session clears credentials and redirects without attempting refresh', async t => {
  let expired = 0;
  window.addEventListener('auth:session-expired', () => expired++);
  const fetch = t.mock.method(globalThis, 'fetch', async () => json({ code: 'SESSION_REVOKED' }, 401));
  const response = await request('GET', '/api/auth/session');
  assert.equal(response.statusCode, 401);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(localStorage.getItem('accessToken'), null);
  assert.equal(localStorage.getItem('refreshToken'), null);
  assert.equal(window.location.href, '/login');
  assert.equal(expired, 1);
  assert.ok(sessionStorage.getItem('auth:notice'));
});

test('an expired access token refreshes once and retries using the new credentials', async t => {
  let refreshed = 0;
  let requests = 0;
  window.addEventListener('auth:token-refreshed', () => refreshed++);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/auth/refresh')) {
      assert.equal(JSON.parse(options.body).refreshToken, 'old-refresh');
      return json({ accessToken: 'new-access', refreshToken: 'new-refresh' });
    }
    requests++;
    if (requests === 1) return json({ message: 'Invalid token' }, 401);
    assert.equal(options.headers.Authorization, 'Bearer new-access');
    return json({ userId: 'user-1' });
  });
  const response = await request('GET', '/api/auth/session');
  assert.equal(response.ok, true);
  assert.equal(localStorage.getItem('refreshToken'), 'new-refresh');
  assert.equal(refreshed, 1);
  assert.equal(requests, 2);
});

test('two tabs serialize rotating refresh tokens even when the new access JWT is identical', async t => {
  const otherTab = await import('../src/common/api/http.ts?second-tab');
  let queue = Promise.resolve();
  navigator.locks = {
    request: (_name, callback) => {
      const operation = queue.then(callback);
      queue = operation.catch(() => {});
      return operation;
    },
  };
  const fetch = t.mock.method(globalThis, 'fetch', async () => json({
    accessToken: 'old-access', refreshToken: 'rotated-refresh',
  }));
  const results = await Promise.all([refreshAccessToken(), otherTab.refreshAccessToken()]);
  assert.deepEqual(results, ['old-access', 'old-access']);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(localStorage.getItem('refreshToken'), 'rotated-refresh');
});

test('a delayed refresh cannot restore a session after logout', async t => {
  let resolveResponse;
  t.mock.method(globalThis, 'fetch', () => new Promise(resolve => { resolveResponse = resolve; }));
  const pending = refreshAccessToken();
  localStorage.clear();
  resolveResponse(json({ accessToken: 'late-access', refreshToken: 'late-refresh' }));
  assert.equal(await pending, null);
  assert.equal(localStorage.getItem('accessToken'), null);
  assert.equal(localStorage.getItem('refreshToken'), null);
});

test('an old unauthorized response cannot clear a newer login in the same browser', async t => {
  t.mock.method(globalThis, 'fetch', async () => {
    localStorage.setItem('accessToken', 'new-login-access');
    localStorage.setItem('refreshToken', 'new-login-refresh');
    return json({ code: 'SESSION_REVOKED' }, 401);
  });
  await request('GET', '/api/auth/session');
  assert.equal(localStorage.getItem('accessToken'), 'new-login-access');
  assert.equal(window.location.href, '/me');
});

test('temporary session service outages preserve the browser credentials', async t => {
  t.mock.method(globalThis, 'fetch', async () => json({ message: 'Session service unavailable' }, 503));
  const response = await request('GET', '/api/auth/session', { retry: { attempts: 1 } });
  assert.equal(response.statusCode, 503);
  assert.equal(localStorage.getItem('accessToken'), 'old-access');
  assert.equal(window.location.href, '/me');
});

test('a failed refresh from an old request cannot clear a newer login', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/auth/refresh')) {
      localStorage.setItem('accessToken', 'new-login-access');
      localStorage.setItem('refreshToken', 'new-login-refresh');
      return json({ code: 'SESSION_REVOKED' }, 401);
    }
    return json({ message: 'Invalid token' }, 401);
  });
  await request('GET', '/api/auth/session');
  assert.equal(localStorage.getItem('accessToken'), 'new-login-access');
  assert.equal(window.location.href, '/me');
});
