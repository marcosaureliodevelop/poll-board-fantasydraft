import { act, renderHook } from '@testing-library/react';
jest.mock('../config/realtime', () => ({
  realtimeSocketBaseUrl: 'ws://localhost:8080',
}));

const { usePollListSocket } = require('./usePollListSocket');

class MockWebSocket {
  static instances = [];

  constructor(url) {
    this.url = url;
    this.listeners = new Map();
    this.send = jest.fn();
    MockWebSocket.instances.push(this);
  }

  addEventListener(type, callback) {
    const callbacks = this.listeners.get(type) ?? [];
    callbacks.push(callback);
    this.listeners.set(type, callbacks);
  }

  close() {
    this.emit('close');
  }

  emit(type, event = {}) {
    for (const callback of this.listeners.get(type) ?? []) {
      callback(event);
    }
  }
}

async function flushPromises() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe('usePollListSocket', () => {
  let originalWebSocket;

  beforeEach(() => {
    jest.useFakeTimers();
    MockWebSocket.instances = [];
    originalWebSocket = global.WebSocket;
    global.WebSocket = MockWebSocket;
  });

  afterEach(() => {
    global.WebSocket = originalWebSocket;
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('reconciles on initial connection and reconnect while forwarding lifecycle events', async () => {
    const onPollLifecycleChanged = jest.fn();
    const onConnected = jest.fn();
    const poll = {
      id: 31,
      title: 'Enquete recebida pelo Mural',
      votes_count: 0,
      closes_at: '2030-01-01T12:20:00.000Z',
      closed_at: null,
      is_closed: false,
    };

    const { result, unmount } = renderHook(() => usePollListSocket(
      true,
      onPollLifecycleChanged,
      onConnected,
    ));
    const firstSocket = MockWebSocket.instances[0];

    expect(firstSocket.url).toBe('ws://localhost:8080/?channel=poll-list');

    act(() => {
      firstSocket.emit('open');
    });
    await flushPromises();

    expect(result.current).toBe('connected');
    expect(firstSocket.send).toHaveBeenCalledWith(JSON.stringify({ type: 'poll.list.subscribe' }));
    expect(onConnected).toHaveBeenCalledTimes(1);

    act(() => {
      firstSocket.emit('message', {
        data: JSON.stringify({ type: 'poll.list.changed', action: 'created', payload: poll }),
      });
    });

    expect(onPollLifecycleChanged).toHaveBeenCalledWith(poll);

    const closedPoll = {
      ...poll,
      closed_at: '2030-01-01T12:05:00.000Z',
      is_closed: true,
    };

    act(() => {
      firstSocket.emit('message', {
        data: JSON.stringify({ type: 'poll.list.changed', action: 'closed', payload: closedPoll }),
      });
    });

    expect(onPollLifecycleChanged).toHaveBeenLastCalledWith(closedPoll);

    act(() => {
      firstSocket.emit('close');
      jest.advanceTimersByTime(1_000);
    });

    const secondSocket = MockWebSocket.instances[1];
    act(() => {
      secondSocket.emit('open');
    });
    await flushPromises();

    expect(onConnected).toHaveBeenCalledTimes(2);

    unmount();
  });
});