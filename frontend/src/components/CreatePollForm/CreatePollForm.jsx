import { useState } from 'react';
import styles from './CreatePollForm.module.css';

const INITIAL_OPTIONS = ['', ''];
const MAX_OPTIONS = 10;
const DURATION_OPTIONS = [
  { value: '5', label: '5 minutos' },
  { value: '15', label: '15 minutos' },
  { value: '30', label: '30 minutos' },
  { value: '60', label: '1 hora' },
  { value: '180', label: '3 horas' },
  { value: '1440', label: '1 dia' },
];

function newOptionKey() {
  return `${Date.now()}-${Math.random()}`;
}

export function CreatePollForm({ isSubmitting, onCreate }) {
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [options, setOptions] = useState(() => INITIAL_OPTIONS.map((label) => ({ id: newOptionKey(), label })));
  const [formError, setFormError] = useState('');

  const updateOption = (id, label) => {
    setOptions((currentOptions) => currentOptions.map((option) => (
      option.id === id ? { ...option, label } : option
    )));
  };

  const addOption = () => {
    setOptions((currentOptions) => [...currentOptions, { id: newOptionKey(), label: '' }]);
  };

  const removeOption = (id) => {
    setOptions((currentOptions) => (
      currentOptions.length > 2 ? currentOptions.filter((option) => option.id !== id) : currentOptions
    ));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const normalizedTitle = title.trim();
    const normalizedOptions = options.map((option) => option.label.trim()).filter(Boolean);

    if (!normalizedTitle) {
      setFormError('Escreva a pergunta da enquete.');
      return;
    }

    if (normalizedOptions.length < 2) {
      setFormError('Inclua pelo menos duas opções.');
      return;
    }

    if (new Set(normalizedOptions.map((option) => option.toLocaleLowerCase())).size !== normalizedOptions.length) {
      setFormError('Use opções diferentes entre si.');
      return;
    }

    setFormError('');
    const poll = await onCreate({
      title: normalizedTitle,
      options: normalizedOptions,
      durationMinutes: Number(durationMinutes),
    });

    if (poll) {
      setTitle('');
      setDurationMinutes('60');
      setOptions(INITIAL_OPTIONS.map((label) => ({ id: newOptionKey(), label })));
    }
  };

  return (
    <section className={styles.panel} aria-labelledby="create-poll-title">
      <div className={styles.heading}>
        <p className={styles.eyebrow}>Nova conversa</p>
        <h1 id="create-poll-title">Crie uma enquete</h1>
        <p>Publique uma pergunta e compartilhe a opinião de todos em tempo real.</p>
      </div>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <label className={styles.field}>
          <span>Pergunta</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Ex.: Onde será o próximo encontro?"
            maxLength="150"
            disabled={isSubmitting}
          />
        </label>

        <label className={styles.field}>
          <span>Duração da enquete</span>
          <select
            value={durationMinutes}
            onChange={(event) => setDurationMinutes(event.target.value)}
            disabled={isSubmitting}
          >
            {DURATION_OPTIONS.map((duration) => (
              <option key={duration.value} value={duration.value}>{duration.label}</option>
            ))}
          </select>
        </label>

        <fieldset className={styles.options}>
          <legend>Opções</legend>
          {options.map((option, index) => (
            <div className={styles.optionField} key={option.id}>
              <label className={styles.srOnly} htmlFor={`poll-option-${option.id}`}>
                Opção {index + 1}
              </label>
              <input
                id={`poll-option-${option.id}`}
                value={option.label}
                onChange={(event) => updateOption(option.id, event.target.value)}
                placeholder={`Opção ${index + 1}`}
                maxLength="100"
                disabled={isSubmitting}
              />
              {options.length > 2 && (
                <button
                  className={styles.removeButton}
                  type="button"
                  onClick={() => removeOption(option.id)}
                  aria-label={`Remover opção ${index + 1}`}
                  disabled={isSubmitting}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          <button
            className={styles.addOption}
            type="button"
            onClick={addOption}
            disabled={isSubmitting || options.length >= MAX_OPTIONS}
          >
            + Adicionar opção
          </button>
        </fieldset>

        {formError && <p className={styles.formError} role="alert">{formError}</p>}

        <button className={styles.submitButton} type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Publicando…' : 'Publicar enquete'}
        </button>
      </form>
    </section>
  );
}
