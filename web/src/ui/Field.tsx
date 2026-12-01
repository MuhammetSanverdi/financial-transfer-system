import { useId, type ComponentProps, type ReactNode } from 'react';
import styles from './Field.module.css';

type Props = Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'className' | 'size'> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  hint?: string;
  // Shown inside the box after the value, e.g. a currency.
  suffix?: ReactNode;
  size?: 'md' | 'lg';
  // For repeated rows under one visible column header: the label stays for screen readers.
  hideLabel?: boolean;
};

export function Field({ label, value, onChange, error, hint, suffix, size = 'md', hideLabel = false, id: idProp, type = 'text', ...rest }: Props) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const errorId = `${id}-err`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : '', hint ? hintId : ''].filter(Boolean).join(' ') || undefined;

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={hideLabel ? styles.srOnly : styles.label}>
        {label}
      </label>
      <div className={`${styles.box} ${size === 'lg' ? styles.lg : ''}`} data-invalid={error ? true : undefined}>
        <input
          {...rest}
          id={id}
          type={type}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={styles.input}
          onChange={(e) => onChange(e.target.value)}
        />
        {suffix ? (
          <span className={styles.suffix} aria-hidden="true">
            {suffix}
          </span>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
