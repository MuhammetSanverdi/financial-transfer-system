import type { ReactNode } from 'react';
import type { ApiError } from '../../api/errors';
import type { Currency } from '../../lib/labels';
import { Dialog } from '../../ui/Dialog';
import { Money } from '../../ui/Money';
import { dialogErrorKind, dialogErrorMessage } from './transferErrors';
import type { MoneyIntentState } from './useMoneyIntent';
import styles from './Transfer.module.css';

export type SummaryRow = { label: string; value: ReactNode };

type Props = {
  title: string;
  amount: number;
  currency: Currency;
  rows: SummaryRow[];
  state: MoneyIntentState;
  error: ApiError | null;
  onConfirm: () => void;
  onRetry: () => void;
  onCancel: () => void;
};

/** Money confirmation (spec §7): big amount, summary rows, "Vazgeç" focused; a lost response is retried here. */
export function ConfirmTransferDialog({ title, amount, currency, rows, state, error, onConfirm, onRetry, onCancel }: Props) {
  const errorKind = state === 'error' && error ? dialogErrorKind(error) : null;
  const open = state === 'confirming' || state === 'sending' || errorKind !== null;
  const confirmLabel = errorKind === 'retry' ? 'Tekrar dene' : errorKind === 'conflict' ? 'Yeniden gönder' : 'Onayla ve gönder';

  return (
    <Dialog
      open={open}
      role="alertdialog"
      initialFocus="cancel"
      title={title}
      description="Bilgileri kontrol edin. Onayladıktan sonra işlem geri alınamaz."
      confirmLabel={confirmLabel}
      busy={state === 'sending'}
      onConfirm={errorKind ? onRetry : onConfirm}
      onClose={onCancel}
    >
      <div className={styles.bigAmount}>
        <div className={styles.k}>Tutar</div>
        <Money amount={amount} currency={currency} inline className={styles.bigFigure} />
      </div>
      <dl className={styles.summary}>
        {rows.map((r) => (
          <div key={r.label} className={styles.kv}>
            <dt className={styles.k}>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
      {errorKind && error ? (
        <p role="alert" className={styles.dialogError}>
          {dialogErrorMessage(error)}
        </p>
      ) : (
        <p className={styles.note}>Bağlantı koparsa tekrar denemeniz güvenlidir; aynı transfer ikinci kez yapılmaz.</p>
      )}
    </Dialog>
  );
}
