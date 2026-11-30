import assert from 'node:assert/strict';
import test from 'node:test';
import { canReadConversation, messageDeliveryStatus, messageReaders, unreadCountAfterRefresh } from '../src/common/helpers/readState.ts';

test('receiving a message does not imply that another member read it', () => {
  assert.equal(messageDeliveryStatus({ createdAt: 200 }, 'sender', {}), 'sent');
  assert.equal(messageDeliveryStatus({ createdAt: 200 }, 'sender', { sender: 300 }), 'sent');
  assert.equal(messageDeliveryStatus({ createdAt: 200 }, 'sender', { recipient: 199 }), 'sent');
  assert.equal(messageDeliveryStatus({ createdAt: 200 }, 'sender', { recipient: 200 }), 'read');
});

test('failed and pending messages cannot appear as read', () => {
  assert.equal(messageDeliveryStatus({ createdAt: 200, pending: true }, 'sender', { recipient: 300 }), 'sending');
  assert.equal(messageDeliveryStatus({ createdAt: 200, failed: true }, 'sender', { recipient: 300 }), 'failed');
});

test('a selected conversation is read only while its panel is visible and focused', () => {
  assert.equal(canReadConversation('chat', null, 'visible', true), false);
  assert.equal(canReadConversation('chat', 'other', 'visible', true), false);
  assert.equal(canReadConversation('chat', 'chat', 'hidden', true), false);
  assert.equal(canReadConversation('chat', 'chat', 'visible', false), false);
  assert.equal(canReadConversation('chat', 'chat', 'visible', true), true);
});

test('a delayed list refresh must not restore a badge for an acknowledged message', () => {
  assert.equal(unreadCountAfterRefresh({ unreadCount: 3, lastMessageAt: 200 }, 200), 0);
  assert.equal(unreadCountAfterRefresh({ unreadCount: 1, lastMessageAt: 201 }, 200), 1);
  assert.equal(unreadCountAfterRefresh({ unreadCount: 2, lastMessageAt: 200 }), 2);
});

test('a newer poll activity in the same second remains unread after refreshing the list', () => {
  const conversation = { unreadCount: 1, lastMessage: { createdAt: new Date(2000).toISOString() } };
  assert.equal(unreadCountAfterRefresh(conversation, 2300), 1);
  assert.equal(unreadCountAfterRefresh(conversation, 2300, 2600), 1);
  assert.equal(unreadCountAfterRefresh(conversation, 2300, 2200), 0);
});

test('seen text and avatars only include members with a receipt covering this message', () => {
  const members = [{ userId: 'sender' }, { userId: 'C' }, { userId: 'E' }];
  const message = { createdAt: 200 };
  assert.deepEqual(messageReaders(message, 'sender', members, {}), []);
  assert.deepEqual(messageReaders(message, 'sender', members, { sender: 300, C: 199 }), []);
  assert.deepEqual(messageReaders(message, 'sender', members, { C: 200, E: 100 }), [members[1]]);
  assert.deepEqual(messageReaders({ ...message, pending: true }, 'sender', members, { C: 300 }), []);
  assert.deepEqual(messageReaders({ ...message, failed: true }, 'sender', members, { C: 300 }), []);
});
