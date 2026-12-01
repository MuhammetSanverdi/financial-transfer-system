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
import { IconDeposit, IconDownload, IconSend, IconWithdraw } from '../../ui/icons';
import { Panel } from '../../ui/Panel';
import { Bone, Refreshing } from '../../ui/Skeleton';
import { useToast } from '../../ui/Toast';
import { useWide } from '../../ui/usePhone';
import { AccountCard, AccountCardSkeleton } from '../accounts/AccountCard';
import { LoadError } from '../accounts/states';
import { useCashDesk } from '../cash/CashDesk';
import { useSendMoney } from '../transfer/SendMoney';
import { DayGroupedList, DayGroupedListSkeleton } from './DayGroupedList';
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
  // An admin's link needs the owner, so its line is held until the account arrives.
  const backLink = back ? (
    <BackLink to={back.to} label={back.label} />
  ) : (
    <span className={page.back} aria-hidden="true">
      <Bone width={72} height={14} />
    </span>
  );

  if (account.isError && !account.data) {
    return (
      <div className={page.page}>
        <div className={page.head}>
          {backLink}
          <h1 className={page.title}>Hesap detayı</h1>
        </div>
        <Panel>
          <LoadError error={account.error} onRetry={() => account.refetch()} />
        </Panel>
      </div>
    );
  }

  return (
    <div className={page.page}>
      {backLink}
      <Filled id={id} account={account.data} isCustomer={role === 'Customer'} />
    </div>
  );
}

// Laid out from the first frame: until the account arrives its card is grey and its actions are disabled.
function Filled({ id, account: a, isCustomer }: { id: string; account: Account | undefined; isCustomer: boolean }) {
  const toast = useToast();
  const wide = useWide();
  const { openSendMoney } = useSendMoney();
  const { openCash } = useCashDesk();
  const [params, setParams] = useSearchParams();
  const [exporting, setExporting] = useState(false);
  const filter = readFilter(params);
  const api = toApiFilter(filter);
  const errors = api.ok ? {} : api.errors;
  // Waits for the account: an unknown or foreign one is a not-found page, not a failed list.
  const history = useAccountHistory(id, api.ok ? api.query : {}, api.ok && a !== undefined);

  const setFilter = (next: HistoryFilter) => setParams(writeFilter(next));
  const clear = () => setParams({});

  async function exportCsv() {
    if (!api.ok || !a) return;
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
  else if (history.isPending) body = <DayGroupedListSkeleton grouped={byDate} />;
  else if (history.isError)
    body = <LoadError title="İşlemler yüklenemedi." error={history.error} onRetry={() => history.refetch()} />;
  else if (items.length === 0)
    body = narrows(filter) ? (
      <EmptyState title="Bu filtrelerle işlem yok" action={<Button onClick={clear}>Filtreleri temizle</Button>} />
    ) : (
      <EmptyState title="Henüz işlem yok." description={a ? `${a.name} hesabında hareket yok.` : 'Bu hesapta hareket yok.'} />
    );
  else
    body = (
      <Refreshing active={history.isPlaceholderData} resultKey={JSON.stringify(api.ok ? api.query : {})}>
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
          loading={history.isFetchingNextPage || history.isPlaceholderData}
          failed={history.isFetchNextPageError}
          onMore={() => void history.fetchNextPage()}
        />
      </Refreshing>
    );

  return (
    <div className={styles.layout}>
      <div className={styles.rail}>
        <section className={styles.head} aria-label="Hesap">
          {a ? <AccountCard account={a} variant="hero" /> : <AccountCardSkeleton variant="hero" />}
          <div className={styles.actions}>
            {/* A passive account cannot send money, so it gets no send action. */}
            {(!a || a.status === 'Active') && isCustomer ? (
              <Button
                variant="primary"
                size="lg"
                className={styles.send}
                aria-haspopup="dialog"
                disabled={!a}
                onClick={(e) => openSendMoney({ sourceAccountId: id, opener: e.currentTarget })}
              >
                <IconSend />
                Para gönder
              </Button>
            ) : null}
            {(!a || a.status === 'Active') && isCustomer ? (
              <>
                <Button size="lg" aria-haspopup="dialog" disabled={!a} onClick={() => openCash({ accountId: id, mode: 'deposit' })}>
                  <IconDeposit />
                  Para yatır
                </Button>
                <Button size="lg" aria-haspopup="dialog" disabled={!a} onClick={() => openCash({ accountId: id, mode: 'withdrawal' })}>
                  <IconWithdraw />
                  Para çek
                </Button>
              </>
            ) : null}
            {isCustomer ? (
              <ButtonLink to={`/raporlar?hesap=${encodeURIComponent(id)}`} size="lg">
                <IconDownload />
                Ekstre
              </ButtonLink>
            ) : null}
            <Button size="lg" onClick={exportCsv} busy={exporting} disabled={!api.ok || !a}>
              CSV indir
            </Button>
          </div>
        </section>
        {wide ? <HistoryFilters filter={filter} errors={errors} currency={a?.currency} onChange={setFilter} mode="panel" titled /> : null}
      </div>

      <section className={styles.list} aria-labelledby="history-title">
        <HistoryControls
          filter={filter}
          errors={errors}
          currency={a?.currency}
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
