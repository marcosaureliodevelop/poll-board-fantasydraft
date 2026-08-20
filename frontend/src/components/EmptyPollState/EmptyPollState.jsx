import styles from './EmptyPollState.module.css';

export function EmptyPollState({ isLoading }) {
  return (
    <section className={styles.empty} aria-live="polite">
      <span className={styles.icon} aria-hidden="true">◌</span>
      <h2>{isLoading ? 'Carregando enquete…' : 'Sua enquete aparecerá aqui'}</h2>
      <p>
        {isLoading
          ? 'Só um instante enquanto buscamos os votos mais recentes.'
          : 'Crie uma enquete ao lado ou abra uma existente pelo código para acompanhar os votos ao vivo.'}
      </p>
    </section>
  );
}
