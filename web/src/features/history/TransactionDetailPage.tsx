import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { ApiError } from '../../api/errors';
import { useTransaction, type TransactionDetail } from '../../api/queries';
import { NotFound } from '../../app/NotFound';
import { maskAccountNumber } from '../../lib/accountNumber';
import { formatDateTime } from '../../lib/dates';
import { transactionTypeLabels } from '../../lib/labels';
import { CopyButton } from '../../ui/CopyButton';
import { EmptyState } from '../../ui/EmptyState';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { StatusText } from '../../ui/StatusText';
import { LoadError, Loading } from '../accounts/states';
import page from '../../app/Page.module.css';
import styles from './TransactionDetailPage.module.css';

export function TransactionDetailPage() {
  const { transactionNumber = '' } = useParams();
  const transaction = useTransaction(transactionNumber);

  // Someone else's transaction is a 404 too, so it cannot be told apart from a wrong number.
  if (transaction.error instanceof ApiError && transaction.error.status === 404) return <NotFound />;

  const t = transaction.data;
  return (
    <div className={page.page}>
      <div className={page.head}>
        <h1 className={page.title}>{t ? transactionTypeLabels[t.type] : 'İşlem detayı'}</h1>
        {t ? (
          <p className={`${page.sub} ${styles.number}`}>
            <span className="num">{t.transactionNumber}</span>
            <CopyButton text={t.transactionNumber} label="İşlem numarasını kopyala" what="İşlem numarası" />
          </p>
        ) : null}
      </div>
      {t ? (
        <Filled t={t} />
      ) : (
        <Panel>
          {transaction.isError ? (
            <LoadError error={transaction.error} onRetry={() => transaction.refetch()} />
          ) : (
            <Loading />
          )}
        </Panel>
      )}
    </div>
  );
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

function Filled({ t }: { t: TransactionDetail }) {
  return (
    <>
      <Panel>
        <div className={styles.amountLine}>
          <Money amount={t.amount} currency={t.currency} muted={t.status === 'Failed'} className={styles.amount} />
          <StatusText status={t.status} failureReason={t.failureReason} />
        </div>
        <dl className={styles.list}>
          <Row label="Tür">{transactionTypeLabels[t.type]}</Row>
          <Row label="Oluşturulma">
            <span className="num">{formatDateTime(t.createdAt)}</span>
          </Row>
          <Row label="Tamamlanma">{t.completedAt ? <span className="num">{formatDateTime(t.completedAt)}</span> : dash}</Row>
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
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Hesap</th>
                  <th scope="col">Tarih</th>
                  <th scope="col" className={styles.right}>
                    Tutar
                  </th>
                  <th scope="col" className={styles.right}>
                    Bakiye
                  </th>
                </tr>
              </thead>
              <tbody>
                {t.ledgerEntries.map((e) => (
                  <tr key={`${e.accountNumber}-${e.direction}`}>
                    <td className="num">{maskAccountNumber(e.accountNumber)}</td>
                    <td className={`${styles.muted} num`}>{formatDateTime(e.createdAt)}</td>
                    <td className={styles.right}>
                      <Money amount={e.amount} currency={t.currency} direction={e.direction} />
                    </td>
                    <td className={styles.right}>
                      <Money amount={e.balanceAfter} currency={t.currency} muted />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
