import type { ReactNode } from 'react';
import { IconCheck, IconClock, IconClose } from './icons';
import styles from './ReceiptCard.module.css';

export type ReceiptRow = { label: string; value: ReactNode };

type Props = {
  outcome: 'succeeded' | 'failed' | 'pending';
  // Above the amount, e.g. the page's h1; left out where a dialog title already says it.
  heading?: ReactNode;
  // The big figure, a <Money>.
  amount: ReactNode;
  // "1 Aralık 2026 Salı · 18:53 TSİ"
  when?: string;
  rows: ReceiptRow[];
  // Turkish reason of a failure, e.g. "yetersiz bakiye".
  reason?: string;
  // Quiet lines under the rows.
  notes?: ReactNode;
  actions?: ReactNode;
  // Inside a dialog: no own frame, the dialog is the paper.
  flat?: boolean;
  className?: string;
};

const icons = { succeeded: <IconCheck size={26} />, failed: <IconClose size={26} />, pending: <IconClock size={26} /> };

/** A transaction as a receipt: outcome, amount and time, a perforation, then label / value rows. */
export function ReceiptCard({ outcome, heading, amount, when, rows, reason, notes, actions, flat = false, className }: Props) {
  return (
    <article className={[styles.receipt, flat ? styles.flat : '', className].filter(Boolean).join(' ')} data-outcome={outcome}>
      <div className={styles.top}>
        <span className={styles.status} aria-hidden="true">
          {icons[outcome]}
        </span>
        {heading}
        <div className={styles.amount}>{amount}</div>
        {when ? <p className={`${styles.when} num`}>{when}</p> : null}
      </div>
      <div className={styles.perf} aria-hidden="true" />
      <dl className={styles.rows}>
        {rows.map((r) => (
          <div key={r.label} className={styles.row}>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
      {reason ? (
        <p className={styles.reason}>
          <b>Neden:</b> {reason}.
        </p>
      ) : null}
      {notes ? <div className={styles.notes}>{notes}</div> : null}
      {actions ? <div className={`${styles.actions} no-print`}>{actions}</div> : null}
    </article>
  );
}
