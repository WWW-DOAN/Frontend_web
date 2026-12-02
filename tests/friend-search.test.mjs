import assert from 'node:assert/strict';
import test from 'node:test';
import { filterFriendsByName, normalizeSearchText } from '../src/common/helpers/friendSearch.helpers.ts';

const friends = [
  { id: 'a', name: 'Phạm Thị D' },
  { id: 'b', name: 'Hoàng Vương E' },
  { id: 'c', name: 'Võ Huỳnh Đức' },
  { id: 'd', name: 'Mingon' },
  { id: 'e', name: 'Lê Đình C' },
];

test('an empty keyword keeps every friend', () => {
  assert.equal(filterFriendsByName(friends, ''), friends);
  assert.equal(filterFriendsByName(friends, '   '), friends);
});

test('the keyword filters friends by name, case-insensitively', () => {
  assert.deepEqual(filterFriendsByName(friends, 'Mingon').map(f => f.id), ['d']);
  assert.deepEqual(filterFriendsByName(friends, 'mingon').map(f => f.id), ['d']);
  assert.deepEqual(filterFriendsByName(friends, 'MINGON').map(f => f.id), ['d']);
});

test('the keyword matches a partial name inside the list', () => {
  assert.deepEqual(filterFriendsByName(friends, 'vương').map(f => f.id), ['b']);
});

test('the keyword ignores Vietnamese diacritics so unaccented typing still matches', () => {
  assert.deepEqual(filterFriendsByName(friends, 'duc').map(f => f.id), ['c']);
  assert.deepEqual(filterFriendsByName(friends, 'Vo Huynh').map(f => f.id), ['c']);
  assert.deepEqual(filterFriendsByName(friends, 'le dinh').map(f => f.id), ['e']);
  assert.equal(normalizeSearchText('Đức'), 'duc');
});

test('a keyword with no match returns an empty list', () => {
  assert.deepEqual(filterFriendsByName(friends, 'khong-co-ai'), []);
});
