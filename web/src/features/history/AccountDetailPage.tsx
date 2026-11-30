import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { apiDownload } from '../../api/client';
import { ApiError } from '../../api/errors';
import { useAccount, useAccountHistory, type Account } from '../../api/queries';
import { useSession } from '../../app/useSession';
import { NotFound } from '../../app/NotFound';
import { toBusinessDate } from '../../lib/dates';
import { saveBlob } from '../../lib/download';
import { accountStatusLabels, currencyNames } from '../../lib/labels';
import { Button, ButtonLink } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { useToast } from '../../ui/Toast';
import { AccountNumber } from '../accounts/AccountNumber';
import { LoadError, Loading } from '../accounts/states';
import { HistoryFilters } from './HistoryFilters';
import { HistoryTable } from './HistoryTable';
import { narrows, readFilter, toApiFilter, writeFilter, type HistoryFilter } from './historyFilter';
import page from '../../app/Page.module.css';
import styles from './AccountDetailPage.module.css';

export function AccountDetailPage() {
  const { id = '' } = useParams();
  const account = useAccount(id);
  const { user } = useSession();
  const role = user?.role;

  // A foreign or unknown account is a 404 from the API; it looks the same as a missing page.
  if (account.error instanceof ApiError && account.error.status === 404) return <NotFound />;

  if (!account.data) {
    return (
      <div className={page.page}>
        <div className={page.head}>
          <h1 className={page.title}>Hesap detayı</h1>
        </div>
        <Panel>
          {account.isError ? <LoadError error={account.error} onRetry={() => account.refetch()} /> : <Loading />}
        </Panel>
      </div>
    );
  }

  const a = account.data;
  return (
    <div className={page.page}>
      <div className={`${page.head} ${styles.head}`}>
        <div>
          <h1 className={page.title}>{a.name}</h1>
          <p className={page.sub}>
            {currencyNames[a.currency]} hesabı · {accountStatusLabels[a.status]}
          </p>
        </div>
        {/* A passive account cannot send money, so it gets no send action. */}
        {a.status === 'Active' && role === 'Customer' ? (
          <ButtonLink to={`/transfer?from=${encodeURIComponent(a.id)}`} variant="primary">
            Para gönder
          </ButtonLink>
        ) : null}
      </div>
      <section className={styles.summary} aria-label="Hesap bilgileri">
        <div className={styles.cell}>
          <div className={styles.label}>Bakiye</div>
          <Money amount={a.balance} currency={a.currency} ink className={styles.balance} />
        </div>
        <div className={styles.cell}>
          <div className={styles.label}>Hesap numarası</div>
          <div className={styles.number}>
            <AccountNumber accountNumber={a.accountNumber} accountName={a.name} full />
          </div>
        </div>
      </section>
      <AccountHistory account={a} />
    </div>
  );
}

function AccountHistory({ account }: { account: Account }) {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [exporting, setExporting] = useState(false);
  const filter = readFilter(params);
  const api = toApiFilter(filter);
  const history = useAccountHistory(account.id, api.ok ? api.query : {}, api.ok);

  const setFilter = (next: HistoryFilter) => setParams(writeFilter(next));
  const clear = () => setParams({});

  async function exportCsv() {
    if (!api.ok) return;
    setExporting(true);
    try {
      const query = new URLSearchParams(api.query);
      const blob = await apiDownload(`/api/accounts/${encodeURIComponent(account.id)}/transactions/export?${query}`);
      const from = filter.from || toBusinessDate(new Date(account.createdAt));
      const to = filter.to || toBusinessDate(new Date());
      saveBlob(blob, `hesap-${account.accountNumber.slice(-4)}-${from}-${to}.csv`);
    } catch (error) {
      toast.error('CSV indirilemedi', { detail: error instanceof ApiError ? error.title : undefined });
    } finally {
      setExporting(false);
    }
  }

  const items = history.data?.pages.flatMap((p) => p.items) ?? [];

  let body;
  if (!api.ok)
    body = <EmptyState title="Filtreleri düzeltin." description="İşaretli alanlar geçersiz; liste bu yüzden yüklenmedi." />;
  else if (history.isPending) body = <Loading />;
  else if (history.isError)
    body = <LoadError title="İşlemler yüklenemedi." error={history.error} onRetry={() => history.refetch()} />;
  else if (items.length === 0)
    body = narrows(filter) ? (
      <EmptyState title="Bu filtrelerle işlem yok" action={<Button onClick={clear}>Filtreleri temizle</Button>} />
    ) : (
      <EmptyState title="Henüz işlem yok." description={`${account.name} hesabında hareket yok.`} />
    );
  else
    body = (
      <>
        <div className={styles.scroll}>
          <HistoryTable items={items} sort={filter} />
        </div>
        <div className={styles.foot}>
          <span className={`${styles.count} num`} aria-live="polite">
            {items.length} gösteriliyor
          </span>
          {history.isFetchNextPageError ? (
            <span className={styles.moreError} role="alert">
              Daha fazla yüklenemedi.
            </span>
          ) : null}
          {history.hasNextPage ? (
            <Button busy={history.isFetchingNextPage} onClick={() => history.fetchNextPage()}>
              {history.isFetchNextPageError ? 'Tekrar dene' : 'Daha fazla göster'}
            </Button>
          ) : null}
        </div>
      </>
    );

  return (
    <Panel
      title="Hareketler"
      padded={false}
      action={
        <Button onClick={exportCsv} busy={exporting} disabled={!api.ok}>
          CSV indir
        </Button>
      }
    >
      <HistoryFilters filter={filter} errors={api.ok ? {} : api.errors} currency={account.currency} onChange={setFilter} />
      {body}
    </Panel>
  );
}
