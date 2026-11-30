import { formatMoney, formatSigned } from '../lib/money';
import { currencyLabels, type Currency, type EntryDirection } from '../lib/labels';
import styles from './Money.module.css';

type Props = {
  amount: number;
  currency: Currency;
  direction?: EntryDirection;
  muted?: boolean;
  // Keeps the sign but stays ink: big summary figures are never coloured.
  ink?: boolean;
  // Flows inside a sentence instead of filling the line right-aligned.
  inline?: boolean;
  className?: string;
};

/** Amount with tabular digits and the currency as a small muted suffix; green only for incoming money. */
export function Money({ amount, currency, direction, muted = false, ink = false, inline = false, className }: Props) {
  const text = direction ? formatSigned(amount, currency, direction) : formatMoney(amount, currency);
  const suffix = currencyLabels[currency];
  // Intl gives an ASCII hyphen for negatives; use a real minus like formatSigned.
  const figure = text.slice(0, text.length - suffix.length).trimEnd().replace(/^-/, '−');
  const tone = direction === 'Credit' && !ink ? 'pos' : muted ? 'muted' : 'ink';
  const cls = [styles.money, inline ? styles.inline : '', className].filter(Boolean).join(' ');
  return (
    <span className={cls} data-tone={tone}>
      {figure} <span className={styles.currency}>{suffix}</span>
    </span>
  );
}
