import { useCallback, useRef, useState } from 'react';
import { createPoll, fetchPoll, voteOnPoll } from '../api/polls';

function normalizePollId(value) {
  const pollId = Number(value);

  return Number.isInteger(pollId) && pollId > 0 ? pollId : null;
}

function resultsVersion(poll) {
  const version = Number(poll?.results_version);

  return Number.isSafeInteger(version) && version >= 0 ? version : null;
}

function isOlderSnapshot(currentPoll, nextPoll) {
  const currentVersion = resultsVersion(currentPoll);
  const nextVersion = resultsVersion(nextPoll);

  // Snapshots without a version remain supported while an older backend is in use.
  // Once both sides provide it, the monotonic version prevents out-of-order events
  // or REST responses from moving the visible result backwards.
  return currentVersion !== null && nextVersion !== null && nextVersion < currentVersion;
}

function isSameVersion(currentPoll, nextPoll) {
  const currentVersion = resultsVersion(currentPoll);
  const nextVersion = resultsVersion(nextPoll);

  return currentVersion !== null && nextVersion !== null && nextVersion === currentVersion;
}

function hasComparableVersion(currentPoll, nextPoll) {
  return resultsVersion(currentPoll) !== null && resultsVersion(nextPoll) !== null;
}

export function usePoll() {
  const [poll, setPoll] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isVoting, setIsVoting] = useState(false);
  const [error, setError] = useState(null);
  const pollRef = useRef(null);
  const selectedPollIdRef = useRef(null);
  const latestSnapshotRequest = useRef(0);
  const latestManualLoad = useRef(0);
  const dataRevision = useRef(0);
  const isVotingRef = useRef(false);

  const clearError = useCallback(() => setError(null), []);

  const commitPoll = useCallback((nextPoll, { allowDifferentPoll = false } = {}) => {
    const nextPollId = normalizePollId(nextPoll?.id);
    const currentPoll = pollRef.current;
    const isSamePoll = currentPoll && Number(currentPoll.id) === nextPollId;

    if (!nextPollId || (currentPoll && !isSamePoll && !allowDifferentPoll)) {
      return false;
    }

    if (isSamePoll && isOlderSnapshot(currentPoll, nextPoll)) {
      return false;
    }

    // Delivery is at-least-once, so a duplicate WS payload must not make an
    // in-flight vote response look stale. Payloads without a version retain the
    // previous replacement behavior for backwards compatibility.
    if (isSamePoll && isSameVersion(currentPoll, nextPoll)) {
      return false;
    }

    dataRevision.current += 1;
    pollRef.current = nextPoll;
    setPoll(nextPoll);
    return true;
  }, []);

  const requestSnapshot = useCallback(async (pollId, { reportError = false, manualLoadId = null } = {}) => {
    const requestId = ++latestSnapshotRequest.current;
    const revisionAtStart = dataRevision.current;

    try {
      const nextPoll = await fetchPoll(pollId);
      const currentPoll = pollRef.current;
      const canOrderByVersion = hasComparableVersion(currentPoll, nextPoll);
      const canApply = (
        requestId === latestSnapshotRequest.current
        && selectedPollIdRef.current === pollId
        && normalizePollId(nextPoll?.id) === pollId
        && (canOrderByVersion || dataRevision.current === revisionAtStart)
        && (!currentPoll || Number(currentPoll.id) === pollId)
        && !isOlderSnapshot(currentPoll, nextPoll)
      );

      if (!canApply) {
        return null;
      }

      return commitPoll(nextPoll)
        ? nextPoll
        : null;
    } catch (requestError) {
      const isLatestManualRequest = manualLoadId !== null && manualLoadId === latestManualLoad.current;

      if (
        reportError
        && isLatestManualRequest
        && requestId === latestSnapshotRequest.current
        && selectedPollIdRef.current === pollId
      ) {
        setError(requestError.message);
      }

      return null;
    }
  }, [commitPoll]);

  const loadPoll = useCallback(async (rawPollId) => {
    const pollId = normalizePollId(rawPollId);

    if (!pollId) {
      setError('Informe um código de enquete válido.');
      return null;
    }

    const manualLoadId = ++latestManualLoad.current;
    selectedPollIdRef.current = pollId;
    setIsLoading(true);
    setError(null);

    if (Number(pollRef.current?.id) !== pollId) {
      // Invalidate every snapshot of the previously selected poll before the new
      // request begins. The ref is updated synchronously to reject late WS events.
      dataRevision.current += 1;
      pollRef.current = null;
      setPoll(null);
    }

    try {
      return await requestSnapshot(pollId, { reportError: true, manualLoadId });
    } finally {
      if (manualLoadId === latestManualLoad.current) {
        setIsLoading(false);
      }
    }
  }, [requestSnapshot]);

  const refreshPoll = useCallback(async (rawPollId) => {
    const pollId = normalizePollId(rawPollId);

    // A reconnect for an already-abandoned poll must not repopulate the screen.
    if (!pollId || selectedPollIdRef.current !== pollId) {
      return null;
    }

    return requestSnapshot(pollId);
  }, [requestSnapshot]);

  const submitNewPoll = useCallback(async ({ title, options, durationMinutes }) => {
    setIsCreating(true);
    setError(null);

    // A pending REST snapshot for the previous poll cannot overwrite a newly
    // created poll when its response eventually arrives.
    latestSnapshotRequest.current += 1;
    dataRevision.current += 1;

    try {
      const nextPoll = await createPoll({
        title,
        options: options.map((label) => ({ label })),
        durationMinutes,
      });

      selectedPollIdRef.current = normalizePollId(nextPoll.id);
      commitPoll(nextPoll, { allowDifferentPoll: true });
      return nextPoll;
    } catch (requestError) {
      setError(requestError.message);
      return null;
    } finally {
      setIsCreating(false);
    }
  }, [commitPoll]);

  const vote = useCallback(async (optionId) => {
    const currentPoll = pollRef.current;
    const pollId = normalizePollId(currentPoll?.id);

    if (!pollId || isVotingRef.current) {
      return null;
    }

    isVotingRef.current = true;
    setIsVoting(true);
    setError(null);

    // Legacy snapshots have no monotonic order, so invalidate them immediately.
    // Versioned snapshots stay eligible: commitPoll can safely keep the newer one.
    if (resultsVersion(currentPoll) === null) {
      latestSnapshotRequest.current += 1;
    }
    const revisionAtVoteStart = ++dataRevision.current;

    try {
      const nextPoll = await voteOnPoll(pollId, optionId);

      const currentPollAtResponse = pollRef.current;
      const canOrderByVersion = hasComparableVersion(currentPollAtResponse, nextPoll);

      if (
        selectedPollIdRef.current === pollId
        && Number(currentPollAtResponse?.id) === pollId
        && (canOrderByVersion || dataRevision.current === revisionAtVoteStart)
      ) {
        commitPoll(nextPoll);
      }

      return nextPoll;
    } catch (requestError) {
      if (selectedPollIdRef.current === pollId && dataRevision.current === revisionAtVoteStart) {
        setError(requestError.message);
      }

      return null;
    } finally {
      isVotingRef.current = false;
      setIsVoting(false);
    }
  }, [commitPoll]);

  const applyRealtimeUpdate = useCallback((nextPoll) => {
    const pollId = normalizePollId(nextPoll?.id);

    if (
      !pollId
      || selectedPollIdRef.current !== pollId
      || Number(pollRef.current?.id) !== pollId
    ) {
      return;
    }

    // Only an accepted update invalidates an in-flight REST snapshot. A delayed
    // duplicate or older WS event must not prevent that snapshot from recovering
    // a newer server version after a reconnect.
    const canOrderByVersion = hasComparableVersion(pollRef.current, nextPoll);

    if (commitPoll(nextPoll) && !canOrderByVersion) {
      // This also protects older servers that do not yet send results_version:
      // a REST response started before an accepted event cannot overwrite it.
      latestSnapshotRequest.current += 1;
    }
  }, [commitPoll]);

  return {
    poll,
    isLoading,
    isCreating,
    isVoting,
    error,
    clearError,
    loadPoll,
    refreshPoll,
    submitNewPoll,
    vote,
    applyRealtimeUpdate,
  };
}
