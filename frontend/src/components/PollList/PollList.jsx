import styles from './PollList.module.css';

function voteLabel(votesCount) {
  return `${votesCount} ${votesCount === 1 ? 'voto' : 'votos'}`;
}

function formatMinutes(milliseconds) {
  const minutes = Math.max(1, Math.ceil(milliseconds / 60_000));

  return `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`;
}

function deadlineLabel(poll, listSnapshotTime) {
  const closesAt = Date.parse(poll.closes_at);

  if (Number.isNaN(closesAt)) {
    return 'Prazo não informado';
  }

  const calculatedAt = listSnapshotTime ?? Date.now();
  const remaining = closesAt - calculatedAt;

  return remaining > 0
    ? `Termina em ${formatMinutes(remaining)}`
    : 'Prazo atingido';
}

function AutomaticRefreshStatus({ isLoading, hasPolls }) {
  return (
    <p className={styles.refreshTimer} aria-live="polite">
      {isLoading && hasPolls
        ? 'Atualizando votos…'
        : 'Votos das enquetes abertas são atualizados automaticamente a cada minuto.'}
    </p>
  );
}

export function PollList({
  polls,
  isLoading,
  onOpen,
  listSnapshotTime = null,
}) {
  const isInitialLoad = isLoading && polls.length === 0;

  return (
    <section className={styles.panel} aria-labelledby="poll-list-title">
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Mural</p>
          <h2 id="poll-list-title">Enquetes criadas</h2>
        </div>
        <div className={styles.headingActions}>
          <span className={styles.count}>{polls.length}</span>
          <AutomaticRefreshStatus isLoading={isLoading} hasPolls={polls.length > 0} />
        </div>
      </div>

      {isInitialLoad ? (
        <p className={styles.message}>Carregando enquetes…</p>
      ) : polls.length === 0 ? (
        <p className={styles.message}>Ainda não há enquetes. Crie a primeira abaixo.</p>
      ) : (
        <ul className={styles.list}>
          {polls.map((poll) => {
            const votes = voteLabel(Number(poll.votes_count ?? 0));

            return (
              <li key={poll.id}>
                <button className={styles.item} type="button" onClick={() => onOpen(poll.id)}>
                  <span className={poll.is_closed ? styles.closed : styles.open}>
                    {poll.is_closed ? 'ENCERRADA' : 'ABERTA'}
                  </span>
                  <strong>{poll.title}</strong>
                  <span className={styles.meta}>
                    <span>Código #{poll.id}</span>
                    {poll.is_closed ? (
                      <span className={styles.deadline}>{votes}</span>
                    ) : (
                      <>
                        <span>{votes}</span>
                        <span className={styles.deadline}>{deadlineLabel(poll, listSnapshotTime)}</span>
                      </>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
