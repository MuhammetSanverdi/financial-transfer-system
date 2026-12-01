import type { ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ApiError } from '../../api/errors';
import { useMyAccounts, useTransaction, type Account, type TransactionDetail } from '../../api/queries';
import { NotFound } from '../../app/NotFound';
import { useSession } from '../../app/useSession';
import { maskAccountNumber } from '../../lib/accountNumber';
import { formatDateTime } from '../../lib/dates';
import { transactionTypeLabels, transferDirectionLabels, type EntryDirection } from '../../lib/labels';
import { CopyButton } from '../../ui/CopyButton';
import { EmptyState } from '../../ui/EmptyState';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { StatusText } from '../../ui/StatusText';
import { LoadError, Loading } from '../accounts/states';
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

  return (
    <div className={page.page}>
      <div className={page.head}>
        <Link to={back.to} className={page.back}>
          ← {back.label}
        </Link>
        <h1 className={page.title}>{t ? title(t, direction) : 'İşlem detayı'}</h1>
        {t ? (
          <p className={`${page.sub} ${styles.number}`}>
            <span className="num">{t.transactionNumber}</span>
            <CopyButton text={t.transactionNumber} label="İşlem numarasını kopyala" what="İşlem numarası" />
          </p>
        ) : null}
      </div>
      {t ? (
        <Filled t={t} direction={direction} />
      ) : (
        <Panel padded={transaction.isError}>
          {transaction.isError ? (
            <LoadError error={transaction.error} onRetry={() => transaction.refetch()} />
          ) : (
            <Loading tiles={1} rows={4} />
          )}
        </Panel>
      )}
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

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const dash = <span className={styles.muted}>—</span>;

function Filled({ t, direction }: { t: TransactionDetail; direction: EntryDirection | null }) {
  const failed = t.status === 'Failed';
  const created = formatDateTime(t.createdAt, { zone: true });
  const completed = t.completedAt ? formatDateTime(t.completedAt, { zone: true }) : null;
  return (
    <>
      <Panel>
        <div className={styles.amountLine}>
          {/* Signed from the customer's side; an admin sees both sides below, so the amount stays unsigned. */}
          <Money
            amount={t.amount}
            currency={t.currency}
            direction={failed ? undefined : (direction ?? undefined)}
            muted={failed}
            className={styles.amount}
          />
          <StatusText status={t.status} failureReason={t.failureReason} />
        </div>
        <dl className={styles.list}>
          <Row label="Tarih">
            <span className="num">{created}</span>
          </Row>
          {/* Only when it adds something: most transactions complete within the same minute. */}
          {completed && completed !== created ? (
            <Row label="Tamamlanma">
              <span className="num">{completed}</span>
            </Row>
          ) : null}
          <Row label="Gönderen hesap">
            {t.sourceAccountNumber ? <span className="num">{maskAccountNumber(t.sourceAccountNumber)}</span> : dash}
          </Row>
          <Row label="Alıcı hesap">
            {t.targetAccountNumber ? <span className="num">{maskAccountNumber(t.targetAccountNumber)}</span> : dash}
          </Row>
          <Row label="Açıklama">{t.description ?? dash}</Row>
          {t.batchId ? (
            <Row label="Toplu transfer">
              <span className="num">{t.batchId}</span>
            </Row>
          ) : null}
        </dl>
      </Panel>
      <Panel title="Hesap hareketleri" padded={false}>
        {t.ledgerEntries.length === 0 ? (
          <EmptyState title="Hesap hareketi yok." description="Gerçekleşmeyen işlem bakiyeyi değiştirmez." />
        ) : (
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
        )}
      </Panel>
    </>
  );
}
