import type { ComponentProps } from 'react';
import { Link, type LinkProps } from 'react-router';
import { Spinner } from './Spinner';
import styles from './Button.module.css';

type Props = ComponentProps<'button'> & {
  // danger: takes something away; positive: restores it.
  variant?: 'primary' | 'secondary' | 'danger' | 'positive';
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
    <button {...rest} type={type} className={cls} disabled={disabled || busy} aria-busy={busy || undefined} data-variant={variant}>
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

type LinkButtonProps = LinkProps & { variant?: 'primary' | 'secondary'; size?: 'md' | 'lg' };

/** Navigation that looks like a button, e.g. the page's primary "Para gönder". */
export function ButtonLink({ variant = 'secondary', size = 'md', className, children, ...rest }: LinkButtonProps) {
  const cls = [styles.button, styles.link, styles[variant], size === 'lg' ? styles.lg : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <Link {...rest} className={cls}>
      <span className={styles.label}>{children}</span>
    </Link>
  );
}
