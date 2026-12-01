import type { ReactNode } from 'react';
import type { ApiError } from '../../api/errors';
import type { Currency } from '../../lib/labels';
import { Dialog } from '../../ui/Dialog';
import { Money } from '../../ui/Money';
import { dialogErrorKind, dialogErrorMessage, type DialogErrorKind } from './transferErrors';
import type { MoneyIntentState } from './useMoneyIntent';
import styles from './Transfer.module.css';

export type SummaryRow = { label: string; value: ReactNode };

export const CONFIRM_DESCRIPTION = 'Bilgileri kontrol edin. Onayladıktan sonra işlem geri alınamaz.';

// What the confirm step shows and does for the intent's state; null when it is closed.
export function confirmStep(state: MoneyIntentState, error: ApiError | null) {
  const errorKind: DialogErrorKind | null = state === 'error' && error ? dialogErrorKind(error) : null;
  if (state !== 'confirming' && state !== 'sending' && errorKind === null) return null;
  const confirmLabel = errorKind === 'retry' ? 'Tekrar dene' : errorKind === 'conflict' ? 'Yeniden gönder' : 'Onayla ve gönder';
  return { errorKind, confirmLabel, busy: state === 'sending' };
}

type SummaryProps = {
  amount: number;
  currency: Currency;
  rows: SummaryRow[];
  // Shown under the rows, e.g. that the amount exceeds the balance; never blocks.
  warning?: string;
  error: ApiError | null;
  showError: boolean;
};

/** Label / value rows of a confirmation or a receipt. */
export function SummaryList({ rows }: { rows: SummaryRow[] }) {
  return (
    <dl className={styles.summary}>
      {rows.map((r) => (
        <div key={r.label} className={styles.kv}>
          <dt className={styles.k}>{r.label}</dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Big amount, summary rows and either the error or the safe-retry note. */
export function ConfirmSummary({ amount, currency, rows, warning, error, showError }: SummaryProps) {
  return (
    <>
      <div className={styles.bigAmount}>
        <div className={styles.k}>Tutar</div>
        <Money amount={amount} currency={currency} inline className={styles.bigFigure} />
      </div>
      <SummaryList rows={rows} />
      {warning ? <p className={styles.confirmWarn}>{warning}</p> : null}
      {showError && error ? (
        <p role="alert" className={styles.dialogError}>
          {dialogErrorMessage(error)}
        </p>
      ) : (
        <p className={styles.note}>Bağlantı koparsa tekrar denemeniz güvenlidir; aynı işlem ikinci kez yapılmaz.</p>
      )}
    </>
  );
}

type Props = {
  title: string;
  amount: number;
  currency: Currency;
  rows: SummaryRow[];
  warning?: string;
  state: MoneyIntentState;
  error: ApiError | null;
  onConfirm: () => void;
  onRetry: () => void;
  onCancel: () => void;
};

/** Money confirmation (spec §7): big amount, summary rows, "Vazgeç" focused; a lost response is retried here. */
export function ConfirmTransferDialog({ title, amount, currency, rows, warning, state, error, onConfirm, onRetry, onCancel }: Props) {
  const step = confirmStep(state, error);

  return (
    <Dialog
      open={step !== null}
      role="alertdialog"
      initialFocus="cancel"
      title={title}
      description={CONFIRM_DESCRIPTION}
      confirmLabel={step?.confirmLabel ?? ''}
      busy={step?.busy}
      onConfirm={step?.errorKind ? onRetry : onConfirm}
      onClose={onCancel}
    >
      <ConfirmSummary amount={amount} currency={currency} rows={rows} warning={warning} error={error} showError={step?.errorKind != null} />
    </Dialog>
  );
}
