import styles from './FeedbackBanner.module.css';

export function FeedbackBanner({ message, onDismiss }) {
  if (!message) {
    return null;
  }

  return (
    <div className={styles.banner} role="alert">
      <span>{message}</span>
      <button type="button" onClick={onDismiss} aria-label="Fechar aviso">×</button>
    </div>
  );
}
