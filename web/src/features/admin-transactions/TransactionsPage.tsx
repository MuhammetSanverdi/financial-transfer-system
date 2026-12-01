import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAllTransactions } from '../../api/queries';
import { lastDays } from '../../lib/dates';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { IconCash } from '../../ui/icons';
import { usePhone } from '../../ui/usePhone';
import { CashDialog } from '../cash/CashDialog';
import { Refreshing } from '../../ui/Skeleton';
import { LoadError } from '../accounts/states';
import { DayGroupedList, DayGroupedListSkeleton } from '../history/DayGroupedList';
import { HistoryControls } from '../history/HistoryControls';
import { LoadMore } from '../history/LoadMore';
import { emptyFilter, narrows, readFilter, toApiFilter, writeFilter, type HistoryFilter } from '../history/historyFilter';
import { emptyScope, ScopePicker, type Scope } from '../reports/ScopePicker';
import { AdminTable, AdminTableSkeleton } from './AdminTable';
import { KpiStrip } from './KpiStrip';
import page from '../../app/Page.module.css';
import styles from './AdminTransactions.module.css';

const showDate = (day: string) => day.split('-').reverse().join('.');

/** Admin: all transactions; filters and the customer scope live in the URL. */
export function TransactionsPage() {
  const phone = usePhone();
  const [params, setParams] = useSearchParams();
  const [cashOpen, setCashOpen] = useState(false);
  // Fixed for the page's lifetime so the stats query key stays stable.
  const [now] = useState(() => new Date());
  const filter = readFilter(params);
  const api = toApiFilter(filter);
  const customerId = params.get('customer') ?? '';
  const customerName = params.get('customerName') ?? 'Müşteri';
  const history = useAllTransactions(customerId, api.ok ? api.query : {}, api.ok);

  function write(next: HistoryFilter, customer: Scope['customer']) {
    const query = writeFilter(next);
    if (customer) {
      query.set('customer', customer.id);
      query.set('customerName', customer.name);
    }
    setParams(query);
  }
  const scope: Scope = customerId ? { customer: { id: customerId, name: customerName }, accountId: '' } : emptyScope;
  // Filters go first; the customer scope only once no filter is left ("Kapsamı temizle" drops it explicitly).
  const clear = () => write(emptyFilter, narrows(filter) ? scope.customer : null);

  // The figures follow the list's date range (the stats report needs both ends), else the last 30 days.
  const ranged = api.ok && filter.from !== '' && filter.to !== '';
  const statsRange = ranged ? { from: filter.from, to: filter.to } : lastDays(now, 30);
  const rangeLabel = ranged ? `${showDate(filter.from)} – ${showDate(filter.to)}` : 'Son 30 gün';

  const items = history.data?.pages.flatMap((p) => p.items) ?? [];
  const grouped = filter.sort === 'CreatedAt';

  let body;
  if (!api.ok)
    body = <EmptyState title="Filtreleri düzeltin." description="İşaretli alanlar geçersiz; liste bu yüzden yüklenmedi." />;
  else if (history.isPending)
    body = phone ? <DayGroupedListSkeleton grouped={grouped} /> : <AdminTableSkeleton grouped={grouped} />;
  else if (history.isError)
    body = <LoadError title="İşlemler yüklenemedi." error={history.error} onRetry={() => history.refetch()} />;
  else if (items.length === 0)
    body =
      narrows(filter) || customerId ? (
        <EmptyState title="Bu filtrelerle işlem yok" action={<Button onClick={clear}>Filtreleri temizle</Button>} />
      ) : (
        <EmptyState title="Henüz işlem yok." />
      );
  else
    body = (
      <Refreshing active={history.isPlaceholderData} resultKey={JSON.stringify([customerId, api.ok ? api.query : {}])}>
        {phone ? (
          <DayGroupedList items={items} variant="admin" grouped={grouped} />
        ) : (
          <div className={styles.scroll}>
            <AdminTable items={items} grouped={grouped} sortedBy={filter.sort} dir={filter.dir} />
          </div>
        )}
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
    <div className={page.page}>
      <div className={`${page.head} ${styles.head}`}>
        <div>
          <h1 className={page.title}>İşlemler</h1>
          <p className={page.sub}>{customerId ? `${customerName} · tüm hesapları` : 'Tüm müşteriler'}</p>
        </div>
        <Button variant="primary" size="lg" onClick={() => setCashOpen(true)}>
          <IconCash />
          Para yatır / çek
        </Button>
      </div>
      <KpiStrip range={statsRange} customerId={customerId} rangeLabel={rangeLabel} />
      <section className={styles.list} aria-label="Tüm işlemler">
        <div className={styles.scope}>
          <ScopePicker scope={scope} requireAccount={false} showAccount={false} onChange={(s) => write(filter, s.customer)} />
        </div>
        <HistoryControls
          filter={filter}
          errors={api.ok ? {} : api.errors}
          onChange={(next) => write(next, scope.customer)}
          onClear={clear}
        />
        {body}
      </section>
      <CashDialog variant="admin" open={cashOpen}onClose={() => setCashOpen(false)} />
    </div>
  );
}
