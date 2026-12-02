import { Link, useParams } from 'react-router';
import { ApiError } from '../../api/errors';
import { useTransferBatch } from '../../api/queries';
import { BackLink } from '../../app/BackLink';
import { NotFound } from '../../app/NotFound';
import { formatDateTime } from '../../lib/dates';
import { EmptyState } from '../../ui/EmptyState';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { Bone, SkeletonRegion } from '../../ui/Skeleton';
import { AccountNumber } from '../accounts/AccountNumber';
import { LoadError } from '../accounts/states';
import { BatchStatus } from './BatchStatus';
import page from '../../app/Page.module.css';
import stack from '../../ui/StackedRows.module.css';
import styles from '../admin-customers/AdminCustomers.module.css';

export function BatchDetailPage() {
  const { id = '' } = useParams();
  const detail = useTransferBatch(id);

  if (detail.error instanceof ApiError && detail.error.status === 404) return <NotFound />;

  const head = (
    <div className={`${page.head} ${styles.head}`}>
      <div>
        <BackLink to="/yonetim/toplu-transferler" label="Toplu transferler" />
        <h1 className={page.title}>Toplu transfer</h1>
      </div>
    </div>
  );

  if (!detail.data) {
    return (
      <div className={page.page}>
        {head}
        <Panel>
          {detail.isError ? (
            <LoadError error={detail.error} onRetry={() => detail.refetch()} />
          ) : (
            <SkeletonRegion>
              <Bone width={220} height={14} />
              <Bone width={160} height={12} />
            </SkeletonRegion>
          )}
        </Panel>
      </div>
    );
  }

  const { batch: b, items } = detail.data;
  const failed = b.status === 'Failed';

  return (
    <div className={page.page}>
      {head}
      <Panel title="Özet">
        <dl className={styles.info}>
          <div>
            <dt>Gönderen</dt>
            <dd>
              {b.customerName}
              <div>
                <AccountNumber accountNumber={b.sourceAccountNumber} accountName={b.customerName} />
              </div>
            </dd>
          </div>
          <div>
            <dt>Tarih (TSİ)</dt>
            <dd className="num">{formatDateTime(b.createdAt)}</dd>
          </div>
          <div>
            <dt>Durum</dt>
            <dd>
              <BatchStatus batch={b} />
            </dd>
          </div>
          <div>
            <dt>Toplam</dt>
            <dd>
              <Money amount={b.totalAmount} currency={b.currency} muted={failed} inline /> · <span className="num">{b.itemCount}</span> kalem
            </dd>
          </div>
        </dl>
      </Panel>
      <Panel title="Kalemler" padded={false}>
        {failed ? (
          <EmptyState
            title="Hiçbir transfer yapılmadı."
            description="Toplu transfer ya tamamen işlenir ya hiç işlenmez; bir kalem reddedildiği için hiçbir hesaptan para çıkmadı."
          />
        ) : (
          <div className={styles.scroll}>
            <table className={`${styles.table} ${stack.stacked}`}>
              <thead>
                <tr>
                  <th scope="col">Alıcı</th>
                  <th scope="col">İşlem no</th>
                  <th scope="col" className={styles.right}>
                    Tutar
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.transactionNumber} className={stack.row}>
                    <td className={stack.lead}>
                      {i.targetCustomerName}
                      <div>
                        <AccountNumber accountNumber={i.targetAccountNumber} accountName={i.targetCustomerName} />
                      </div>
                    </td>
                    <td className={`${stack.sub} num`}>
                      <Link to={`/islemler/${i.transactionNumber}`} className={styles.name}>
                        {i.transactionNumber}
                      </Link>
                    </td>
                    <td className={`${styles.right} ${stack.end}`}>
                      <Money amount={i.amount} currency={b.currency} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
