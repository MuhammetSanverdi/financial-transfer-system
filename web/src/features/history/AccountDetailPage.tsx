import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { apiDownload } from '../../api/client';
import { ApiError, errorText } from '../../api/errors';
import { useAccount, useAccountHistory, type Account } from '../../api/queries';
import { BackLink } from '../../app/BackLink';
import { NotFound } from '../../app/NotFound';
import { useSession } from '../../app/useSession';
import { toBusinessDate } from '../../lib/dates';
import { saveBlob } from '../../lib/download';
import { Button, ButtonLink } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { IconDownload, IconSend } from '../../ui/icons';
import { Panel } from '../../ui/Panel';
import { useToast } from '../../ui/Toast';
import { useWide } from '../../ui/usePhone';
import { AccountCard } from '../accounts/AccountCard';
import { LoadError, Loading } from '../accounts/states';
import { useSendMoney } from '../transfer/SendMoney';
import { DayGroupedList } from './DayGroupedList';
import { HistoryControls } from './HistoryControls';
import { HistoryFilters } from './HistoryFilters';
import { LoadMore } from './LoadMore';
import { narrows, narrowsRows, readFilter, toApiFilter, writeFilter, type HistoryFilter } from './historyFilter';
import page from '../../app/Page.module.css';
import styles from './AccountDetailPage.module.css';

export function AccountDetailPage() {
  const { id = '' } = useParams();
  const account = useAccount(id);
  const { user } = useSession();
  const role = user?.role;

  // A foreign or unknown account is a 404 from the API; it looks the same as a missing page.
  if (account.error instanceof ApiError && account.error.status === 404) return <NotFound />;

  // Customers come from their account list; an admin from the owner's customer page.
  const back =
    role === 'Admin'
      ? account.data && { to: `/yonetim/musteriler/${account.data.customerId}`, label: 'Müşteri' }
      : { to: '/hesaplar', label: 'Hesaplarım' };
  const backLink = back ? <BackLink to={back.to} label={back.label} /> : null;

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

  return (
    <div className={page.page}>
      {backLink}
      <Filled account={account.data} isCustomer={role === 'Customer'} />
    </div>
  );
}

function Filled({ account: a, isCustomer }: { account: Account; isCustomer: boolean }) {
  const toast = useToast();
  const wide = useWide();
  const { openSendMoney } = useSendMoney();
  const [params, setParams] = useSearchParams();
  const [exporting, setExporting] = useState(false);
  const filter = readFilter(params);
  const api = toApiFilter(filter);
  const errors = api.ok ? {} : api.errors;
  const history = useAccountHistory(a.id, api.ok ? api.query : {}, api.ok);

  const setFilter = (next: HistoryFilter) => setParams(writeFilter(next));
  const clear = () => setParams({});

  async function exportCsv() {
    if (!api.ok) return;
    setExporting(true);
    try {
      const query = new URLSearchParams(api.query);
      const blob = await apiDownload(`/api/accounts/${encodeURIComponent(a.id)}/transactions/export?${query}`);
      const from = filter.from || toBusinessDate(new Date(a.createdAt));
      const to = filter.to || toBusinessDate(new Date());
      saveBlob(blob, `hesap-${a.accountNumber.slice(-4)}-${from}-${to}.csv`);
    } catch (error) {
      toast.error('CSV indirilemedi', { detail: errorText(error) });
    } finally {
      setExporting(false);
    }
  }

  const items = history.data?.pages.flatMap((p) => p.items) ?? [];
  const byDate = filter.sort === 'CreatedAt';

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
      <EmptyState title="Henüz işlem yok." description={`${a.name} hesabında hareket yok.`} />
    );
  else
    body = (
      <>
        {/* A day's closing balance is only known when the list is newest first and shows every row of the day. */}
        <DayGroupedList
          items={items}
          variant="account"
          grouped={byDate}
          endOfDay={byDate && filter.dir === 'Desc' && !narrowsRows(filter)}
        />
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
    <div className={styles.layout}>
      <div className={styles.rail}>
        <section className={styles.head} aria-label="Hesap">
          <AccountCard account={a} variant="hero" />
          <div className={styles.actions}>
            {/* A passive account cannot send money, so it gets no send action. */}
            {a.status === 'Active' && isCustomer ? (
              <Button
                variant="primary"
                size="lg"
                className={styles.send}
                aria-haspopup="dialog"
                onClick={(e) => openSendMoney({ sourceAccountId: a.id, opener: e.currentTarget })}
              >
                <IconSend />
                Para gönder
              </Button>
            ) : null}
            {isCustomer ? (
              <ButtonLink to={`/raporlar?hesap=${encodeURIComponent(a.id)}`} size="lg">
                <IconDownload />
                Ekstre
              </ButtonLink>
            ) : null}
            <Button size="lg" onClick={exportCsv} busy={exporting} disabled={!api.ok}>
              CSV indir
            </Button>
          </div>
        </section>
        {wide ? <HistoryFilters filter={filter} errors={errors} currency={a.currency} onChange={setFilter} mode="panel" titled /> : null}
      </div>

      <section className={styles.list} aria-labelledby="history-title">
        <HistoryControls
          filter={filter}
          errors={errors}
          currency={a.currency}
          onChange={setFilter}
          onClear={clear}
          panelElsewhere={wide}
          lead={
            <h2 id="history-title" className={styles.listTitle}>
              Hareketler
            </h2>
          }
        />
        {body}
      </section>
    </div>
  );
}
