import type { ComponentProps } from 'react';
import { Spinner } from './Spinner';
import styles from './Button.module.css';

type Props = ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'md' | 'lg';
  // Disables the button and swaps the label for a spinner without changing its width.
  busy?: boolean;
};

export function Button({
  variant = 'secondary',
  size = 'md',
  busy = false,
  disabled,
  type = 'button',
  className,
  children,
  ...rest
}: Props) {
  const cls = [styles.button, styles[variant], size === 'lg' ? styles.lg : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <button {...rest} type={type} className={cls} disabled={disabled || busy} aria-busy={busy || undefined}>
      <span className={styles.label} data-hidden={busy || undefined}>
        {children}
      </span>
      {busy ? (
        <span className={styles.spin}>
          <Spinner size={16} decorative />
        </span>
      ) : null}
    </button>
  );
}
