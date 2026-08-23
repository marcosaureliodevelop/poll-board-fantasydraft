import { useEffect, useRef, useState } from 'react';
import { realtimeSocketBaseUrl } from '../config/realtime';

const MAX_RECONNECT_DELAY = 10_000;

function makeSocketUrl() {
  const url = new URL(realtimeSocketBaseUrl);
  url.searchParams.set('channel', 'poll-list');
  return url.toString();
}

export function usePollListSocket(enabled, onPollLifecycleChanged, onConnected) {
  const [connectionState, setConnectionState] = useState('idle');
  const lifecycleCallbackRef = useRef(onPollLifecycleChanged);
  const connectedCallbackRef = useRef(onConnected);

  useEffect(() => {
    lifecycleCallbackRef.current = onPollLifecycleChanged;
  }, [onPollLifecycleChanged]);

  useEffect(() => {
    connectedCallbackRef.current = onConnected;
  }, [onConnected]);

  useEffect(() => {
    if (!enabled) {
      setConnectionState('idle');
      return undefined;
    }

    let socket;
    let reconnectTimer;
    let reconnectAttempts = 0;
    let isDisposed = false;

    const connect = () => {
      setConnectionState(reconnectAttempts ? 'reconnecting' : 'connecting');
      socket = new WebSocket(makeSocketUrl());

      socket.addEventListener('open', () => {
        if (isDisposed) {
          return;
        }

        reconnectAttempts = 0;
        setConnectionState('connected');
        socket.send(JSON.stringify({ type: 'poll.list.subscribe' }));

        // Lifecycle events are not retained by the relay. Reconcile as soon as
        // the socket opens (and after every reconnect) so an event emitted
        // while the connection was being established is not delayed until the
        // regular one-minute vote refresh.
        void Promise.resolve()
          .then(() => connectedCallbackRef.current?.())
          .catch(() => {});
      });

      socket.addEventListener('message', (event) => {
        try {
          const message = JSON.parse(event.data);
          const nextPoll = message.payload ?? message.poll;

          if (
            message.type === 'poll.list.changed'
            && (message.action === 'created' || message.action === 'closed')
          ) {
            lifecycleCallbackRef.current?.(nextPoll);
          }
        } catch {
          // Invalid relay messages must not interrupt the Mural.
        }
      });

      socket.addEventListener('error', () => {
        // The close event centralizes reconnection and avoids duplicate timers.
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
  }, [enabled]);

  return connectionState;
}