import { useCallback, useEffect, useState } from 'react';
import { AppHeader } from './components/AppHeader/AppHeader';
import { CreatePollForm } from './components/CreatePollForm/CreatePollForm';
import { EmptyPollState } from './components/EmptyPollState/EmptyPollState';
import { FeedbackBanner } from './components/FeedbackBanner/FeedbackBanner';
import { PollCard } from './components/PollCard/PollCard';
import { PollLookup } from './components/PollLookup/PollLookup';
import { usePoll } from './hooks/usePoll';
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
    applyRealtimeUpdate,
  } = usePoll();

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
  const connectionState = usePollSocket(poll?.id, applyRealtimeUpdate, refreshPollAfterSocketOpen);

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

  return (
    <div className={styles.app}>
      <AppHeader connectionState={connectionState} />

      <main className={styles.main}>
        <section className={styles.intro} aria-labelledby="main-heading">
          <p className={styles.kicker}>Decisões que se movem juntas</p>
          <h1 id="main-heading">Vote. Acompanhe. Decida.</h1>
          <p>Um mural leve para perguntas rápidas — cada voto aparece imediatamente para quem estiver acompanhando.</p>
        </section>

        <div className={styles.workspace}>
          <aside className={styles.sidebar}>
            <CreatePollForm isSubmitting={isCreating} onCreate={handleCreate} />
            <PollLookup activePollId={poll?.id ?? activePollId} disabled={isLoading} onOpen={openPoll} />
          </aside>

          <section className={styles.viewer} aria-label="Enquete selecionada">
            <FeedbackBanner message={error} onDismiss={clearError} />
            {poll ? (
              <PollCard poll={poll} isVoting={isVoting} onVote={vote} />
            ) : (
              <EmptyPollState isLoading={isLoading} />
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
