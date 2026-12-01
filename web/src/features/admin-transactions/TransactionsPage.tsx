import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAllTransactions } from '../../api/queries';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Panel } from '../../ui/Panel';
import { CashDialog } from '../admin-cash/CashDialog';
import { LoadError, Loading } from '../accounts/states';
import { HistoryFilters } from '../history/HistoryFilters';
import { HistoryTable } from '../history/HistoryTable';
import { LoadMore } from '../history/LoadMore';
import { emptyFilter, narrows, readFilter, toApiFilter, writeFilter, type HistoryFilter } from '../history/historyFilter';
import { emptyScope, ScopePicker, type Scope } from '../reports/ScopePicker';
import page from '../../app/Page.module.css';
import styles from './AdminTransactions.module.css';

/** Admin: all transactions; filters and the customer scope live in the URL. */
export function TransactionsPage() {
  const [params, setParams] = useSearchParams();
  const [cashOpen, setCashOpen] = useState(false);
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

  const items = history.data?.pages.flatMap((p) => p.items) ?? [];

  let body;
  if (!api.ok)
    body = <EmptyState title="Filtreleri düzeltin." description="İşaretli alanlar geçersiz; liste bu yüzden yüklenmedi." />;
  else if (history.isPending) body = <Loading />;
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
      <>
        <div className={styles.scroll}>
          <HistoryTable items={items} sort={filter} admin />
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
    <div className={page.page}>
      <div className={`${page.head} ${styles.head}`}>
        <div>
          <h1 className={page.title}>İşlemler</h1>
          <p className={page.sub}>Sistemdeki tüm işlemler.</p>
        </div>
        <Button variant="primary" onClick={() => setCashOpen(true)}>
          Para yatır / çek
        </Button>
      </div>
      <Panel title="Tüm işlemler" padded={false}>
        <div className={styles.scope}>
          <ScopePicker scope={scope} requireAccount={false} showAccount={false} onChange={(s) => write(filter, s.customer)} />
        </div>
        <HistoryFilters filter={filter} errors={api.ok ? {} : api.errors} onChange={(next) => write(next, scope.customer)} />
        {body}
      </Panel>
      <CashDialog open={cashOpen} onClose={() => setCashOpen(false)} />
    </div>
  );
}
