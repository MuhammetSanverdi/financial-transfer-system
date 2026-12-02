import type { ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ApiError } from '../../api/errors';
import { useMyAccounts, useTransaction, type Account, type TransactionDetail } from '../../api/queries';
import { BackLink } from '../../app/BackLink';
import { NotFound } from '../../app/NotFound';
import { useSession } from '../../app/useSession';
import { maskAccountNumber } from '../../lib/accountNumber';
import { formatDateTime, formatLongDateTime } from '../../lib/dates';
import {
  failureReasonLabels,
  transactionTypeLabels,
  transferDirectionLabels,
  unknownFailureReasonLabel,
  type EntryDirection,
} from '../../lib/labels';
import { Button, ButtonLink } from '../../ui/Button';
import { CopyButton } from '../../ui/CopyButton';
import { IconCard, IconPrint, IconSwap } from '../../ui/icons';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { ReceiptCard, ReceiptSkeleton, type ReceiptRow } from '../../ui/ReceiptCard';
import { StatusText } from '../../ui/StatusText';
import { LoadError } from '../accounts/states';
import { useSendMoney } from '../transfer/SendMoney';
import { returnTarget } from './returnTo';
import page from '../../app/Page.module.css';
import stack from '../../ui/StackedRows.module.css';
import styles from './TransactionDetailPage.module.css';

// The customer's side of the transaction: their ledger entries, or for a failed one (no entries) the side they own.
// Null when both sides are theirs, or for an admin.
export function ownDirection(t: TransactionDetail, own: Account[]): EntryDirection | null {
  const directions = new Set(t.ledgerEntries.map((e) => e.direction));
  if (directions.size === 1) return [...directions][0];
  if (directions.size > 1) return null;
  const owns = (n: string | null) => n !== null && own.some((a) => a.accountNumber === n);
  const source = owns(t.sourceAccountNumber);
  const target = owns(t.targetAccountNumber);
  if (source && !target) return 'Debit';
  if (target && !source) return 'Credit';
  return null;
}

function title(t: TransactionDetail, direction: EntryDirection | null): string {
  if (t.type === 'Transfer' && direction) return transferDirectionLabels[direction];
  return transactionTypeLabels[t.type];
}

export function TransactionDetailPage() {
  const { transactionNumber = '' } = useParams();
  const location = useLocation();
  const { user } = useSession();
  const isCustomer = user?.role === 'Customer';
  const transaction = useTransaction(transactionNumber);
  const accounts = useMyAccounts(isCustomer);

  // Someone else's transaction is a 404 too, so it cannot be told apart from a wrong number.
  if (transaction.error instanceof ApiError && transaction.error.status === 404) return <NotFound />;

  const t = transaction.data;
  const own = accounts.data ?? [];
  const direction = t && isCustomer ? ownDirection(t, own) : null;
  const back = returnTarget(location.state, user?.role ?? '') ?? fallbackBack(t, isCustomer, own);

  if (!t && transaction.isError) {
    return (
      <div className={page.page}>
        <div className={page.head}>
          <BackLink to={back.to} label={back.label} />
          <h1 className={page.title}>İşlem detayı</h1>
        </div>
        <Panel>
          <LoadError error={transaction.error} onRetry={() => transaction.refetch()} />
        </Panel>
      </div>
    );
  }

  // Loading: the receipt's own frame, so the loaded one lands in the same place.
  if (!t) {
    return (
      <div className={page.page}>
        <BackLink to={back.to} label={back.label} />
        <div className={styles.center}>
          <ReceiptSkeleton heading={<h1>İşlem detayı</h1>} />
        </div>
      </div>
    );
  }

  return (
    <div className={page.page}>
      <BackLink to={back.to} label={back.label} />
      <div className={styles.center}>
        <Receipt t={t} direction={direction} isCustomer={isCustomer} own={own} back={back} />
        {/* An admin (or a transfer between own accounts) sees both sides with their balances. */}
        {!isCustomer || t.ledgerEntries.length > 1 ? <LedgerEntries t={t} /> : null}
      </div>
    </div>
  );
}

// Opened directly (no link state): the customer's account the transaction belongs to, or the admin list.
function fallbackBack(t: TransactionDetail | undefined, isCustomer: boolean, own: Account[]): { to: string; label: string } {
  if (!isCustomer) return { to: '/yonetim/islemler', label: 'İşlemler' };
  const numbers = t ? [...t.ledgerEntries.map((e) => e.accountNumber), t.sourceAccountNumber, t.targetAccountNumber] : [];
  const account = own.find((a) => numbers.includes(a.accountNumber));
  return account ? { to: `/hesaplar/${account.id}`, label: 'Hareketler' } : { to: '/hesaplar', label: 'Hesaplarım' };
}

type ReceiptProps = {
  t: TransactionDetail;
  direction: EntryDirection | null;
  isCustomer: boolean;
  own: Account[];
  back: { to: string; label: string };
};

function Receipt({ t, direction, isCustomer, own, back }: ReceiptProps) {
  const { openSendMoney } = useSendMoney();
  const failed = t.status === 'Failed';
  const ownAccount = (n: string | null) => (n ? own.find((a) => a.accountNumber === n) : undefined);
  // An own account by name, anything else masked.
  const party = (n: string): ReactNode => {
    const mine = ownAccount(n);
    return mine ? (
      <>
        {mine.name}
        <small className={`${styles.small} num`}>{maskAccountNumber(n)}</small>
      </>
    ) : (
      <span className="num">{maskAccountNumber(n)}</span>
    );
  };
  // The customer's balance after it, when exactly one side is theirs.
  const ownEntry = isCustomer && t.ledgerEntries.length === 1 ? t.ledgerEntries[0] : null;
  const created = formatDateTime(t.createdAt, { zone: true });
  const completed = t.completedAt ? formatDateTime(t.completedAt, { zone: true }) : null;

  const rows: ReceiptRow[] = [];
  if (t.sourceAccountNumber) rows.push({ label: 'Gönderen', value: party(t.sourceAccountNumber) });
  if (t.targetAccountNumber) rows.push({ label: 'Alıcı hesap', value: party(t.targetAccountNumber) });
  if (t.description) rows.push({ label: 'Açıklama', value: t.description });
  const kind = t.type === 'Transfer' && direction ? `Transfer · ${direction === 'Debit' ? 'giden' : 'gelen'}` : transactionTypeLabels[t.type];
  rows.push({ label: 'İşlem türü', value: kind });
  rows.push({ label: 'Durum', value: failed ? <StatusText status="Failed" /> : <StatusText status={t.status} /> });
  if (ownEntry) rows.push({ label: 'İşlem sonrası bakiye', value: <Money amount={ownEntry.balanceAfter} currency={t.currency} inline /> });
  else if (failed) rows.push({ label: 'Bakiye', value: 'Değişmedi' });
  // Only when it adds something: most transactions complete within the same minute.
  if (completed && completed !== created) rows.push({ label: 'Tamamlanma', value: <span className="num">{completed}</span> });
  if (t.batchId)
    rows.push({
      label: 'Toplu transfer',
      value: isCustomer ? (
        <span className="num">{t.batchId}</span>
      ) : (
        <Link to={`/yonetim/toplu-transferler/${t.batchId}`}>Toplu transferi aç</Link>
      ),
    });
  rows.push({
    label: 'İşlem no',
    value: (
      <span className={styles.number}>
        <span className="num">{t.transactionNumber}</span>
        <CopyButton text={t.transactionNumber} label="İşlem numarasını kopyala" what="İşlem numarası" />
      </span>
    ),
  });

  // A failed transfer from an own active account can be sent again as a new transfer (a new intent, new key).
  const source = ownAccount(t.sourceAccountNumber);
  const target = t.targetAccountNumber;
  const resendFrom = failed && isCustomer && t.type === 'Transfer' && target && source?.status === 'Active' ? source : null;
  const reason = failed ? (t.failureReason ? failureReasonLabels[t.failureReason] : unknownFailureReasonLabel) : undefined;

  return (
    <ReceiptCard
      outcome={failed ? 'failed' : t.status === 'Pending' ? 'pending' : 'succeeded'}
      heading={<h1>{title(t, direction)}</h1>}
      amount={
        // Signed from the customer's side; an admin sees both sides below, so the amount stays unsigned.
        <Money amount={t.amount} currency={t.currency} direction={failed ? undefined : (direction ?? undefined)} muted={failed} ink inline />
      }
      when={formatLongDateTime(t.createdAt)}
      rows={rows}
      reason={reason}
      actions={
        <>
          {resendFrom && target ? (
            <Button
              size="lg"
              aria-haspopup="dialog"
              onClick={(e) =>
                openSendMoney({
                  opener: e.currentTarget,
                  sourceAccountId: resendFrom.id,
                  prefill: { targetAccountNumber: target, amount: t.amount, description: t.description },
                })
              }
            >
              <IconSwap />
              Yeniden gönder
            </Button>
          ) : (
            <Button size="lg" onClick={() => window.print()}>
              <IconPrint />
              Yazdır / PDF
            </Button>
          )}
          <ButtonLink to={back.to} size="lg">
            <IconCard />
            {back.label === 'Hareketler' ? 'Hesaba dön' : back.label}
          </ButtonLink>
        </>
      }
    />
  );
}

function LedgerEntries({ t }: { t: TransactionDetail }) {
  if (t.ledgerEntries.length === 0) return null;
  return (
    <Panel title="Hesap hareketleri" padded={false} className={styles.entries}>
      <table className={`${styles.table} ${stack.stacked}`}>
        <thead>
          <tr>
            <th scope="col">Hesap</th>
            <th scope="col">Tarih (TSİ)</th>
            <th scope="col" className={styles.right}>
              Tutar
            </th>
            <th scope="col" className={styles.right}>
              İşlem sonrası bakiye
            </th>
          </tr>
        </thead>
        <tbody>
          {t.ledgerEntries.map((e) => (
            <tr key={`${e.accountNumber}-${e.direction}`} className={stack.row}>
              <td className={`${stack.lead} num`}>{maskAccountNumber(e.accountNumber)}</td>
              <td className={`${styles.muted} ${stack.sub} num`}>{formatDateTime(e.createdAt)}</td>
              <td className={`${styles.right} ${stack.end}`}>
                <Money amount={e.amount} currency={t.currency} direction={e.direction} />
              </td>
              <td className={`${styles.right} ${stack.subEnd}`}>
                <Money amount={e.balanceAfter} currency={t.currency} muted />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
