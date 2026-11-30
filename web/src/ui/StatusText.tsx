import {
  failureReasonLabels,
  transactionStatusLabels,
  type TransactionFailureReason,
  type TransactionStatus,
} from '../lib/labels';
import styles from './StatusText.module.css';

type Props = {
  status: TransactionStatus;
  failureReason?: TransactionFailureReason | null;
};

/** Normal states stay quiet; only a failure is coloured, and it always says why in words. */
export function StatusText({ status, failureReason }: Props) {
  const label = transactionStatusLabels[status];
  if (status === 'Failed') {
    const reason = failureReason ? ` · ${failureReasonLabels[failureReason]}` : '';
    return (
      <span className={styles.status} data-tone="danger">
        <span aria-hidden="true">✕ </span>
        {label}
        {reason}
      </span>
    );
  }
  return (
    <span className={styles.status} data-tone="muted">
      {label}
    </span>
  );
}
