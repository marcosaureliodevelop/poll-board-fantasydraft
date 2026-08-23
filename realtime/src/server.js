import http from 'node:http';
import process from 'node:process';
import { WebSocket, WebSocketServer } from 'ws';
import { config } from './config.js';
import {
  normalizePollId,
  parsePollChangeType,
  parsePollListSubscription,
  parsePollUpdatedEvent,
  parseSubscription,
} from './poll-event.js';

const subscriptions = new Map();
const listSubscribers = new Set();
const sockets = new Set();
const websocketServer = new WebSocketServer({ noServer: true, clientTracking: false });

function sendJson(response, statusCode, body) {
  const serialized = JSON.stringify(body);

  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(serialized),
    'Cache-Control': 'no-store',
  });
  response.end(serialized);
}

function isAllowedOrigin(origin) {
  return !origin || config.allowedOrigins === null || config.allowedOrigins.has(origin);
}

function authorizeWebhook(request) {
  if (!config.webhookToken) {
    return true;
  }

  const authorization = request.headers.authorization ?? '';
  const bearerToken = authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : '';
  const token = request.headers['x-realtime-token'] ?? bearerToken;

  return token === config.webhookToken;
}

async function readJsonBody(request) {
  const declaredLength = Number(request.headers['content-length']);

  if (Number.isFinite(declaredLength) && declaredLength > config.maxBodyBytes) {
    const error = new Error('Request body is too large.');
    error.statusCode = 413;
    throw error;
  }

  const chunks = [];
  let bytesRead = 0;

  for await (const chunk of request) {
    bytesRead += chunk.length;

    if (bytesRead > config.maxBodyBytes) {
      const error = new Error('Request body is too large.');
      error.statusCode = 413;
      throw error;
    }

    chunks.push(chunk);
  }

  const body = Buffer.concat(chunks).toString('utf8').trim();

  if (!body) {
    const error = new Error('Request body is required.');
    error.statusCode = 400;
    throw error;
  }

  try {
    return JSON.parse(body);
  } catch {
    const error = new Error('Request body must be valid JSON.');
    error.statusCode = 400;
    throw error;
  }
}

function removeSubscription(socket) {
  if (socket.pollId !== undefined) {
    const subscribers = subscriptions.get(socket.pollId);
    subscribers?.delete(socket);

    if (subscribers?.size === 0) {
      subscriptions.delete(socket.pollId);
    }

    socket.pollId = undefined;
  }

  if (socket.isPollListSubscriber) {
    listSubscribers.delete(socket);
    socket.isPollListSubscriber = false;
  }
}

function subscribe(socket, pollId) {
  removeSubscription(socket);
  socket.pollId = pollId;

  if (!subscriptions.has(pollId)) {
    subscriptions.set(pollId, new Set());
  }

  subscriptions.get(pollId).add(socket);
}

function subscribeToPollList(socket) {
  removeSubscription(socket);
  socket.isPollListSubscriber = true;
  listSubscribers.add(socket);
}

function sendToSubscribers(subscribers, serializedMessage) {
  if (!subscribers) {
    return 0;
  }

  let delivered = 0;

  for (const socket of subscribers) {
    if (socket.readyState !== WebSocket.OPEN) {
      continue;
    }

    socket.send(serializedMessage, (error) => {
      if (error) {
        socket.terminate();
      }
    });
    delivered += 1;
  }

  return delivered;
}

function normalizeVoteCount(value) {
  const votesCount = Number(value);

  return Number.isSafeInteger(votesCount) && votesCount >= 0 ? votesCount : null;
}

function summarizePollForList(event, changeType) {
  const poll = event.payload;
  const optionVotes = Array.isArray(poll.options)
    ? poll.options.reduce((total, option) => total + (normalizeVoteCount(option?.votes_count) ?? 0), 0)
    : 0;

  return {
    id: event.pollId,
    title: typeof poll.title === 'string' ? poll.title : '',
    votes_count: normalizeVoteCount(poll.votes_count) ?? optionVotes,
    closes_at: typeof poll.closes_at === 'string' ? poll.closes_at : null,
    closed_at: typeof poll.closed_at === 'string' ? poll.closed_at : null,
    is_closed: changeType === 'closed' || Boolean(poll.is_closed),
  };
}

function broadcastPollUpdate(event, changeType) {
  const detailDelivered = sendToSubscribers(
    subscriptions.get(event.pollId),
    JSON.stringify(event),
  );

  if (changeType !== 'created' && changeType !== 'closed') {
    return detailDelivered;
  }

  const poll = summarizePollForList(event, changeType);
  const listEvent = {
    type: 'poll.list.changed',
    action: changeType,
    pollId: event.pollId,
    payload: poll,
    // Compatibility alias for clients that read the existing poll field.
    poll,
  };

  return detailDelivered + sendToSubscribers(listSubscribers, JSON.stringify(listEvent));
}

async function handleHttpRequest(request, response) {
  const requestUrl = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
  const { pathname } = requestUrl;

  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Realtime-Token',
      'Access-Control-Max-Age': '86400',
    });
    response.end();
    return;
  }

  if (request.method === 'GET' && pathname === '/health') {
    sendJson(response, 200, { status: 'ok', connections: sockets.size });
    return;
  }

  const acceptedWebhookPaths = new Set(['/events/poll-updated', '/events/vote']);

  if (request.method !== 'POST' || !acceptedWebhookPaths.has(pathname)) {
    sendJson(response, 404, { message: 'Route not found.' });
    return;
  }

  if (!authorizeWebhook(request)) {
    sendJson(response, 401, { message: 'Unauthorized webhook.' });
    return;
  }

  const body = await readJsonBody(request);

  try {
    const event = parsePollUpdatedEvent(body);
    const changeType = parsePollChangeType(body);
    const delivered = broadcastPollUpdate(event, changeType);

    sendJson(response, 202, { delivered });
  } catch (error) {
    sendJson(response, 422, { message: error.message });
  }
}

function rejectUpgrade(socket, statusCode, message) {
  socket.write(
    `HTTP/1.1 ${statusCode} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
  );
  socket.destroy();
}

const httpServer = http.createServer((request, response) => {
  handleHttpRequest(request, response).catch((error) => {
    console.error('Unexpected HTTP error', error);
    sendJson(response, error.statusCode ?? 500, { message: error.message ?? 'Internal server error.' });
  });
});

httpServer.on('upgrade', (request, socket, head) => {
  const requestUrl = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);

  if (requestUrl.pathname !== '/' && requestUrl.pathname !== '/ws') {
    rejectUpgrade(socket, 404, 'Not Found');
    return;
  }

  if (!isAllowedOrigin(request.headers.origin)) {
    rejectUpgrade(socket, 403, 'Forbidden');
    return;
  }

  const initialSubscription = {
    pollId: normalizePollId(requestUrl.searchParams.get('pollId')),
    isPollList: requestUrl.searchParams.get('channel') === 'poll-list',
  };

  websocketServer.handleUpgrade(request, socket, head, (websocket) => {
    websocketServer.emit('connection', websocket, initialSubscription);
  });
});

websocketServer.on('connection', (socket, initialSubscription) => {
  sockets.add(socket);
  socket.isAlive = true;

  if (initialSubscription.isPollList) {
    subscribeToPollList(socket);
  } else if (initialSubscription.pollId !== null) {
    subscribe(socket, initialSubscription.pollId);
  }

  socket.on('pong', () => {
    socket.isAlive = true;
  });

  socket.on('message', (rawMessage, isBinary) => {
    if (isBinary) {
      socket.send(JSON.stringify({ type: 'error', message: 'Only JSON text messages are supported.' }));
      return;
    }

    try {
      const message = JSON.parse(rawMessage.toString());

      if (parsePollListSubscription(message)) {
        subscribeToPollList(socket);
        socket.send(JSON.stringify({ type: 'poll.list.subscribed' }));
        return;
      }

      const pollId = parseSubscription(message);

      if (pollId === null) {
        return;
      }

      subscribe(socket, pollId);
      socket.send(JSON.stringify({ type: 'poll.subscribed', pollId }));
    } catch (error) {
      socket.send(JSON.stringify({ type: 'error', message: error.message }));
    }
  });

  socket.on('close', () => {
    removeSubscription(socket);
    sockets.delete(socket);
  });

  socket.on('error', () => {
    // The close handler performs all cleanup; avoiding noisy expected disconnect logs.
  });
});

const heartbeat = setInterval(() => {
  for (const socket of sockets) {
    if (!socket.isAlive) {
      socket.terminate();
      continue;
    }

    socket.isAlive = false;
    socket.ping();
  }
}, config.pingIntervalMs);
heartbeat.unref();

function shutdown(signal) {
  console.info(`Received ${signal}; shutting down realtime relay.`);
  clearInterval(heartbeat);

  for (const socket of sockets) {
    socket.close(1001, 'Server shutting down');
  }

  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5_000).unref();
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

httpServer.listen(config.port, config.host, () => {
  console.info(`Realtime relay listening on http://${config.host}:${config.port}`);
});
