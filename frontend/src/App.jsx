import { useCallback, useEffect, useState } from 'react';
import { AppHeader } from './components/AppHeader/AppHeader';
import { CreatePollForm } from './components/CreatePollForm/CreatePollForm';
import { EmptyPollState } from './components/EmptyPollState/EmptyPollState';
import { FeedbackBanner } from './components/FeedbackBanner/FeedbackBanner';
import { PollCard } from './components/PollCard/PollCard';
import { PollList } from './components/PollList/PollList';
import { PollLookup } from './components/PollLookup/PollLookup';
import { usePoll } from './hooks/usePoll';
import { usePollList } from './hooks/usePollList';
import { usePollListSocket } from './hooks/usePollListSocket';
import { usePollSocket } from './hooks/usePollSocket';
import styles from './App.module.css';

function getPollIdFromLocation() {
  return new URLSearchParams(window.location.search).get('poll');
}

function writePollToLocation(pollId) {
  const url = new URL(window.location.href);

  if (pollId) {
    url.searchParams.set('poll', pollId);
  } else {
    url.searchParams.delete('poll');
  }

  window.history.pushState({}, '', url);
}

export default function App() {
  const [activePollId, setActivePollId] = useState(() => getPollIdFromLocation());
  const isListing = !activePollId;
  const {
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
    applyRealtimeUpdate: applyPollRealtimeUpdate,
  } = usePoll();
  const {
    polls,
    isLoading: isListLoading,
    error: listError,
    listSnapshotTime,
    clearError: clearListError,
    loadPolls,
    applyRealtimeUpdate: applyListRealtimeUpdate,
  } = usePollList({ enabled: isListing });

  useEffect(() => {
    if (activePollId) {
      loadPoll(activePollId);
    }
  }, [activePollId, loadPoll]);

  useEffect(() => {
    const onPopState = () => setActivePollId(getPollIdFromLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshPollAfterSocketOpen = useCallback((pollId) => refreshPoll(pollId), [refreshPoll]);
  const pollConnectionState = usePollSocket(
    activePollId ? poll?.id : null,
    applyPollRealtimeUpdate,
    refreshPollAfterSocketOpen,
  );
  const reconcilePollListAfterSocketOpen = useCallback(
    () => loadPolls({ queueIfBusy: true }),
    [loadPolls],
  );
  const listConnectionState = usePollListSocket(
    isListing,
    applyListRealtimeUpdate,
    reconcilePollListAfterSocketOpen,
  );
  const connectionState = isListing ? listConnectionState : pollConnectionState;

  const openPoll = useCallback((rawPollId) => {
    const pollId = Number(rawPollId);

    if (!Number.isInteger(pollId) || pollId < 1) {
      loadPoll(rawPollId);
      return;
    }

    writePollToLocation(pollId);
    setActivePollId(String(pollId));
  }, [loadPoll]);

  const handleCreate = useCallback(async (draft) => {
    const newPoll = await submitNewPoll(draft);

    if (newPoll) {
      writePollToLocation(newPoll.id);
      setActivePollId(String(newPoll.id));
    }

    return newPoll;
  }, [submitNewPoll]);

  const visibleError = isListing ? listError : error;
  const dismissError = isListing ? clearListError : clearError;

  return (
    <div className={styles.app}>
      <AppHeader connectionState={connectionState} />

      <main className={styles.main}>
        {isListing ? (
          <>
            <section className={styles.intro} aria-labelledby="main-heading">
              <p className={styles.kicker}>Decisões que se movem juntas</p>
              <h1 id="main-heading">Vote. Acompanhe. Decida.</h1>
              <p>No Mural, novas enquetes e encerramentos aparecem na hora; os votos são sincronizados a cada minuto.</p>
            </section>

            <div className={styles.workspace}>
              <section className={styles.viewer} aria-label="Lista de enquetes">
                <FeedbackBanner message={visibleError} onDismiss={dismissError} />
                <PollList
                  listSnapshotTime={listSnapshotTime}
                  isLoading={isListLoading}
                  onOpen={openPoll}
                  polls={polls}
                />
              </section>

              <aside className={styles.sidebar}>
                <CreatePollForm isSubmitting={isCreating} onCreate={handleCreate} />
                {polls.length > 0 && (
                  <PollLookup activePollId={activePollId} disabled={isLoading} onOpen={openPoll} />
                )}
              </aside>
            </div>
          </>
        ) : (
          <section className={`${styles.viewer} ${styles.detailViewer}`} aria-label="Enquete selecionada">
            <FeedbackBanner message={visibleError} onDismiss={dismissError} />
            {poll ? (
              <PollCard poll={poll} isVoting={isVoting} onVote={vote} />
            ) : (
              <EmptyPollState isLoading={isLoading} />
            )}
          </section>
        )}
      </main>
    </div>
  );
}
