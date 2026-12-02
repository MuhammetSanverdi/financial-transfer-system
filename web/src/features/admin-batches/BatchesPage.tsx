import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { BATCH_PAGE_SIZE, useTransferBatches, type TransferBatch } from '../../api/queries';
import { maskAccountNumber } from '../../lib/accountNumber';
import { formatDateTime } from '../../lib/dates';
import { oneOf } from '../../lib/oneOf';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { Segmented } from '../../ui/Segmented';
import { Bone, Refreshing, SkeletonRegion } from '../../ui/Skeleton';
import { openRowLink } from '../../ui/rowLink';
import { LoadError } from '../accounts/states';
import { BatchStatus } from './BatchStatus';
import page from '../../app/Page.module.css';
import stack from '../../ui/StackedRows.module.css';
import styles from '../admin-customers/AdminCustomers.module.css';
import own from './BatchesPage.module.css';

const FILTERS = [
  { value: 'all', label: 'Tümü' },
  { value: 'Completed', label: 'Tamamlanan' },
  { value: 'Failed', label: 'Gerçekleşmeyen' },
] as const;
type Filter = (typeof FILTERS)[number]['value'];

function BatchesTable({ children }: { children: ReactNode }) {
  return (
    <div className={styles.scroll}>
      <table className={`${styles.table} ${stack.stacked}`}>
        <thead>
          <tr>
            <th scope="col">Gönderen</th>
            <th scope="col">Tarih (TSİ)</th>
            <th scope="col">Durum</th>
            <th scope="col" className={styles.right}>
              Kalem
            </th>
            <th scope="col" className={styles.right}>
              Toplam
            </th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function BatchRow({ b }: { b: TransferBatch }) {
  return (
    <tr className={`${styles.linkRow} ${stack.row}`} onClick={openRowLink}>
      <td className={stack.lead}>
        {/* The whole row opens the batch (openRowLink). */}
        <Link to={`/yonetim/toplu-transferler/${b.id}`} className={styles.name}>
          {b.customerName}
        </Link>
        <div className={`${styles.muted} num`}>{maskAccountNumber(b.sourceAccountNumber)}</div>
      </td>
      <td className={`${styles.muted} ${stack.sub} num`}>{formatDateTime(b.createdAt)}</td>
      <td className={stack.full}>
        <BatchStatus batch={b} />
      </td>
      <td className={`${styles.right} ${stack.subEnd} num`}>
        {b.itemCount}
        <span className={styles.phoneOnly}> kalem</span>
      </td>
      <td className={`${styles.right} ${stack.end}`}>
        <Money amount={b.totalAmount} currency={b.currency} muted={b.status === 'Failed'} />
      </td>
    </tr>
  );
}

export function BatchesPage() {
  const [params, setParams] = useSearchParams();
  const filter: Filter = oneOf(params.get('durum'), ['all', 'Completed', 'Failed'] as const, 'all');
  const pageNumber = Math.max(1, Math.floor(Number(params.get('page'))) || 1);
  const batches = useTransferBatches(filter === 'all' ? null : filter, pageNumber);

  const setFilter = (next: Filter) => setParams(next === 'all' ? {} : { durum: next });
  const goToPage = (n: number) => {
    const next = new URLSearchParams(params);
    if (n <= 1) next.delete('page');
    else next.set('page', String(n));
    setParams(next);
  };

  const data = batches.data;
  const total = data?.totalCount ?? 0;
  const from = (pageNumber - 1) * BATCH_PAGE_SIZE + 1;
  const to = Math.min(pageNumber * BATCH_PAGE_SIZE, total);

  let body;
  if (batches.isPending)
    body = (
      <SkeletonRegion>
        <BatchesTable>
          {Array.from({ length: 6 }, (_, i) => (
            <tr key={i} className={stack.row}>
              <td className={stack.lead}>
                <Bone width={130} height={14} />
                <Bone width={90} height={11} />
              </td>
              <td className={stack.sub}>
                <Bone width={110} height={12} inline />
              </td>
              <td className={stack.full}>
                <Bone width={80} height={12} inline />
              </td>
              <td className={`${styles.right} ${stack.subEnd}`}>
                <Bone width={16} height={12} inline />
              </td>
              <td className={`${styles.right} ${stack.end}`}>
                <Bone width={84} height={13} inline />
              </td>
            </tr>
          ))}
        </BatchesTable>
      </SkeletonRegion>
    );
  else if (batches.isError) body = <LoadError title="Toplu transferler yüklenemedi." error={batches.error} onRetry={() => batches.refetch()} />;
  else if (total === 0)
    body = (
      <EmptyState
        title={filter === 'all' ? 'Henüz toplu transfer yok.' : 'Bu filtreyle eşleşen toplu transfer yok.'}
        description="Müşteriler Toplu transfer sayfasından tek seferde birden çok alıcıya gönderim yapar."
      />
    );
  else if (data && data.items.length === 0)
    body = <EmptyState title="Bu sayfada kayıt yok." action={<Button onClick={() => goToPage(1)}>İlk sayfaya dön</Button>} />;
  else
    body = (
      <Refreshing active={batches.isPlaceholderData} resultKey={`${filter}|${pageNumber}`}>
        <BatchesTable>
          {data?.items.map((b) => (
            <BatchRow key={b.id} b={b} />
          ))}
        </BatchesTable>
        <div className={styles.foot}>
          <span className="num" aria-live="polite">
            {from}–{to} / {total}
          </span>
          <div className={styles.pager}>
            <Button disabled={pageNumber <= 1} onClick={() => goToPage(pageNumber - 1)}>
              Önceki
            </Button>
            <Button disabled={to >= total} onClick={() => goToPage(pageNumber + 1)}>
              Sonraki
            </Button>
          </div>
        </div>
      </Refreshing>
    );

  return (
    <div className={page.page}>
      <div className={`${page.head} ${styles.head}`}>
        <div>
          <h1 className={page.title}>Toplu transferler</h1>
          <p className={page.sub}>Gerçekleşmeyenler de listelenir; bir toplu transfer ya tamamen işlenir ya hiç işlenmez.</p>
        </div>
      </div>
      <Panel padded={false}>
        <div className={own.toolbar}>
          <Segmented label="Duruma göre" value={filter} options={FILTERS} onChange={setFilter} />
        </div>
        {body}
      </Panel>
    </div>
  );
}
