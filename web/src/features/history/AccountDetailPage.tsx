import { useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { apiDownload } from '../../api/client';
import { ApiError, errorText } from '../../api/errors';
import { useAccount, useAccountHistory, type Account } from '../../api/queries';
import { useSession } from '../../app/useSession';
import { NotFound } from '../../app/NotFound';
import { toBusinessDate } from '../../lib/dates';
import { saveBlob } from '../../lib/download';
import { accountStatusLabels, currencyNames } from '../../lib/labels';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { useToast } from '../../ui/Toast';
import { AccountNumber } from '../accounts/AccountNumber';
import { TransferModal, useSendMoney } from '../transfer/TransferModal';
import { LoadError, Loading } from '../accounts/states';
import { HistoryFilters } from './HistoryFilters';
import { HistoryTable } from './HistoryTable';
import { LoadMore } from './LoadMore';
import { narrows, readFilter, toApiFilter, writeFilter, type HistoryFilter } from './historyFilter';
import page from '../../app/Page.module.css';
import styles from './AccountDetailPage.module.css';

export function AccountDetailPage() {
  const { id = '' } = useParams();
  const account = useAccount(id);
  const { user } = useSession();
  const role = user?.role;
  // Above the early returns: the modal's intent must outlive a refetch of this account.
  const send = useSendMoney();
  const sendRef = useRef<HTMLButtonElement>(null);

  // A foreign or unknown account is a 404 from the API; it looks the same as a missing page.
  if (account.error instanceof ApiError && account.error.status === 404) return <NotFound />;

  // Customers come from their account list; an admin from the owner's customer page.
  const back =
    role === 'Admin'
      ? account.data && { to: `/yonetim/musteriler/${account.data.customerId}`, label: 'Müşteri' }
      : { to: '/hesaplar', label: 'Hesaplarım' };
  const backLink = back ? (
    <Link to={back.to} className={page.back}>
      ← {back.label}
    </Link>
  ) : null;

  if (!account.data) {
    return (
      <div className={page.page}>
        <div className={page.head}>
          {backLink}
          <h1 className={page.title}>Hesap detayı</h1>
        </div>
        <Panel padded={account.isError}>
          {account.isError ? <LoadError error={account.error} onRetry={() => account.refetch()} /> : <Loading tiles={2} rows={5} />}
        </Panel>
      </div>
    );
  }

  const a = account.data;
  return (
    <div className={page.page}>
      <div className={`${page.head} ${styles.head}`}>
        <div>
          {backLink}
          <h1 className={page.title}>{a.name}</h1>
          <p className={page.sub}>
            {currencyNames[a.currency]} hesabı · {accountStatusLabels[a.status]}
          </p>
        </div>
        {/* A passive account cannot send money, so it gets no send action. */}
        {a.status === 'Active' && role === 'Customer' ? (
          <Button ref={sendRef} variant="primary" aria-haspopup="dialog" onClick={send.show}>
            Para gönder
          </Button>
        ) : null}
      </div>
      <TransferModal send={send} returnFocus={sendRef} fromId={a.id} />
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
      toast.error('CSV indirilemedi', { detail: errorText(error) });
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
        <LoadMore
          count={items.length}
          hasMore={history.hasNextPage}
          loading={history.isFetchingNextPage}
          failed={history.isFetchNextPageError}
          onMore={() => void history.fetchNextPage()}
        />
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
