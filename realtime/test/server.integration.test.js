import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import process from 'node:process';
import { WebSocket } from 'ws';

const port = 18_080;

function startRelay({ webhookToken = '' } = {}) {
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      ALLOWED_ORIGINS: '*',
      REALTIME_WEBHOOK_TOKEN: webhookToken,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Relay did not start in time.')), 5_000);
    let output = '';

    child.stdout.on('data', (chunk) => {
      output += chunk.toString();

      if (output.includes('Realtime relay listening')) {
        clearTimeout(timeout);
        resolve(child);
      }
    });
    child.stderr.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Relay exited before startup (${code}): ${output}`));
    });
  });
}

async function stopRelay(child) {
  if (child.exitCode !== null) {
    return;
  }

  child.kill('SIGTERM');
  await once(child, 'exit');
}

function waitForNoMessage(socket, timeoutMs = 120) {
  return new Promise((resolve, reject) => {
    const onMessage = () => {
      clearTimeout(timer);
      reject(new Error('The socket received an unexpected message.'));
    };
    const timer = setTimeout(() => {
      socket.off('message', onMessage);
      resolve();
    }, timeoutMs);

    socket.once('message', onMessage);
  });
}

test('authenticates and forwards a Laravel poll update only to its poll subscribers', async (context) => {
  const relay = await startRelay({ webhookToken: 'test-shared-secret' });
  context.after(() => stopRelay(relay));

  const subscriber = new WebSocket(`ws://127.0.0.1:${port}/?pollId=12`);
  await once(subscriber, 'open');
  context.after(() => subscriber.close());

  const expectedPoll = {
    id: 12,
    title: 'Melhor editor?',
    options: [{ id: 23, label: 'VS Code', votes_count: 4 }],
  };
  const webhookBody = JSON.stringify({ poll_id: 12, poll: expectedPoll });
  const unauthorizedResponse = await fetch(`http://127.0.0.1:${port}/events/poll-updated`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: webhookBody,
  });

  assert.equal(unauthorizedResponse.status, 401);

  const nextMessage = once(subscriber, 'message');
  const webhookResponse = await fetch(`http://127.0.0.1:${port}/events/poll-updated`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer test-shared-secret',
      'Content-Type': 'application/json',
    },
    body: webhookBody,
  });

  assert.equal(webhookResponse.status, 202);
  assert.deepEqual(await webhookResponse.json(), { delivered: 1 });

  const [rawEvent] = await nextMessage;
  assert.deepEqual(JSON.parse(rawEvent.toString()), {
    type: 'poll.updated',
    pollId: 12,
    payload: expectedPoll,
    poll: expectedPoll,
  });
});

test('forwards only created and closed summaries to Mural subscribers', async (context) => {
  const relay = await startRelay({ webhookToken: 'test-shared-secret' });
  context.after(() => stopRelay(relay));

  const muralSubscriber = new WebSocket(`ws://127.0.0.1:${port}/?channel=poll-list`);
  const pollSubscriber = new WebSocket(`ws://127.0.0.1:${port}/?pollId=15`);
  await Promise.all([once(muralSubscriber, 'open'), once(pollSubscriber, 'open')]);
  context.after(() => muralSubscriber.close());
  context.after(() => pollSubscriber.close());

  const createdPoll = {
    id: 15,
    title: 'Melhor linguagem?',
    closes_at: '2030-01-01T12:30:00.000Z',
    closed_at: null,
    is_closed: false,
    options: [
      { id: 1, label: 'PHP', votes_count: 0 },
      { id: 2, label: 'JavaScript', votes_count: 0 },
    ],
  };
  const expectedCreatedSummary = {
    id: 15,
    title: 'Melhor linguagem?',
    votes_count: 0,
    closes_at: '2030-01-01T12:30:00.000Z',
    closed_at: null,
    is_closed: false,
  };

  const muralCreation = once(muralSubscriber, 'message');
  const pollCreation = once(pollSubscriber, 'message');
  const createdResponse = await fetch(`http://127.0.0.1:${port}/events/poll-updated`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer test-shared-secret',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ poll_id: 15, poll: createdPoll, change_type: 'created' }),
  });

  assert.deepEqual(await createdResponse.json(), { delivered: 2 });
  const [rawMuralCreation] = await muralCreation;
  assert.deepEqual(JSON.parse(rawMuralCreation.toString()), {
    type: 'poll.list.changed',
    action: 'created',
    pollId: 15,
    payload: expectedCreatedSummary,
    poll: expectedCreatedSummary,
  });
  await pollCreation;

  const voteUpdate = {
    ...createdPoll,
    options: [
      { id: 1, label: 'PHP', votes_count: 1 },
      { id: 2, label: 'JavaScript', votes_count: 0 },
    ],
  };
  const noMuralVote = waitForNoMessage(muralSubscriber);
  const pollVote = once(pollSubscriber, 'message');
  const voteResponse = await fetch(`http://127.0.0.1:${port}/events/poll-updated`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer test-shared-secret',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ poll_id: 15, poll: voteUpdate, change_type: 'updated' }),
  });

  assert.deepEqual(await voteResponse.json(), { delivered: 1 });
  await noMuralVote;
  await pollVote;

  const closedPoll = {
    ...voteUpdate,
    closed_at: '2030-01-01T12:30:00.000Z',
    is_closed: true,
  };
  const muralClose = once(muralSubscriber, 'message');
  const pollClose = once(pollSubscriber, 'message');
  const closeResponse = await fetch(`http://127.0.0.1:${port}/events/poll-updated`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer test-shared-secret',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ poll_id: 15, poll: closedPoll, change_type: 'closed' }),
  });

  assert.deepEqual(await closeResponse.json(), { delivered: 2 });
  const [rawMuralClose] = await muralClose;
  const closeEvent = JSON.parse(rawMuralClose.toString());
  assert.equal(closeEvent.type, 'poll.list.changed');
  assert.equal(closeEvent.action, 'closed');
  assert.equal(closeEvent.payload.is_closed, true);
  assert.equal(closeEvent.payload.votes_count, 1);
  await pollClose;
});
