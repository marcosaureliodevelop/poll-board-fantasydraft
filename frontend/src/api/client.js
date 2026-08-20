const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api').replace(/\/$/, '');

function getAuthHeaders() {
  const token = import.meta.env.VITE_API_TOKEN;

  return token ? { Authorization: `Bearer ${token}` } : {};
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
