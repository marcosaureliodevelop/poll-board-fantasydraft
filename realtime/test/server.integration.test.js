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
