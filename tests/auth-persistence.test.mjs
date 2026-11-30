import assert from 'node:assert/strict';
import test from 'node:test';

const savedValues = new Map();
globalThis.localStorage = {
  getItem: (key) => savedValues.get(key) ?? null,
  setItem: (key, value) => savedValues.set(key, String(value)),
  removeItem: (key) => savedValues.delete(key),
};

const session = { success: true, data: { user: { id: 'fixture-user' } } };
const tokens = { accessToken: 'fixture-access', refreshToken: 'fixture-refresh' };
const writeLegacyCache = (authData = session) => localStorage.setItem('auth-storage', JSON.stringify({
  state: { authData, tokenData: authData ? tokens : null, loadingAuth: true, errorAuth: 'stale request error' },
  version: 0,
}));

writeLegacyCache();
const { useAuthStore } = await import('../src/common/store/useAuthStore.ts');

test('a reload restores the session without restoring an in-flight request or stale error', () => {
  assert.deepEqual(useAuthStore.getState().authData, session);
  assert.deepEqual(useAuthStore.getState().tokenData, tokens);
  assert.equal(useAuthStore.getState().loadingAuth, false);
  assert.equal(useAuthStore.getState().errorAuth, null);
  const migrated = JSON.parse(localStorage.getItem('auth-storage'));
  assert.equal(migrated.version, 1);
  assert.deepEqual(Object.keys(migrated.state).sort(), ['authData', 'tokenData']);
});

test('request loading and errors never enter the persisted session', () => {
  useAuthStore.getState().setLoadingAuth(true);
  useAuthStore.getState().setErrorAuth('current request error');
  const cached = JSON.parse(localStorage.getItem('auth-storage')).state;
  assert.deepEqual(Object.keys(cached).sort(), ['authData', 'tokenData']);
  assert.deepEqual(cached.authData, session);
  assert.equal(useAuthStore.getState().loadingAuth, true);
});

test('an old cache cannot leave an unauthenticated login page busy', async () => {
  writeLegacyCache(null);
  await useAuthStore.persist.rehydrate();
  assert.equal(useAuthStore.getState().authData, null);
  assert.equal(useAuthStore.getState().tokenData, null);
  assert.equal(useAuthStore.getState().loadingAuth, false);
  assert.equal(useAuthStore.getState().errorAuth, null);
});

test('logout removes the persisted session', () => {
  useAuthStore.getState().setAuthData(session);
  useAuthStore.getState().setTokenData(tokens);
  useAuthStore.getState().resetAuth();
  assert.deepEqual(JSON.parse(localStorage.getItem('auth-storage')).state, { authData: null, tokenData: null });
});
