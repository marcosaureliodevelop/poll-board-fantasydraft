import 'dotenv/config';

function positiveInteger(value, fallback) {
  const number = Number(value);

  return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}

function parseAllowedOrigins(value) {
  const origins = (value ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return origins.includes('*') ? null : new Set(origins);
}

export const config = {
  host: process.env.HOST ?? '0.0.0.0',
  port: positiveInteger(process.env.PORT, 8080),
  allowedOrigins: parseAllowedOrigins(process.env.ALLOWED_ORIGINS),
  webhookToken: process.env.REALTIME_WEBHOOK_TOKEN ?? '',
  maxBodyBytes: positiveInteger(process.env.MAX_BODY_BYTES, 1_048_576),
  pingIntervalMs: positiveInteger(process.env.PING_INTERVAL_MS, 30_000),
};
