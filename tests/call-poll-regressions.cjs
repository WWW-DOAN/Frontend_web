const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, mocks, globals = {}) {
  const filename = path.resolve(__dirname, '../src/common', file);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const result = { exports: {} };
  vm.runInNewContext(code, {
    exports: result.exports, module: result,
    require: (name) => {
      if (name in mocks) return mocks[name];
      throw new Error(`Unexpected dependency: ${name}`);
    }, console, ...globals,
  }, { filename });
  return result.exports;
}

function harness(overrides = {}) {
  const timers = [];
  const signals = [];
  const errors = [];
  let userId = 'old-account';
  let mediaRequests = 0;
  let starts = 0;
  const state = { active: false, status: 'idle', callId: null, conversationId: null };
  for (const [name, key] of Object.entries({ setStarting: 'isStarting', setEnding: 'isEnding', setError: 'error', setLocalStream: 'localStream', setAnswering: 'isAnswering' })) {
    state[name] = (value) => { state[key] = value; };
  }
  state.initiateCall = (params) => Object.assign(state, params, { active: true, status: 'ringing' });
  state.setConnecting = () => { state.status = 'connecting'; };
  state.setEnded = () => Object.assign(state, { active: false, status: 'ended' });
  state.resetCall = () => Object.assign(state, { active: false, status: 'idle', callId: null, conversationId: null, isEnding: false });
  const stream = { getTracks: () => [{ stop() {} }] };
  class Peer {
    addTrack() {}
    async createOffer() { return { type: 'offer', sdp: 'fixture' }; }
    async setLocalDescription(sdp) { this.localDescription = sdp; }
    close() { this.closed = true; }
  }
  const { matchesCall } = load('helpers/callSignal.ts', {});
  const { isDirectConversationBlocked } = load('helpers/messageBlock.helpers.ts', {});
  const blockedUsers = overrides.blocked ? [{ id: 'peer' }] : [];
  const mediaGlobals = {
    navigator: overrides.missingMediaDevices ? {} : { mediaDevices: { getUserMedia: async () => { mediaRequests++; if (overrides.mediaError) throw overrides.mediaError; return stream; } } },
    window: { isSecureContext: !overrides.insecure, location: { href: 'http://192.168.0.7:3000/me' } },
    URL,
  };
  const { requireMediaDevices } = load('helpers/mediaDevices.ts', {}, mediaGlobals);
  const service = {
    getIceServers: async () => ({ iceServers: [] }),
    startCall: async () => { starts++; return { id: 'call-' + starts }; },
    heartbeatCall: async () => ({ status: 'ONGOING' }),
    endCall: async () => ({}), ...overrides,
  };
  const actions = load('action/call-1-1.action.ts', {
    '../store/useCallStore': { useCallStore: { getState: () => state } },
    '../store/useChatStore': { useChatStore: { getState: () => ({
      currentUserId: userId, conversationDetailById: {},
      listConversation: [{ id: 'conversation', type: 'DIRECT', members: [{ userId }, { userId: 'peer' }] }],
    }) } },
    '../store/useFriendStore': { useFriendStore: { getState: () => ({ blockedUsers }) } },
    '../helpers/messageBlock.helpers': { isDirectConversationBlocked },
    '../service/call-service': { callService: service },
    '../socket/socket': { sendSocketMessage: (destination, body) => signals.push({ destination, body }), subscribeToConversation() {} },
    '../utilities/utils': { getcurrentUserId: () => userId },
    '../helpers/callSignal': { matchesCall },
    '../helpers/mediaDevices': { requireMediaDevices },
    '../service/ringtone': { playRingtone() {}, playBusyTone() {}, stopRingtone() {} },
    'react-toastify': { toast: { error: (message) => errors.push(message) } },
  }, {
    ...mediaGlobals,
    RTCPeerConnection: Peer,
    setTimeout: (fn, ms) => { const timer = { fn, ms }; timers.push(timer); return timer; },
    clearTimeout: (timer) => { if (timer) timer.cancelled = true; },
  });
  return { actions, state, signals, errors, timers, unblock: () => { blockedUsers.length = 0; },
    switchUser: (id) => { userId = id; }, starts: () => starts, mediaRequests: () => mediaRequests };
}

test('blocked direct calls and callbacks stop before requesting the microphone or contacting the server', async () => {
  const h = harness({ blocked: true });
  for (const type of ['AUDIO', 'VIDEO']) await h.actions.startCall('conversation', type);
  assert.equal(h.mediaRequests(), 0);
  assert.equal(h.starts(), 0);
  assert.equal(h.signals.length, 0);
  assert.ok(h.errors.every(message => message.includes('bỏ chặn')));
  h.unblock();
  await h.actions.startCall('conversation', 'AUDIO');
  assert.equal(h.starts(), 1);
});

test('answering a pending call after blocking closes it without requesting the microphone', async () => {
  const h = harness({ blocked: true });
  h.state.initiateCall({ callId: 'pending', conversationId: 'conversation', type: 'VIDEO' });
  await h.actions.answerCall('conversation', 'pending');
  assert.equal(h.mediaRequests(), 0);
  assert.equal(h.state.active, false);
  assert.match(h.errors[0], /bỏ chặn/);
});

test('switching accounts does not treat the current account own hangup as a remote hangup', () => {
  const h = harness();
  h.actions.initCallUser();
  h.switchUser('nguyenvana');
  h.state.initiateCall({ callId: 'new-call', conversationId: 'conversation' });
  h.actions.handleCallSignal({ type: 'hangup', sender_id: 'nguyenvana', conversation_id: 'conversation', call_id: 'new-call' });
  assert.equal(h.state.active, true);
});

test('late and unrelated hangups do not end the active call', () => {
  const h = harness();
  h.state.initiateCall({ callId: 'new-call', conversationId: 'conversation' });
  for (const identity of [{ conversation_id: 'other' }, { conversation_id: 'conversation', call_id: 'old-call' }, {}]) {
    h.actions.handleCallSignal({ type: 'hangup', sender_id: 'other-user', ...identity });
    assert.equal(h.state.active, true);
  }
  h.actions.handleCallSignal({ type: 'hangup', sender_id: 'other-user', conversation_id: 'conversation', call_id: 'new-call' });
  assert.equal(h.state.status, 'ended');
});

test('finishing an old HTTP end request and its timer preserve a newly started call', async () => {
  let finish;
  const h = harness({ endCall: () => new Promise((resolve) => { finish = resolve; }) });
  h.state.initiateCall({ callId: 'old-call', conversationId: 'conversation' });
  const ending = h.actions.endCall();
  h.state.initiateCall({ callId: 'new-call', conversationId: 'conversation' });
  finish();
  await ending;
  h.timers.filter((t) => t.ms === 1000 && !t.cancelled).forEach((t) => t.fn());
  assert.equal(h.state.callId, 'new-call');
  assert.equal(h.state.active, true);
  assert.equal(h.signals[0].body.call_id, 'old-call');
});

test('double clicking start makes only one media request and one call', async () => {
  const h = harness();
  await Promise.all([h.actions.startCall('conversation', 'AUDIO'), h.actions.startCall('conversation', 'AUDIO')]);
  assert.equal(h.mediaRequests(), 1);
  assert.equal(h.starts(), 1);
  assert.ok(h.signals.every((signal) => signal.body.call_id === 'call-1'));
});

test('an unanswered outgoing call ends at 30 seconds with the no_answer reason', async () => {
  const endings = [];
  const h = harness({ endCall: async (...args) => { endings.push(args); } });
  await h.actions.startCall('conversation', 'AUDIO');
  h.timers.find((timer) => timer.ms === 30000).fn();
  assert.equal(h.state.active, false);
  assert.equal(endings[0][2], 'no_answer');
});

test('a ringing timer from an old call cannot hang up a new call', async () => {
  const h = harness();
  await h.actions.startCall('conversation', 'AUDIO');
  const timeout = h.timers.find((timer) => timer.ms === 30000);
  h.state.initiateCall({ callId: 'new-call', conversationId: 'conversation' });
  timeout.fn();
  assert.equal(h.state.callId, 'new-call');
  assert.equal(h.state.active, true);
});

test('a server-expired call stops the caller when the socket notification was missed', async () => {
  const h = harness({ heartbeatCall: async () => ({ status: 'MISSED' }) });
  await h.actions.startCall('conversation', 'AUDIO');
  await h.timers.find((timer) => timer.ms === 5000).fn();
  assert.equal(h.state.active, false);
});

test('answering a call which already ended is fatal and does not create a peer connection', async () => {
  const h = harness({ joinCall: async () => { throw new Error('Call is no longer active'); } });
  h.state.initiateCall({ callId: 'expired', conversationId: 'conversation', type: 'AUDIO' });
  await h.actions.answerCall('conversation', 'expired');
  assert.equal(h.state.active, false);
  assert.match(h.errors[0], /no longer active/);
});

test('call metadata survives realtime normalization and distinguishes a zero-second accepted call from a missed call', () => {
  const { normalizeMessage } = load('helpers/chat.helpers.ts', {});
  const { getCallLogView } = load('helpers/callLog.ts', {});
  const message = normalizeMessage({ message_id: 'log', conversation_id: 'conversation', sender_id: 'caller',
    content_type: 'CALL', metadata: { isGroup: false, status: 'MISSED', callType: 'VIDEO', duration: 0 } });
  assert.equal(message.type, 'system');
  assert.equal(message.system_event_type, 'CALL_LOG');
  assert.equal(getCallLogView(message).title, 'Cuộc gọi nhỡ');
  assert.equal(getCallLogView(message).type, 'VIDEO');
  assert.equal(getCallLogView({ ...message, metadata: { ...message.metadata, status: 'ENDED' } }).missed, false);
});

test('denied media permission displays an error without ringing or hanging up another call', async () => {
  for (const type of ['AUDIO', 'VIDEO']) {
    const h = harness({ mediaError: { name: 'NotAllowedError' } });
    await h.actions.startCall('conversation', type);
    assert.equal(h.starts(), 0);
    assert.equal(h.signals.length, 0);
    assert.match(h.errors[0], /cho phép/);
    assert.equal(h.state.isStarting, false);
  }
});

test('HTTP LAN pages explain the localhost fix before starting voice or video calls', async () => {
  for (const type of ['AUDIO', 'VIDEO']) {
    const h = harness({ insecure: true, missingMediaDevices: true });
    await h.actions.startCall('conversation', type);
    assert.equal(h.starts(), 0);
    assert.equal(h.signals.length, 0);
    assert.equal(h.mediaRequests(), 0);
    assert.match(h.errors[0], /http:\/\/localhost:3000/);
    assert.doesNotMatch(h.errors[0], /undefined/);
  }
});

test('unavailable media APIs show an actionable error without calling the backend', async () => {
  const h = harness({ missingMediaDevices: true });
  await h.actions.startCall('conversation', 'AUDIO');
  assert.equal(h.starts(), 0);
  assert.match(h.errors[0], /micro\/camera/);
});

test('switching accounts replaces the STOMP connection and its authentication headers', () => {
  const clients = [];
  class Client {
    constructor(options) { this.options = options; clients.push(this); }
    activate() { this.active = true; }
    deactivate() { this.active = false; this.deactivated = true; }
  }
  const socket = load('socket/socket.ts', {
    '@stomp/stompjs': { Client }, 'sockjs-client': {}, '../action/call.action': {},
  }, { process: { env: {} } });
  socket.connectSocket('token-a', 'account-a');
  socket.connectSocket('token-b', 'account-b');
  assert.equal(clients.length, 2);
  assert.equal(clients[0].deactivated, true);
  assert.equal(clients[1].options.connectHeaders.Authorization, 'Bearer token-b');
});

test('poll deletion and vote withdrawal surface HTTP failures instead of reporting success', async () => {
  const { chatService } = load('service/chat-service.ts', {
    '../api/http': { default: {
      delete: async () => ({ ok: false, payload: { message: 'Permission denied' } }),
      post: async () => ({ ok: false, payload: { message: 'Poll is closed' } }),
    } },
    '../api/path': { API: { API_CONVERSATIONS_POLLS_DELETE: () => '/poll', API_CONVERSATIONS_POLLS_WITHDRAW: () => '/vote', API_CONVERSATIONS_POLLS_VOTE: () => '/vote' } },
    uuid: {},
  });
  await assert.rejects(chatService.deletePoll('conversation', 'poll'), /Permission denied/);
  await assert.rejects(chatService.withdrawVote('conversation', 'poll'), /Permission denied/);
  await assert.rejects(chatService.votePoll('conversation', 'poll', { option_ids: ['option'] }), /Poll is closed/);
});

test('poll creation surfaces the server five-poll limit instead of reporting success', async () => {
  const { chatService } = load('service/chat-service.ts', {
    '../api/http': { default: { post: async () => ({ ok: false, payload: { message: 'Mỗi nhóm chỉ được có tối đa 5 cuộc bình chọn đang mở' } }) } },
    '../api/path': { API: { API_CONVERSATIONS_POLLS_CREATE: () => '/polls' } }, uuid: {},
  });
  await assert.rejects(chatService.createPoll('group', { question: 'Sixth', options: ['A', 'B'] }), /tối đa 5/);
});

test('poll activity banners describe the voter, change and withdrawal and preserve anonymity', () => {
  const { SystemEventType } = load('interface/chat-interface.ts', {});
  const { buildSystemMessageText } = load('helpers/systemMessage.helpers.ts', {
    '@/src/common/interface/chat-interface': { SystemEventType }, './callLog': {},
  });
  const message = { metadata: { actor_name: 'Nguyễn Văn An', poll_question: 'Chọn công việc' } };
  assert.equal(buildSystemMessageText({ ...message, system_event_type: 'POLL_VOTED' }), 'Nguyễn Văn An đã bình chọn trong "Chọn công việc"');
  assert.match(buildSystemMessageText({ ...message, system_event_type: 'POLL_VOTE_CHANGED' }), /đã thay đổi bình chọn/);
  assert.match(buildSystemMessageText({ ...message, system_event_type: 'POLL_VOTE_WITHDRAWN' }), /đã thu hồi bình chọn/);
  const anonymous = buildSystemMessageText({ ...message, system_event_type: 'POLL_VOTED', metadata: { ...message.metadata, is_anonymous: true } });
  assert.match(anonymous, /^Một thành viên đã bình chọn/);
  assert.ok(!anonymous.includes('Nguyễn Văn An'));
});

test('poll cards are inserted chronologically between ordinary chat messages', () => {
  const { buildPollTimeline } = load('helpers/pollTimeline.helpers.ts', {});
  const before = { messageId: 'before', body: 'Tin nhắn trước', attachments: [], createdAt: 1000 };
  const after = { messageId: 'after', body: 'Tin nhắn sau', attachments: [], createdAt: 3000 };
  const poll = { id: 'poll', conversationId: 'group', createdBy: 'a', createdAt: new Date(2000).toISOString() };
  const timeline = buildPollTimeline([before, after], [poll]);
  assert.deepEqual(Array.from(timeline, item => item.messageId), ['before', 'poll-poll', 'after']);
  assert.equal(timeline[1].system_event_type, 'POLL_CARD');
  assert.equal(timeline[0].body, before.body);
  assert.equal(timeline[2].body, after.body);
});

test('existing poll attachments produce one timeline card and preserve accompanying text and files', () => {
  const { buildPollTimeline } = load('helpers/pollTimeline.helpers.ts', {});
  const poll = { id: 'poll', conversationId: 'group', createdBy: 'a', createdAt: new Date(1000).toISOString() };
  const attachment = { type: 'poll', key: 'poll' };
  const original = { messageId: 'original', body: '[Bình chọn] Chọn công việc', attachments: [attachment], createdAt: 1500 };
  const mixed = { messageId: 'mixed', body: 'Tài liệu cho bình chọn', attachments: [attachment, { type: 'file', key: 'report' }], createdAt: 2000 };
  const timeline = buildPollTimeline([original, mixed], [poll]);
  assert.equal(timeline.filter(message => message.system_event_type === 'POLL_CARD').length, 1);
  assert.equal(timeline[0].messageId, 'original');
  assert.equal(timeline[1].body, mixed.body);
  assert.equal(timeline[1].attachments.length, 1);
  assert.equal(timeline[1].attachments[0].key, 'report');
  assert.equal(mixed.attachments.length, 2, 'source messages must remain intact');
});

test('poll activities count as unread until acknowledged and never count the current user own vote', () => {
  const { isUnreadMessage } = load('helpers/readState.ts', {});
  const message = { senderId: 'other', createdAt: 2000, type: 'system', message_type: 'system' };
  for (const event of ['POLL_VOTED', 'POLL_VOTE_CHANGED', 'POLL_VOTE_WITHDRAWN']) {
    const activity = { ...message, system_event_type: event };
    assert.equal(isUnreadMessage(activity, 'me', 1000), true);
    assert.equal(isUnreadMessage(activity, 'me', 2000), false);
    assert.equal(isUnreadMessage({ ...activity, senderId: 'me' }, 'me', 1000), false);
  }
  assert.equal(isUnreadMessage({ ...message, system_event_type: 'MEMBER_ADDED' }, 'me'), false);
  assert.equal(isUnreadMessage({ ...message, system_event_type: 'CALL_LOG', metadata: { isGroup: false } }, 'me'), true);
});
