import { ConnectionIndicator } from '../ConnectionIndicator/ConnectionIndicator';
import styles from './AppHeader.module.css';

export function AppHeader({ connectionState }) {
  return (
    <header className={styles.header}>
      <a className={styles.brand} href="/" aria-label="Mural de Enquetes — início">
        <span className={styles.mark} aria-hidden="true">◒</span>
        <span>Mural de Enquetes</span>
      </a>
      <ConnectionIndicator state={connectionState} />
    </header>
  );
}
