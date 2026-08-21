import styles from './PollOption.module.css';

export function PollOption({ option, percentage, isVoting, isClosed, onVote }) {
  return (
    <li className={styles.item}>
      <button className={styles.option} type="button" onClick={() => onVote(option.id)} disabled={isVoting || isClosed}>
        <span className={styles.fill} style={{ width: `${percentage}%` }} aria-hidden="true" />
        <span className={styles.content}>
          <span className={styles.label}>{option.label}</span>
          <span className={styles.result}>
            <strong>{percentage}%</strong>
            <small>{option.votes_count} {option.votes_count === 1 ? 'voto' : 'votos'}</small>
          </span>
        </span>
      </button>
    </li>
  );
}
