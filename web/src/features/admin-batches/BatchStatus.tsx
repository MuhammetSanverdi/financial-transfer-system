import type { TransferBatch } from '../../api/queries';
import { StatusText } from '../../ui/StatusText';
import { batchFailureText } from '../transfer/transferErrors';
import styles from '../admin-customers/AdminCustomers.module.css';

/** The status, and for a failed batch the reason with the masked account that stopped it. */
export function BatchStatus({ batch }: { batch: TransferBatch }) {
  if (batch.status !== 'Failed') return <StatusText status={batch.status} />;
  return (
    <>
      <StatusText status="Failed" />
      <div className={`${styles.muted} num`}>{batchFailureText(batch.failureReason ?? null)}</div>
    </>
  );
}
