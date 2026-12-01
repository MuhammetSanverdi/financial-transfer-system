import { useEffect, useRef, type ReactNode } from 'react';
import type { Currency } from '../../lib/labels';
import { Button, ButtonLink } from '../../ui/Button';
import { CopyButton } from '../../ui/CopyButton';
import { IconOk, IconWarn } from '../../ui/icons';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { SummaryList, type SummaryRow } from './ConfirmTransferDialog';
import styles from './Transfer.module.css';

type Props = {
  outcome: 'succeeded' | 'failed';
  heading: string;
  amount: number;
  currency: Currency;
  // Turkish reason of a failure, e.g. "yetersiz bakiye".
  reason?: string;
  // The server answered from its idempotency store: shown so a retry is not mistaken for a second transfer.
  replayed: boolean;
  transactionNumber?: string;
  // Quiet line under the outcome, e.g. that a failure left the balance unchanged.
  note?: string;
  historyHref?: string;
  // Called as the history link is followed, e.g. to close the modal first.
  onHistory?: () => void;
  onNew?: () => void;
  newLabel?: string;
  onClose?: () => void;
  // Receipt rows under the amount: parties, new balance, time.
  rows?: SummaryRow[];
  // Inside the transfer modal: no panel and no own heading, the modal's title says it.
  bare?: boolean;
  className?: string;
  children?: ReactNode;
};

/** Outcome of a money intent; takes focus so screen readers hear it after the dialog closes. */
export function TransferResult({
  outcome,
  heading,
  amount,
  currency,
  reason,
  replayed,
  transactionNumber,
  note,
  historyHref,
  onHistory,
  onNew,
  newLabel,
  onClose,
  rows,
  bare = false,
  className,
  children,
}: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);
  const failed = outcome === 'failed';

  const body = (
    <div className={styles.result} data-outcome={outcome}>
      {bare ? null : (
        <h2 ref={headingRef} tabIndex={-1} className={styles.resultHeading}>
          <span className={styles.resultIcon} aria-hidden="true">
            {failed ? <IconWarn /> : <IconOk />}
          </span>
          {heading}
        </h2>
      )}
      <Money amount={amount} currency={currency} inline muted={failed} className={styles.bigFigure} />
      {reason ? (
        <p className={styles.reason}>
          <span aria-hidden="true">✕ </span>Gerçekleşmedi · {reason}
        </p>
      ) : null}
      {rows && rows.length > 0 ? (
        <div className={styles.receipt}>
          <SummaryList rows={rows} />
        </div>
      ) : null}
      {transactionNumber ? (
        <p className={styles.number}>
          <span className={styles.k}>İşlem numarası</span>
          <span className="num">{transactionNumber}</span>
          <CopyButton text={transactionNumber} label="İşlem numarasını kopyala" what="İşlem numarası" />
        </p>
      ) : null}
      {note ? <p className={styles.note}>{note}</p> : null}
      {replayed ? <p className={styles.note}>Bu işlem daha önce kaydedilmişti; ikinci kez yapılmadı.</p> : null}
      {children}
      <div className={styles.resultActions}>
        {historyHref ? <ButtonLink to={historyHref} onClick={onHistory}>
            Geçmişte gör
          </ButtonLink> : null}
        {onNew ? (
          <Button variant={failed ? 'secondary' : 'primary'} onClick={onNew}>
            {newLabel}
          </Button>
        ) : null}
        {onClose ? (
          <Button variant={failed || onNew ? 'secondary' : 'primary'} onClick={onClose}>
            Kapat
          </Button>
        ) : null}
      </div>
    </div>
  );
  return bare ? body : <Panel className={className}>{body}</Panel>;
}
