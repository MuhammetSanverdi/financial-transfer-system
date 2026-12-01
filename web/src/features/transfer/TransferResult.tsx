import { useEffect, useRef, type ReactNode } from 'react';
import type { Currency } from '../../lib/labels';
import { Button, ButtonLink } from '../../ui/Button';
import { CopyButton } from '../../ui/CopyButton';
import { Money } from '../../ui/Money';
import { ReceiptCard, type ReceiptRow } from '../../ui/ReceiptCard';
import { StatusText } from '../../ui/StatusText';
import type { SummaryRow } from './ConfirmTransferDialog';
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
  historyLabel?: string;
  // Called as the history link is followed, e.g. to close the modal first.
  onHistory?: () => void;
  onNew?: () => void;
  newLabel?: string;
  onClose?: () => void;
  // Receipt rows under the amount: parties, new balance, time.
  rows?: SummaryRow[];
  // Inside the transfer modal: no frame and no own heading, the modal's title says it.
  bare?: boolean;
  className?: string;
  children?: ReactNode;
};

/** Outcome of a money intent as a receipt; takes focus so screen readers hear it after the dialog closes. */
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
  historyLabel = 'Geçmişte gör',
  onHistory,
  onNew,
  newLabel,
  onClose,
  rows = [],
  bare = false,
  className,
  children,
}: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);
  const failed = outcome === 'failed';

  const receiptRows: ReceiptRow[] = [
    ...rows,
    ...(failed ? [{ label: 'Durum', value: <StatusText status="Failed" /> }] : []),
    ...(transactionNumber
      ? [
          {
            label: 'İşlem no',
            value: (
              <span className={styles.number}>
                <span className="num">{transactionNumber}</span>
                <CopyButton text={transactionNumber} label="İşlem numarasını kopyala" what="İşlem numarası" />
              </span>
            ),
          },
        ]
      : []),
  ];

  const notes =
    note || replayed || children ? (
      <>
        {note ? <p>{note}</p> : null}
        {replayed ? <p>Bu işlem daha önce kaydedilmişti; ikinci kez yapılmadı.</p> : null}
        {children}
      </>
    ) : undefined;

  return (
    <ReceiptCard
      outcome={outcome}
      flat={bare}
      className={className}
      heading={
        bare ? undefined : (
          <h2 ref={headingRef} tabIndex={-1}>
            {heading}
          </h2>
        )
      }
      amount={<Money amount={amount} currency={currency} inline muted={failed} />}
      rows={receiptRows}
      reason={reason}
      notes={notes}
      actions={
        <>
          {historyHref ? (
            <ButtonLink to={historyHref} onClick={onHistory} size="lg">
              {historyLabel}
            </ButtonLink>
          ) : null}
          {onNew ? (
            <Button size="lg" variant={failed ? 'secondary' : 'primary'} onClick={onNew}>
              {newLabel}
            </Button>
          ) : null}
          {onClose ? (
            <Button size="lg" variant={failed || onNew ? 'secondary' : 'primary'} onClick={onClose}>
              Kapat
            </Button>
          ) : null}
        </>
      }
    />
  );
}
