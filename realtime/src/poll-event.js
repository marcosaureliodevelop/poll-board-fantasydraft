function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const pollChangeTypes = new Set(['created', 'closed', 'updated']);

export function normalizePollId(value) {
  const normalized = typeof value === 'string' ? value.trim() : value;

  if (typeof normalized === 'number') {
    return Number.isSafeInteger(normalized) && normalized > 0 ? normalized : null;
  }

  if (typeof normalized === 'string' && /^\d+$/.test(normalized)) {
    const number = Number(normalized);

    return Number.isSafeInteger(number) && number > 0 ? number : null;
  }

  return null;
}

/**
 * Normalizes the webhook variants supported for compatibility with Laravel.
 * The canonical input is `{ poll_id, poll }`; camelCase and `payload` aliases
 * are accepted so a deploy can update each service independently.
 */
export function parsePollUpdatedEvent(body) {
  if (!isPlainObject(body)) {
    throw new TypeError('The event body must be a JSON object.');
  }

  const poll = body.poll ?? body.payload;

  if (!isPlainObject(poll)) {
    throw new TypeError('The event must include a poll object.');
  }

  const pollId = normalizePollId(body.poll_id ?? body.pollId ?? poll.id);

  if (pollId === null) {
    throw new TypeError('The event must include a positive integer poll_id.');
  }

  return {
    type: 'poll.updated',
    pollId,
    payload: poll,
    // Kept during the transition for clients that consumed the earlier name.
    poll,
  };
}

export function parsePollChangeType(body) {
  if (!isPlainObject(body)) {
    throw new TypeError('The event body must be a JSON object.');
  }

  const changeType = body.change_type ?? body.changeType ?? 'updated';

  if (typeof changeType !== 'string' || !pollChangeTypes.has(changeType)) {
    throw new TypeError('change_type must be created, closed or updated.');
  }

  return changeType;
}

export function parseSubscription(message) {
  if (!isPlainObject(message)) {
    throw new TypeError('The WebSocket message must be a JSON object.');
  }

  if (message.type !== 'poll.subscribe' && message.type !== 'subscribe') {
    return null;
  }

  const pollId = normalizePollId(message.pollId ?? message.poll_id);

  if (pollId === null) {
    throw new TypeError('pollId must be a positive integer.');
  }

  return pollId;
}

export function parsePollListSubscription(message) {
  if (!isPlainObject(message)) {
    throw new TypeError('The WebSocket message must be a JSON object.');
  }

  return message.type === 'poll.list.subscribe' || message.type === 'poll-list.subscribe';
}
