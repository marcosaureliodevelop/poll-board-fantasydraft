import { act, renderHook } from '@testing-library/react';
import { fetchPolls } from '../api/polls';
import { POLL_LIST_REFRESH_INTERVAL_MS, usePollList } from './usePollList';

jest.mock('../api/polls', () => ({
  fetchPolls: jest.fn(),
}));

async function flushPromises() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe('usePollList', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2030-01-01T12:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.resetAllMocks();
  });

  it('loads the list initially and refreshes vote totals automatically every minute', async () => {
    fetchPolls
      .mockResolvedValueOnce([{
        id: 12,
        title: 'Enquete aberta',
        votes_count: 1,
        closes_at: '2030-01-01T12:10:00.000Z',
        closed_at: null,
        is_closed: false,
      }])
      .mockResolvedValueOnce([{
        id: 12,
        title: 'Enquete aberta',
        votes_count: 3,
        closes_at: '2030-01-01T12:10:00.000Z',
        closed_at: null,
        is_closed: false,
      }]);

    const { result, unmount } = renderHook(() => usePollList());
    await flushPromises();

    expect(fetchPolls).toHaveBeenCalledTimes(1);
    expect(result.current.polls[0]).toMatchObject({ id: 12, votes_count: 1, is_closed: false });

    act(() => {
      jest.advanceTimersByTime(POLL_LIST_REFRESH_INTERVAL_MS - 1);
    });
    await flushPromises();

    expect(fetchPolls).toHaveBeenCalledTimes(1);

    act(() => {
      jest.advanceTimersByTime(1);
    });
    await flushPromises();

    expect(fetchPolls).toHaveBeenCalledTimes(2);
    expect(result.current.polls[0]).toMatchObject({ id: 12, votes_count: 3, is_closed: false });

    unmount();
    act(() => {
      jest.advanceTimersByTime(POLL_LIST_REFRESH_INTERVAL_MS);
    });

    expect(fetchPolls).toHaveBeenCalledTimes(2);
  });

  it('applies creation and closing immediately without taking vote totals from WebSocket', async () => {
    fetchPolls.mockResolvedValueOnce([{
      id: 12,
      title: 'Enquete atual',
      votes_count: 2,
      closes_at: '2030-01-01T12:10:00.000Z',
      closed_at: null,
      is_closed: false,
    }]);

    const { result } = renderHook(() => usePollList());
    await flushPromises();

    act(() => {
      result.current.applyRealtimeUpdate({
        id: 13,
        title: 'Enquete nova',
        votes_count: 0,
        closes_at: '2030-01-01T12:20:00.000Z',
        closed_at: null,
        is_closed: false,
      });
    });

    expect(result.current.polls[0]).toMatchObject({ id: 13, title: 'Enquete nova', votes_count: 0, is_closed: false });

    act(() => {
      result.current.applyRealtimeUpdate({
        id: 12,
        title: 'Enquete atual',
        votes_count: 99,
        closes_at: '2030-01-01T12:10:00.000Z',
        closed_at: '2030-01-01T12:05:00.000Z',
        is_closed: true,
      });
    });

    const closedPoll = result.current.polls.find((poll) => poll.id === 12);
    expect(closedPoll).toMatchObject({
      votes_count: 2,
      is_closed: true,
      closed_at: '2030-01-01T12:05:00.000Z',
    });
  });

  it('queues a reconciliation when the socket opens during an in-flight list request', async () => {
    let resolveInitialRequest;
    const initialRequest = new Promise((resolve) => {
      resolveInitialRequest = resolve;
    });

    fetchPolls
      .mockImplementationOnce(() => initialRequest)
      .mockResolvedValueOnce([{
        id: 18,
        title: 'Enquete criada durante a conexão',
        votes_count: 0,
        closes_at: '2030-01-01T12:20:00.000Z',
        closed_at: null,
        is_closed: false,
      }]);

    const { result } = renderHook(() => usePollList());
    await flushPromises();

    act(() => {
      void result.current.loadPolls({ queueIfBusy: true });
    });

    expect(fetchPolls).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveInitialRequest([]);
      await Promise.resolve();
    });
    await flushPromises();

    expect(fetchPolls).toHaveBeenCalledTimes(2);
    expect(result.current.polls).toEqual([expect.objectContaining({
      id: 18,
      title: 'Enquete criada durante a conexão',
    })]);
  });
  it('does not request the list while the home is inactive', async () => {
    renderHook(() => usePollList({ enabled: false }));
    await flushPromises();

    act(() => {
      jest.advanceTimersByTime(POLL_LIST_REFRESH_INTERVAL_MS);
    });

    expect(fetchPolls).not.toHaveBeenCalled();
  });
});