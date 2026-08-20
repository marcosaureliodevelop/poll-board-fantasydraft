import styles from './ConnectionIndicator.module.css';

const labels = {
  idle: 'Sem enquete aberta',
  connecting: 'Conectando ao tempo real',
  connected: 'Atualizações em tempo real',
  reconnecting: 'Reconectando ao tempo real',
};

export function ConnectionIndicator({ state }) {
  const status = labels[state] ?? labels.idle;

  return (
    <span className={`${styles.indicator} ${styles[state] ?? ''}`} title={status}>
      <span className={styles.dot} aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
