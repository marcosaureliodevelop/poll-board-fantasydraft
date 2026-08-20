import { useEffect, useState } from 'react';
import styles from './PollLookup.module.css';

export function PollLookup({ activePollId, disabled, onOpen }) {
  const [pollId, setPollId] = useState(activePollId ? String(activePollId) : '');

  useEffect(() => {
    setPollId(activePollId ? String(activePollId) : '');
  }, [activePollId]);

  const handleSubmit = (event) => {
    event.preventDefault();
    onOpen(pollId);
  };

  return (
    <form className={styles.lookup} onSubmit={handleSubmit}>
      <label htmlFor="poll-id">Já recebeu um código?</label>
      <div className={styles.controls}>
        <input
          id="poll-id"
          inputMode="numeric"
          pattern="[0-9]*"
          value={pollId}
          onChange={(event) => setPollId(event.target.value)}
          placeholder="Código da enquete"
          disabled={disabled}
        />
        <button type="submit" disabled={disabled || !pollId.trim()}>Abrir</button>
      </div>
    </form>
  );
}
