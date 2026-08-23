import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePollId,
  parsePollChangeType,
  parsePollListSubscription,
  parsePollUpdatedEvent,
  parseSubscription,
} from '../src/poll-event.js';

test('normalizes valid integer poll ids', () => {
  assert.equal(normalizePollId('42'), 42);
  assert.equal(normalizePollId(7), 7);
  assert.equal(normalizePollId('0'), null);
  assert.equal(normalizePollId('abc'), null);
});

test('normalizes the canonical Laravel webhook payload', () => {
  const poll = { id: 4, title: 'Qual linguagem?', options: [] };

  assert.deepEqual(parsePollUpdatedEvent({ poll_id: 4, poll }), {
    type: 'poll.updated',
    pollId: 4,
    payload: poll,
    poll,
  });
});

test('accepts the camelCase relay compatibility payload', () => {
  const poll = { id: 5, title: 'Editor favorito?', options: [] };

  assert.deepEqual(parsePollUpdatedEvent({ type: 'poll.updated', pollId: 5, payload: poll }), {
    type: 'poll.updated',
    pollId: 5,
    payload: poll,
    poll,
  });
});

test('parses poll subscriptions', () => {
  assert.equal(parseSubscription({ type: 'poll.subscribe', pollId: '9' }), 9);
  assert.equal(parseSubscription({ type: 'unrelated' }), null);
  assert.throws(() => parseSubscription({ type: 'subscribe', pollId: 0 }), /positive integer/);
});

test('parses lifecycle change types and defaults older payloads to updated', () => {
  assert.equal(parsePollChangeType({}), 'updated');
  assert.equal(parsePollChangeType({ change_type: 'created' }), 'created');
  assert.equal(parsePollChangeType({ changeType: 'closed' }), 'closed');
  assert.throws(() => parsePollChangeType({ change_type: 'vote' }), /change_type/);
});

test('parses the dedicated Mural subscription', () => {
  assert.equal(parsePollListSubscription({ type: 'poll.list.subscribe' }), true);
  assert.equal(parsePollListSubscription({ type: 'poll-list.subscribe' }), true);
  assert.equal(parsePollListSubscription({ type: 'poll.subscribe', pollId: 1 }), false);
});
