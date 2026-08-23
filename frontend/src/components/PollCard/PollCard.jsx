import { useEffect, useState } from 'react';
import { PollOption } from '../PollOption/PollOption';
import styles from './PollCard.module.css';

function formatDate(value) {
  if (!value) return null;

  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatTimeRemaining(closesAt, now) {
  const remainingSeconds = Math.max(0, Math.ceil((new Date(closesAt).getTime() - now) / 1000));

  if (remainingSeconds === 0) return 'agora';
  if (remainingSeconds >= 3600) return `${Math.ceil(remainingSeconds / 3600)} h`;
  if (remainingSeconds >= 60) return `${Math.ceil(remainingSeconds / 60)} min`;
  return `${remainingSeconds} s`;
}

export function PollCard({ poll, isVoting, onVote }) {
  const [now, setNow] = useState(() => Date.now());
  const totalVotes = poll.options.reduce((total, option) => total + Number(option.votes_count ?? 0), 0);
  const votedOptionIds = new Set((poll.voted_option_ids ?? []).map(Number));
  const hasVoted = votedOptionIds.size > 0;
  const hasDeadline = Boolean(poll.closes_at);
  const isClosed = Boolean(poll.is_closed) || (hasDeadline && new Date(poll.closes_at).getTime() <= now);
  const highestVoteCount = isClosed && totalVotes > 0
    ? Math.max(...poll.options.map((option) => Number(option.votes_count ?? 0)))
    : null;
  const leadingOptionIds = highestVoteCount === null
    ? []
    : poll.options
      .filter((option) => Number(option.votes_count ?? 0) === highestVoteCount)
      .map((option) => Number(option.id));
  const winningOptionId = leadingOptionIds.length === 1 ? leadingOptionIds[0] : null;

  useEffect(() => {
    if (!hasDeadline || isClosed) return undefined;

    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [hasDeadline, isClosed]);

  return (
    <article className={styles.card} aria-labelledby={`poll-title-${poll.id}`}>
      <div className={styles.topline}>
        <span className={isClosed ? styles.closed : styles.live}><span aria-hidden="true" /> {isClosed ? 'ENCERRADA' : 'AO VIVO'}</span>
        <span className={styles.code}>Código #{poll.id}</span>
      </div>
      <h2 id={`poll-title-${poll.id}`}>{poll.title}</h2>
      <p className={styles.instruction}>
        {isClosed
          ? 'Esta enquete foi encerrada. Os resultados abaixo são finais.'
          : hasVoted
            ? 'Seu voto foi registrado. Você pode acompanhar os resultados em tempo real.'
            : 'Escolha uma opção para votar. Cada navegador pode votar uma única vez nesta enquete.'}
      </p>

      <ul className={styles.options} aria-label="Opções da enquete">
        {poll.options.map((option) => {
          const votes = Number(option.votes_count ?? 0);
          const percentage = totalVotes === 0 ? 0 : Math.round((votes / totalVotes) * 100);
          const isWinner = winningOptionId === Number(option.id);

          return (
            <PollOption
              key={option.id}
              option={{ ...option, votes_count: votes }}
              percentage={percentage}
              isVoting={isVoting}
              isClosed={isClosed}
              isWinner={isWinner}
              hasVoted={hasVoted}
              isSelectedByVoter={votedOptionIds.has(Number(option.id))}
              onVote={onVote}
            />
          );
        })}
      </ul>

      <footer className={styles.footer}>
        <strong>{totalVotes} {totalVotes === 1 ? 'voto' : 'votos'}</strong>
        {isClosed && formatDate(poll.closed_at ?? poll.closes_at) && <span>Encerrada em {formatDate(poll.closed_at ?? poll.closes_at)}</span>}
        {!isClosed && hasDeadline && <span>Encerra em {formatTimeRemaining(poll.closes_at, now)}</span>}
        {!hasDeadline && formatDate(poll.created_at) && <span>Criada em {formatDate(poll.created_at)}</span>}
      </footer>
    </article>
  );
}