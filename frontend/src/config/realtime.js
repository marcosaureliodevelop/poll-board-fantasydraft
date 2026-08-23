export const realtimeSocketBaseUrl = (
  import.meta.env.VITE_WS_URL ?? 'ws://localhost:8080'
).replace(/\/$/, '');