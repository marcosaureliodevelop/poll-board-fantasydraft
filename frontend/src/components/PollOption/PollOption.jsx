import styles from './PollOption.module.css';

export function PollOption({
  option,
  percentage,
  isVoting,
  isClosed,
  isWinner = false,
  hasVoted,
  isSelectedByVoter,
  onVote,
}) {
  const isDisabled = isVoting || isClosed || hasVoted;
  const ariaLabel = [
    option.label,
    isSelectedByVoter ? 'voto registrado' : hasVoted ? 'você já votou nesta enquete' : null,
    isWinner ? 'opção vencedora' : null,
  ].filter(Boolean).join(' — ');
  const optionClassName = [
    styles.option,
    isSelectedByVoter ? styles.selected : '',
    isWinner ? styles.winner : '',
  ].filter(Boolean).join(' ');

  return (
    <li className={styles.item}>
      <button
        className={optionClassName}
        type="button"
        onClick={() => onVote(option.id)}
        disabled={isDisabled}
        aria-label={ariaLabel}
      >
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