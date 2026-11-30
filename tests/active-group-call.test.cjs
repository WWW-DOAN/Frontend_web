/* eslint-disable @typescript-eslint/no-require-imports -- This Node test harness executes transpiled CommonJS. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const activeCall = (id = 'call') => ({
  session: { id, sfuRoomId: id, status: 'ACTIVE', type: 'AUDIO' },
  participants: [{ userId: 'host' }],
});
const flush = () => new Promise(setImmediate);

function harness() {
  const requests = [];
  const changes = [];
  const listeners = new Map();
  const timers = new Map();
  const window = {
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
    setInterval: (fn, ms) => { timers.set(1, { fn, ms }); return 1; },
    clearInterval: (id) => timers.delete(id),
  };
  const filename = path.resolve(__dirname, '../src/common/helpers/activeGroupCall.ts');
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const result = { exports: {} };
  vm.runInNewContext(code, {
    exports: result.exports, module: result, window,
    require: () => ({ callService: { getActiveGroupCall: () => new Promise((resolve, reject) => requests.push({ resolve, reject })) } }),
  });
  const stop = result.exports.watchActiveGroupCall('group', (call) => changes.push(call));
  return { requests, changes, timers, listeners, stop, emit: (type, detail) => listeners.get(type)?.({ detail }) };
}

test('polling removes the banner even when the ended socket event was missed', async () => {
  const h = harness();
  h.requests[0].resolve(activeCall()); await flush();
  assert.equal(h.changes.at(-1).sessionId, 'call');
  assert.equal(h.timers.get(1).ms, 5000);
  h.timers.get(1).fn(); h.requests[1].resolve(null); await flush();
  assert.equal(h.changes.at(-1), null);
  h.stop();
});

test('an end event removes the banner immediately and stale responses cannot restore it', async () => {
  const h = harness();
  h.requests[0].resolve(activeCall()); await flush();
  h.timers.get(1).fn();
  h.emit('group-call:updated', { type: 'call_ended', conversation_id: 'group', call_id: 'call' });
  assert.equal(h.changes.at(-1), null);
  h.requests[1].resolve(activeCall()); h.requests[2].resolve(activeCall()); await flush();
  assert.equal(h.changes.at(-1), null);
  h.stop();
});

test('an older HTTP response cannot replace the latest active call', async () => {
  const h = harness();
  h.emit('focus');
  h.requests[1].resolve(activeCall('new-call')); await flush();
  h.requests[0].resolve(activeCall('old-call')); await flush();
  assert.equal(h.changes.at(-1).sessionId, 'new-call');
  h.stop();
});

test('late end events and events for another group preserve the current call', async () => {
  const h = harness();
  h.requests[0].resolve(activeCall('new-call')); await flush();
  h.emit('group-call:updated', { type: 'call_ended', conversation_id: 'other-group', call_id: 'new-call' });
  assert.equal(h.requests.length, 1);
  h.emit('group-call:updated', { type: 'call_ended', conversation_id: 'group', call_id: 'old-call' });
  assert.equal(h.changes.at(-1).sessionId, 'new-call');
  h.stop();
});

test('switching conversations stops polling and ignores pending responses', async () => {
  const h = harness();
  h.stop();
  h.requests[0].resolve(activeCall()); await flush();
  assert.equal(h.changes.length, 0);
  assert.equal(h.timers.size, 0);
  assert.equal(h.listeners.size, 0);
});

test('reconnecting refreshes the banner and transient failures are retried by polling', async () => {
  const h = harness();
  h.requests[0].resolve(activeCall()); await flush();
  h.emit('socket:connect'); h.requests[1].reject(new Error('offline')); await flush();
  assert.equal(h.changes.at(-1).sessionId, 'call');
  h.timers.get(1).fn(); h.requests[2].resolve(null); await flush();
  assert.equal(h.changes.at(-1), null);
  h.stop();
});
