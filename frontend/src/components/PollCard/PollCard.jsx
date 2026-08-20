import { PollOption } from '../PollOption/PollOption';
import styles from './PollCard.module.css';

function formatDate(value) {
  if (!value) {
    return null;
  }

  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function PollCard({ poll, isVoting, onVote }) {
  const totalVotes = poll.options.reduce((total, option) => total + Number(option.votes_count ?? 0), 0);

  return (
    <article className={styles.card} aria-labelledby={`poll-title-${poll.id}`}>
      <div className={styles.topline}>
        <span className={styles.live}><span aria-hidden="true" /> AO VIVO</span>
        <span className={styles.code}>Código #{poll.id}</span>
      </div>
      <h2 id={`poll-title-${poll.id}`}>{poll.title}</h2>
      <p className={styles.instruction}>Escolha uma opção para votar. Os resultados mudam para todos na hora.</p>

      <ul className={styles.options} aria-label="Opções da enquete">
        {poll.options.map((option) => {
          const votes = Number(option.votes_count ?? 0);
          const percentage = totalVotes === 0 ? 0 : Math.round((votes / totalVotes) * 100);

          return (
            <PollOption
              key={option.id}
              option={{ ...option, votes_count: votes }}
              percentage={percentage}
              isVoting={isVoting}
              onVote={onVote}
            />
          );
        })}
      </ul>

      <footer className={styles.footer}>
        <strong>{totalVotes} {totalVotes === 1 ? 'voto' : 'votos'}</strong>
        {formatDate(poll.created_at) && <span>Criada em {formatDate(poll.created_at)}</span>}
      </footer>
    </article>
  );
}
