const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api').replace(/\/$/, '');
const VOTER_ID_STORAGE_KEY = 'poll-board.voter-id';

function createVoterId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function getVoterId() {
  try {
    const storedVoterId = window.localStorage.getItem(VOTER_ID_STORAGE_KEY);

    if (storedVoterId) {
      return storedVoterId;
    }

    const voterId = createVoterId();
    window.localStorage.setItem(VOTER_ID_STORAGE_KEY, voterId);
    return voterId;
  } catch {
    // The fallback still lets the current page work if storage is unavailable.
    return createVoterId();
  }
}

function getAuthHeaders() {
  const token = import.meta.env.VITE_API_TOKEN;

  return {
    'X-Voter-Id': getVoterId(),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parseResponse(response) {
  const contentType = response.headers.get('content-type') ?? '';
  const body = contentType.includes('application/json') ? await response.json() : null;

  if (response.ok) {
    return body;
  }

  const message = body?.message ?? 'Não foi possível concluir a solicitação.';
  const error = new Error(message);
  error.status = response.status;
  error.validationErrors = body?.errors;
  throw error;
}

export async function apiRequest(path, options = {}) {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...getAuthHeaders(),
      ...options.headers,
    },
  });

  return parseResponse(response);
}
