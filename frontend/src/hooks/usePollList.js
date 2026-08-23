import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPolls } from '../api/polls';

export const POLL_LIST_REFRESH_INTERVAL_MS = 60 * 1000;

function normalizePollId(value) {
  const pollId = Number(value);

  return Number.isInteger(pollId) && pollId > 0 ? pollId : null;
}

function normalizeVoteCount(value) {
  const votesCount = Number(value);

  return Number.isSafeInteger(votesCount) && votesCount >= 0 ? votesCount : null;
}

function votesFromOptions(options) {
  if (!Array.isArray(options)) {
    return 0;
  }

  return options.reduce((total, option) => total + (normalizeVoteCount(option?.votes_count) ?? 0), 0);
}

function toPollSummary(poll) {
  const id = normalizePollId(poll?.id);

  if (!id) {
    return null;
  }

  return {
    id,
    title: typeof poll.title === 'string' ? poll.title : '',
    votes_count: normalizeVoteCount(poll.votes_count) ?? votesFromOptions(poll.options),
    closes_at: typeof poll.closes_at === 'string' ? poll.closes_at : null,
    closed_at: typeof poll.closed_at === 'string' ? poll.closed_at : null,
    is_closed: Boolean(poll.is_closed),
  };
}

function sortNewestFirst(polls) {
  return [...polls].sort((left, right) => Number(right.id) - Number(left.id));
}

function mergeRestPolls(fetchedPolls, currentPolls) {
  const currentById = new Map(currentPolls.map((poll) => [Number(poll.id), poll]));
  const fetchedIds = new Set();
  const mergedPolls = [];

  for (const fetchedPoll of fetchedPolls) {
    const currentPoll = currentById.get(Number(fetchedPoll.id));
    fetchedIds.add(Number(fetchedPoll.id));

    if (!currentPoll) {
      mergedPolls.push(fetchedPoll);
      continue;
    }

    // A poll cannot reopen. Keep a close event that reached this browser while
    // a previous REST request was still in flight.
    const isClosed = Boolean(currentPoll.is_closed) || Boolean(fetchedPoll.is_closed);
    mergedPolls.push({
      ...fetchedPoll,
      is_closed: isClosed,
      closed_at: isClosed ? currentPoll.closed_at ?? fetchedPoll.closed_at : fetchedPoll.closed_at,
    });
  }

  // A creation event may arrive after the REST query has started. There is no
  // deletion flow, so retaining that local item avoids losing it to a stale reply.
  for (const currentPoll of currentPolls) {
    if (!fetchedIds.has(Number(currentPoll.id))) {
      mergedPolls.push(currentPoll);
    }
  }

  return sortNewestFirst(mergedPolls);
}

function mergeRealtimeLifecyclePoll(currentPolls, nextPoll) {
  const currentIndex = currentPolls.findIndex((poll) => Number(poll.id) === Number(nextPoll.id));

  if (currentIndex === -1) {
    return sortNewestFirst([nextPoll, ...currentPolls]);
  }

  const currentPoll = currentPolls[currentIndex];
  const isClosed = Boolean(currentPoll.is_closed) || Boolean(nextPoll.is_closed);
  const mergedPoll = {
    ...currentPoll,
    title: nextPoll.title || currentPoll.title,
    closes_at: nextPoll.closes_at ?? currentPoll.closes_at,
    closed_at: isClosed ? nextPoll.closed_at ?? currentPoll.closed_at : currentPoll.closed_at,
    is_closed: isClosed,
  };

  return currentPolls.map((poll, index) => (index === currentIndex ? mergedPoll : poll));
}

export function usePollList({ enabled = true } = {}) {
  const [polls, setPollsState] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [listSnapshotTime, setListSnapshotTime] = useState(null);
  const enabledRef = useRef(enabled);
  const latestRequestRef = useRef(0);
  const isLoadingRef = useRef(false);
  const queuedRefreshRef = useRef(false);

  const setPolls = useCallback((updater) => {
    setPollsState((currentPolls) => {
      const nextPolls = typeof updater === 'function' ? updater(currentPolls) : updater;
      return nextPolls;
    });
  }, []);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const clearError = useCallback(() => setError(null), []);

  const loadPolls = useCallback(async ({ queueIfBusy = false } = {}) => {
    if (isLoadingRef.current) {
      if (queueIfBusy) {
        queuedRefreshRef.current = true;
      }

      return null;
    }

    isLoadingRef.current = true;
    const requestId = ++latestRequestRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const responsePolls = await fetchPolls();
      const nextPolls = Array.isArray(responsePolls)
        ? responsePolls.map(toPollSummary).filter(Boolean)
        : [];

      if (requestId === latestRequestRef.current && enabledRef.current) {
        const refreshedAt = Date.now();
        setPolls((currentPolls) => mergeRestPolls(nextPolls, currentPolls));
        setListSnapshotTime(refreshedAt);
      }

      return nextPolls;
    } catch (requestError) {
      if (requestId === latestRequestRef.current && enabledRef.current) {
        setError(requestError.message);
      }

      return null;
    } finally {
      isLoadingRef.current = false;

      if (requestId === latestRequestRef.current) {
        setHasLoaded(true);
        setIsLoading(false);
      }

      const shouldRefreshAfterCurrentRequest = queuedRefreshRef.current && enabledRef.current;
      queuedRefreshRef.current = false;

      if (shouldRefreshAfterCurrentRequest) {
        void loadPolls();
      }
    }
  }, [setPolls]);

  useEffect(() => {
    if (!enabled) {
      queuedRefreshRef.current = false;
      setIsLoading(false);
      return undefined;
    }

    void loadPolls();
    const timer = window.setInterval(() => {
      void loadPolls();
    }, POLL_LIST_REFRESH_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [enabled, loadPolls]);

  const applyRealtimeUpdate = useCallback((rawPoll) => {
    if (!enabledRef.current) {
      return;
    }

    const nextPoll = toPollSummary(rawPoll);

    if (!nextPoll) {
      return;
    }

    setPolls((currentPolls) => mergeRealtimeLifecyclePoll(currentPolls, nextPoll));
    setListSnapshotTime(Date.now());
  }, [setPolls]);

  return {
    polls,
    isLoading,
    error,
    hasLoaded,
    listSnapshotTime,
    clearError,
    loadPolls,
    applyRealtimeUpdate,
  };
}
