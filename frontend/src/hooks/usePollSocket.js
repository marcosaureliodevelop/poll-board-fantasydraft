import { useEffect, useRef, useState } from 'react';

const socketBaseUrl = (import.meta.env.VITE_WS_URL ?? 'ws://localhost:8080').replace(/\/$/, '');
const MAX_RECONNECT_DELAY = 10_000;

function makeSocketUrl(pollId) {
  const url = new URL(socketBaseUrl);
  url.searchParams.set('pollId', pollId);
  return url.toString();
}

export function usePollSocket(pollId, onPollUpdated, onConnected) {
  const [connectionState, setConnectionState] = useState('idle');
  const pollUpdateCallbackRef = useRef(onPollUpdated);
  const connectedCallbackRef = useRef(onConnected);

  useEffect(() => {
    pollUpdateCallbackRef.current = onPollUpdated;
  }, [onPollUpdated]);

  useEffect(() => {
    connectedCallbackRef.current = onConnected;
  }, [onConnected]);

  useEffect(() => {
    if (!pollId) {
      setConnectionState('idle');
      return undefined;
    }

    let socket;
    let reconnectTimer;
    let reconnectAttempts = 0;
    let isDisposed = false;

    const connect = () => {
      setConnectionState(reconnectAttempts ? 'reconnecting' : 'connecting');
      socket = new WebSocket(makeSocketUrl(pollId));

      socket.addEventListener('open', () => {
        if (isDisposed) {
          return;
        }

        reconnectAttempts = 0;
        setConnectionState('connected');

        // O relay atual filtra por query string; esta mensagem mantém o cliente
        // compatível com relays que adotem assinatura explícita.
        socket.send(JSON.stringify({ type: 'poll.subscribe', pollId }));

        // The relay intentionally does not retain a snapshot. Reconcile through
        // REST after every open (including reconnects) to cover updates emitted
        // while this client had no active socket.
        Promise.resolve(connectedCallbackRef.current?.(pollId)).catch(() => {});
      });

      socket.addEventListener('message', (event) => {
        try {
          const message = JSON.parse(event.data);
          const nextPoll = message.payload ?? message.poll;

          if (message.type === 'poll.updated' && Number(nextPoll?.id) === Number(pollId)) {
            pollUpdateCallbackRef.current(nextPoll);
          }
        } catch {
          // Mensagens inválidas não devem derrubar a visualização da enquete.
        }
      });

      socket.addEventListener('error', () => {
        // O evento close abaixo centraliza a reconexão para evitar duplicidade.
      });

      socket.addEventListener('close', () => {
        if (isDisposed) {
          return;
        }

        reconnectAttempts += 1;
        setConnectionState('reconnecting');
        const delay = Math.min(1_000 * 2 ** (reconnectAttempts - 1), MAX_RECONNECT_DELAY);
        reconnectTimer = window.setTimeout(connect, delay);
      });
    };

    connect();

    return () => {
      isDisposed = true;
      window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [pollId]);

  return connectionState;
}
