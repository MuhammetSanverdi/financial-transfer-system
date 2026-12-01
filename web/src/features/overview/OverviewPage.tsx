import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { apiFetch } from '../../api/client';
import {
  queryKeys,
  useMyAccounts,
  useSummaryReport,
  type Account,
  type HistoryItem,
  type HistoryPage,
  type SummaryReport,
} from '../../api/queries';
import { CURRENCY_ORDER, sortAccounts } from '../../lib/accounts';
import { lastDays } from '../../lib/dates';
import { currencyNames, type Currency } from '../../lib/labels';
import { formatSigned, fromCents, toCents } from '../../lib/money';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { IconBatch, IconCash, IconChart, IconLeft, IconPlus, IconRight, IconSend } from '../../ui/icons';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { Bone, SkeletonRegion } from '../../ui/Skeleton';
import { AccountCard, AccountCardSkeleton, AccountCards, AddAccountCard } from '../accounts/AccountCard';
import { OpenAccountDialog } from '../accounts/OpenAccountDialog';
import { LoadError, NoAccounts } from '../accounts/states';
import { DayGroupedList, DayGroupedListSkeleton } from '../history/DayGroupedList';
import { useCashDesk } from '../cash/CashDesk';
import { useSendMoney } from '../transfer/SendMoney';
import page from '../../app/Page.module.css';
import styles from './OverviewPage.module.css';

// Newest rows per account, and how many of the merged list the overview shows.
const PER_ACCOUNT = 5;
const RECENT_COUNT = 8;

type Balance = { currency: Currency; total: number; count: number };

// Summed in cents so 0.1 + 0.2 stays 0.30.
export function balancesByCurrency(accounts: Account[]): Balance[] {
  return CURRENCY_ORDER.flatMap((currency) => {
    const own = accounts.filter((a) => a.currency === currency);
    if (own.length === 0) return [];
    const cents = own.reduce((sum, a) => sum + toCents(a.balance), 0);
    return [{ currency, total: fromCents(cents), count: own.length }];
  });
}

type Recent = { item: HistoryItem; account: Account };

// Newest first across accounts; a transfer between own accounts shows once per side, as each account sees it.
export function mergeRecent(accounts: Account[], pages: (HistoryPage | undefined)[], count = RECENT_COUNT): Recent[] {
  return accounts
    .flatMap((account, i) => (pages[i]?.items ?? []).map((item) => ({ item, account })))
    .sort((a, b) => Date.parse(b.item.createdAt) - Date.parse(a.item.createdAt))
    .slice(0, count);
}

export function OverviewPage() {
  // Fixed for the page's lifetime so the summary query key stays stable.
  const [now] = useState(() => new Date());
  const [dialogOpen, setDialogOpen] = useState(false);
  const accounts = useMyAccounts();
  const list = accounts.data ?? [];
  const openDialog = () => setDialogOpen(true);

  let body;
  if (accounts.isPending) body = <Filled accounts={undefined} now={now} onOpenAccount={openDialog} />;
  else if (accounts.isError)
    body = (
      <Panel>
        <LoadError error={accounts.error} onRetry={() => accounts.refetch()} />
      </Panel>
    );
  else if (list.length === 0)
    body = (
      <Panel>
        <NoAccounts onOpen={openDialog} />
      </Panel>
    );
  else body = <Filled accounts={list} now={now} onOpenAccount={openDialog} />;

  return (
    <div className={page.page}>
      {/* The hero names the page visually; the heading is for navigation and focus. */}
      <h1 className="sr-only">Özet</h1>
      {body}
      <OpenAccountDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </div>
  );
}

// Laid out from the first frame: until the accounts arrive each section shows grey content, sized for
// two accounts in two currencies. The quick actions are the same element throughout, so focus can return to them.
function Filled({ accounts, now, onOpenAccount }: { accounts: Account[] | undefined; now: Date; onOpenAccount: () => void }) {
  const summary = useSummaryReport(lastDays(now, 30));
  return (
    <>
      <section className={styles.hero} aria-label={accounts ? 'Bakiyeler' : undefined}>
        {accounts ? <BalanceHero accounts={accounts} summary={summary} /> : <BalanceHeroSkeleton />}
        <QuickActions onOpenAccount={onOpenAccount} />
      </section>

      <AccountsSection>
        {[
          ...(accounts
            ? sortAccounts(accounts).map((a) => <AccountCard key={a.id} account={a} />)
            : [<AccountCardSkeleton key="a" />, <AccountCardSkeleton key="b" />]),
          <AddAccountCard key="add" onClick={onOpenAccount} />,
        ]}
      </AccountsSection>

      <div className={styles.split}>
        {accounts ? (
          <RecentActivity accounts={accounts} />
        ) : (
          <RecentPanel>
            <DayGroupedListSkeleton rows={RECENT_COUNT} days={2} announce={false} />
          </RecentPanel>
        )}
        {accounts ? (
          <FlowSummary accounts={accounts} summary={summary} />
        ) : (
          <FlowPanel>
            <FlowRowsSkeleton count={2} announce={false} />
          </FlowPanel>
        )}
      </div>
    </>
  );
}

function BalanceHeroSkeleton() {
  return (
    <SkeletonRegion className={styles.balances}>
      <p className={styles.heroLabel}>
        <Bone width={130} height={12} inline />
      </p>
      <div className={styles.heroFigure}>
        <Bone width="min(260px, 80%)" height="0.8em" inline />
      </div>
      <ul className={styles.pills} aria-hidden="true">
        <li className={styles.pill}>
          <Bone width={92} height={13} inline />
        </li>
      </ul>
      <p className={styles.flow}>
        <Bone width="min(300px, 90%)" height={11} inline />
      </p>
    </SkeletonRegion>
  );
}

// Whether a sideways scroller has more to show on either side; rechecked on scroll, resize and new items.
function useRowEdges(itemCount: number) {
  const ref = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ prev: false, next: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const prev = el.scrollLeft > 1;
    const next = el.scrollLeft < el.scrollWidth - el.clientWidth - 1;
    setEdges((e) => (e.prev === prev && e.next === next ? e : { prev, next }));
  }, []);
  useEffect(() => {
    update();
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [update, itemCount]);
  // One visible width per step; snapping lands it on a card.
  const step = (dir: 1 | -1) => ref.current?.scrollBy?.({ left: dir * ref.current.clientWidth });
  return { ref, edges, update, step };
}

function AccountsSection({ children }: { children: ReactNode[] }) {
  const { ref, edges, update, step } = useRowEdges(children.length);
  return (
    <section aria-labelledby="overview-accounts">
      <div className={styles.sectionHead}>
        <h2 id="overview-accounts" className={styles.sectionTitle}>
          Hesaplarım
        </h2>
        <div className={styles.headActions}>
          <div className={styles.arrows}>
            <button type="button" className={styles.arrow} aria-label="Önceki hesaplar" disabled={!edges.prev} onClick={() => step(-1)}>
              <IconLeft size={16} />
            </button>
            <button type="button" className={styles.arrow} aria-label="Sonraki hesaplar" disabled={!edges.next} onClick={() => step(1)}>
              <IconRight size={16} />
            </button>
          </div>
          <Link to="/hesaplar" className={styles.link}>
            Tümü <IconRight size={16} />
          </Link>
        </div>
      </div>
      <AccountCards label="Hesap kartları" ref={ref} onScroll={update}>
        {children}
      </AccountCards>
    </section>
  );
}

function RecentPanel({ children }: { children: ReactNode }) {
  return (
    <Panel
      title="Son hareketler"
      action={
        <Link to="/hesaplar" className={styles.link}>
          Tümünü gör <IconRight size={16} />
        </Link>
      }
      padded={false}
    >
      {children}
    </Panel>
  );
}

function FlowPanel({ children }: { children: ReactNode }) {
  return (
    <Panel
      title="Son 30 gün"
      action={
        <Link to="/raporlar" className={styles.link}>
          Raporlar
        </Link>
      }
      padded={false}
      className={styles.flowPanel}
    >
      {children}
    </Panel>
  );
}

// One grey row per currency, the shape of a loaded flow row.
function FlowRowsSkeleton({ count, announce = true }: { count: number; announce?: boolean }) {
  return (
    <SkeletonRegion label={announce ? undefined : null}>
      <ul className={styles.flows}>
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className={styles.flowRow}>
            <div className={styles.flowHead}>
              <Bone width={32} height={12} inline />
              <Bone width={110} height={12} inline />
            </div>
            <div className={styles.bar} />
            <div className={styles.legend}>
              <Bone width={110} height={11} inline />
              <Bone width={96} height={11} inline />
            </div>
          </li>
        ))}
      </ul>
    </SkeletonRegion>
  );
}

// The customer's main currency: TRY when held, else the first account's.
function mainCurrency(accounts: Account[]): Currency {
  return accounts.some((a) => a.currency === 'TRY') ? 'TRY' : accounts[0].currency;
}

/** Balances per currency (never added together) and the last 30 days' flow of the main currency. */
function BalanceHero({ accounts, summary }: { accounts: Account[]; summary: UseQueryResult<SummaryReport> }) {
  const balances = balancesByCurrency(accounts);
  const main = mainCurrency(accounts);
  const big = balances.find((b) => b.currency === main)!;
  const others = balances.filter((b) => b.currency !== main);

  let flow: ReactNode;
  if (summary.isPending) flow = <Bone width="min(300px, 90%)" height={11} inline />;
  else if (summary.isError)
    flow = (
      <>
        Son 30 gün yüklenemedi.{' '}
        <button type="button" className={styles.inlineRetry} onClick={() => summary.refetch()}>
          Tekrar dene
        </button>
      </>
    );
  else {
    const f = summary.data.currencies.find((c) => c.currency === main);
    flow = (
      <>
        Son 30 gün · <b className={`${styles.flowIn} num`}>{formatSigned(f?.totalIn ?? 0, main, 'Credit')}</b> giren ·{' '}
        <b className="num">{formatSigned(f?.totalOut ?? 0, main, 'Debit')}</b> çıkan
      </>
    );
  }

  return (
    <div className={styles.balances}>
      <p className={`${styles.heroLabel} num`}>Bakiyeler · {accounts.filter((a) => a.status === 'Active').length} aktif hesap</p>
      <Money amount={big.total} currency={main} inline className={styles.heroFigure} />
      {others.length > 0 ? (
        <ul className={styles.pills} aria-label="Diğer para birimleri">
          {others.map((b) => (
            <li key={b.currency} className={styles.pill}>
              <Money amount={b.total} currency={b.currency} inline />
            </li>
          ))}
        </ul>
      ) : null}
      <p className={styles.flow}>{flow}</p>
    </div>
  );
}

/** Round shortcuts under the balances; "Para gönder" is the one saffron action. */
export function QuickActions({ onOpenAccount }: { onOpenAccount: () => void }) {
  const { openSendMoney } = useSendMoney();
  const { openCash } = useCashDesk();
  return (
    <nav className={styles.actions} aria-label="Hızlı işlemler">
      <button
        type="button"
        className={`${styles.action} ${styles.primary}`}
        aria-haspopup="dialog"
        onClick={(e) => openSendMoney({ opener: e.currentTarget })}
      >
        <span className={styles.circle} aria-hidden="true">
          <IconSend size={20} />
        </span>
        Para gönder
      </button>
      <Link to="/toplu-transfer" className={styles.action}>
        <span className={styles.circle} aria-hidden="true">
          <IconBatch size={20} />
        </span>
        Toplu transfer
      </Link>
      <button type="button" className={styles.action} aria-haspopup="dialog" onClick={() => openCash()}>
        <span className={styles.circle} aria-hidden="true">
          <IconCash size={20} />
        </span>
        Yatır / Çek
      </button>
      <button type="button" className={styles.action} aria-haspopup="dialog" onClick={onOpenAccount}>
        <span className={styles.circle} aria-hidden="true">
          <IconPlus size={20} />
        </span>
        Hesap aç
      </button>
      <Link to="/raporlar" className={styles.action}>
        <span className={styles.circle} aria-hidden="true">
          <IconChart size={20} />
        </span>
        Raporlar
      </Link>
    </nav>
  );
}

function RecentActivity({ accounts: all }: { accounts: Account[] }) {
  // Active accounts only: one request per account, and a customer may have many closed ones.
  const accounts = all.filter((a) => a.status === 'Active');
  // Same keys as the account pages' short history, so a transfer's invalidation refreshes these too.
  const histories = useQueries({
    queries: accounts.map((a) => ({
      queryKey: queryKeys.history(a.id, { pageSize: PER_ACCOUNT }),
      queryFn: async ({ signal }: { signal: AbortSignal }) =>
        (await apiFetch<HistoryPage>(`/api/accounts/${a.id}/transactions?PageSize=${PER_ACCOUNT}`, { signal })).data,
    })),
  });
  const failed = histories.find((h) => h.isError);
  const recent = mergeRecent(
    accounts,
    histories.map((h) => h.data),
  );
  const accountOf = new Map(recent.map((r) => [r.item, r.account]));

  let body;
  if (histories.some((h) => h.isPending)) body = <DayGroupedListSkeleton rows={Math.min(RECENT_COUNT, accounts.length * PER_ACCOUNT)} days={2} />;
  else if (failed)
    body = (
      <LoadError
        title="İşlemler yüklenemedi."
        error={failed.error!}
        onRetry={() => histories.filter((h) => h.isError).forEach((h) => void h.refetch())}
      />
    );
  else if (recent.length === 0) body = <EmptyState title="Henüz işlem yok." description="Hesaplarınızda hareket yok." />;
  else
    body = (
      <DayGroupedList
        items={recent.map((r) => r.item)}
        variant="overview"
        accountName={(t) => accountOf.get(t)?.name}
        rowKey={(t) => `${accountOf.get(t)?.id}-${t.transactionId}`}
      />
    );

  return <RecentPanel>{body}</RecentPanel>;
}

// Held currencies, plus any the report has (e.g. a closed account's).
function currenciesOf(accounts: Account[], flows: { currency: Currency }[]): Currency[] {
  return CURRENCY_ORDER.filter((c) => accounts.some((a) => a.currency === c) || flows.some((f) => f.currency === c));
}

/** Money in and out per currency over the last 30 days, from the summary report; currencies stay apart. */
function FlowSummary({ accounts, summary }: { accounts: Account[]; summary: UseQueryResult<SummaryReport> }) {
  let body;
  if (summary.isPending) body = <FlowRowsSkeleton count={currenciesOf(accounts, []).length} />;
  else if (summary.isError)
    body = (
      <div className={styles.flowError}>
        <span>Yüklenemedi.</span>
        <Button onClick={() => summary.refetch()}>Tekrar dene</Button>
      </div>
    );
  else {
    const flows = summary.data.currencies;
    const currencies = currenciesOf(accounts, flows);
    body = (
      <ul className={styles.flows}>
        {currencies.map((c) => {
          const f = flows.find((x) => x.currency === c);
          const inC = toCents(f?.totalIn ?? 0);
          const outC = toCents(f?.totalOut ?? 0);
          const total = inC + outC;
          return (
            <li key={c} className={styles.flowRow}>
              <div className={styles.flowHead}>
                <b>{currencyNames[c]}</b>
                {total === 0 ? (
                  <span>hareket yok</span>
                ) : (
                  <span className="num">
                    net <b>{formatSigned(fromCents(inC - outC), c, inC >= outC ? 'Credit' : 'Debit')}</b>
                  </span>
                )}
              </div>
              <div className={styles.bar} aria-hidden="true">
                {total > 0 ? (
                  <>
                    <i className={styles.barIn} style={{ width: `${(inC / total) * 100}%` }} />
                    <i className={styles.barOut} style={{ width: `${(outC / total) * 100}%` }} />
                  </>
                ) : null}
              </div>
              {total > 0 ? (
                <div className={`${styles.legend} num`}>
                  <span className={styles.flowIn}>{formatSigned(fromCents(inC), c, 'Credit')} giren</span>
                  <span>{formatSigned(fromCents(outC), c, 'Debit')} çıkan</span>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    );
  }

  return <FlowPanel>{body}</FlowPanel>;
}
