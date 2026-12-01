import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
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
import { lastDays } from '../../lib/dates';
import { currencyNames, type Currency } from '../../lib/labels';
import { formatSigned, fromCents, toCents } from '../../lib/money';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { IconBatch, IconChart, IconPlus, IconRight, IconSend } from '../../ui/icons';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { SkeletonLine } from '../../ui/Skeleton';
import { AccountCard, AccountCards, AddAccountCard } from '../accounts/AccountCard';
import { OpenAccountDialog } from '../accounts/OpenAccountDialog';
import { LoadError, Loading, NoAccounts } from '../accounts/states';
import { DayGroupedList } from '../history/DayGroupedList';
import { useSendMoney } from '../transfer/SendMoney';
import page from '../../app/Page.module.css';
import styles from './OverviewPage.module.css';

const CURRENCY_ORDER: Currency[] = ['TRY', 'USD', 'EUR'];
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
  if (accounts.isPending)
    body = (
      <Panel padded={false}>
        <Loading tiles={3} rows={3} />
      </Panel>
    );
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

function Filled({ accounts, now, onOpenAccount }: { accounts: Account[]; now: Date; onOpenAccount: () => void }) {
  const summary = useSummaryReport(lastDays(now, 30));
  return (
    <>
      <section className={styles.hero} aria-label="Bakiyeler">
        <BalanceHero accounts={accounts} summary={summary} />
        <QuickActions onOpenAccount={onOpenAccount} />
      </section>

      <section aria-labelledby="overview-accounts">
        <div className={styles.sectionHead}>
          <h2 id="overview-accounts" className={styles.sectionTitle}>
            Hesaplarım
          </h2>
          <Link to="/hesaplar" className={styles.link}>
            Tümü <IconRight size={16} />
          </Link>
        </div>
        <AccountCards label="Hesap kartları">
          {[
            ...accounts.map((a) => <AccountCard key={a.id} account={a} />),
            <AddAccountCard key="add" onClick={onOpenAccount} className={styles.addCard} />,
          ]}
        </AccountCards>
      </section>

      <div className={styles.split}>
        <RecentActivity accounts={accounts} />
        <FlowSummary accounts={accounts} summary={summary} />
      </div>
    </>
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
  if (summary.isPending) flow = <SkeletonLine width={220} />;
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
      <p className={`${styles.heroLabel} num`}>Bakiyeler · {accounts.length} hesap</p>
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

function RecentActivity({ accounts }: { accounts: Account[] }) {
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
  if (histories.some((h) => h.isPending)) body = <Loading rows={5} />;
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
      {body}
    </Panel>
  );
}

/** Money in and out per currency over the last 30 days, from the summary report; currencies stay apart. */
function FlowSummary({ accounts, summary }: { accounts: Account[]; summary: UseQueryResult<SummaryReport> }) {
  let body;
  if (summary.isPending) body = <Loading rows={2} />;
  else if (summary.isError)
    body = (
      <div className={styles.flowError}>
        <span>Yüklenemedi.</span>
        <Button onClick={() => summary.refetch()}>Tekrar dene</Button>
      </div>
    );
  else {
    const flows = summary.data.currencies;
    const currencies = CURRENCY_ORDER.filter((c) => accounts.some((a) => a.currency === c) || flows.some((f) => f.currency === c));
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
      {body}
    </Panel>
  );
}
