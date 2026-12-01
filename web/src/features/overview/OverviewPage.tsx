import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useMyAccounts, useRecentTransactions, useSummaryReport, type Account } from '../../api/queries';
import { lastDays } from '../../lib/dates';
import { currencyNames, type Currency } from '../../lib/labels';
import { formatSigned, fromCents, toCents } from '../../lib/money';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { IconRight } from '../../ui/icons';
import { SkeletonLine } from '../../ui/Skeleton';
import { AccountNumber } from '../accounts/AccountNumber';
import { OpenAccountDialog } from '../accounts/OpenAccountDialog';
import { RecentTable } from '../history/HistoryTable';
import { TransferModal, useSendMoney } from '../transfer/TransferModal';
import { LoadError, Loading, NoAccounts } from '../accounts/states';
import page from '../../app/Page.module.css';
import styles from './OverviewPage.module.css';

const CURRENCY_ORDER: Currency[] = ['TRY', 'USD', 'EUR'];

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

// TRY when the customer holds it, else the first account's currency.
function mainAccount(accounts: Account[]): Account | undefined {
  return accounts.find((a) => a.currency === 'TRY') ?? accounts[0];
}

export function OverviewPage() {
  // Fixed for the page's lifetime so the summary query key stays stable.
  const [now] = useState(() => new Date());
  const [dialogOpen, setDialogOpen] = useState(false);
  const send = useSendMoney();
  const sendRef = useRef<HTMLButtonElement>(null);
  const accounts = useMyAccounts();
  const list = accounts.data ?? [];
  const hasAccounts = list.length > 0;
  const openDialog = () => setDialogOpen(true);

  let body;
  if (accounts.isPending) body = <Loading tiles={3} rows={3} />;
  else if (accounts.isError) body = <LoadError error={accounts.error} onRetry={() => accounts.refetch()} />;
  else if (!hasAccounts) body = <NoAccounts onOpen={openDialog} />;

  return (
    <div className={page.page}>
      <div className={`${page.head} ${styles.head}`}>
        <div>
          <h1 className={page.title}>Özet</h1>
          {accounts.isSuccess ? (
            <p className={`${page.sub} num`}>
              Son 30 gün · {list.length} hesap
            </p>
          ) : null}
        </div>
        {hasAccounts ? (
          <div className={styles.actions}>
            <Button onClick={openDialog}>Hesap aç</Button>
            <Button ref={sendRef} variant="primary" aria-haspopup="dialog" onClick={send.show}>
              Para gönder
            </Button>
          </div>
        ) : null}
      </div>
      {body ? <Panel padded={!accounts.isPending}>{body}</Panel> : <Filled accounts={list} now={now} />}
      <OpenAccountDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
      <TransferModal send={send} returnFocus={sendRef} />
    </div>
  );
}

function Filled({ accounts, now }: { accounts: Account[]; now: Date }) {
  const main = mainAccount(accounts);
  if (!main) return null;
  return (
    <>
      <Stats accounts={accounts} mainCurrency={main.currency} now={now} />
      <div className={styles.columns}>
        <Panel title="Hesaplarım" action={<Link to="/hesaplar" className={styles.link}>Tümü</Link>} padded={false}>
          <ul className={styles.accounts}>
            {accounts.map((a) => (
              <li key={a.id} className={styles.account}>
                <div className={styles.accountText}>
                  {/* Stretched over the row by CSS: the whole row opens the account. */}
                  <Link to={`/hesaplar/${a.id}`} className={`${styles.strong} ${styles.rowLink}`}>
                    {a.name}
                  </Link>
                  <div className={styles.accountNumber}>
                    <AccountNumber accountNumber={a.accountNumber} accountName={a.name} />
                  </div>
                </div>
                <Money amount={a.balance} currency={a.currency} className={styles.amount} />
                <span className={styles.chevron} aria-hidden="true">
                  <IconRight size={16} />
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <RecentTransactions account={main} />
      </div>
    </>
  );
}

type StatsProps = { accounts: Account[]; mainCurrency: Currency; now: Date };

function Stats({ accounts, mainCurrency, now }: StatsProps) {
  const summary = useSummaryReport(lastDays(now, 30));
  const balances = balancesByCurrency(accounts);
  const flows = summary.data?.currencies ?? [];

  // Currencies are never added together: the main one is the big figure, others get their own small line.
  function flowStat(label: string, pick: 'totalIn' | 'totalOut') {
    const direction = pick === 'totalIn' ? 'Credit' : 'Debit';
    let value;
    if (summary.isPending) value = <SkeletonLine width={140} />;
    else if (summary.isError)
      value = (
        <>
          <span className={styles.statSub}>Yüklenemedi.</span>
          <Button onClick={() => summary.refetch()}>Tekrar dene</Button>
        </>
      );
    else {
      const main = flows.find((f) => f.currency === mainCurrency)?.[pick] ?? 0;
      const others = flows.filter((f) => f.currency !== mainCurrency && f[pick] !== 0);
      value = (
        <>
          <Money
            amount={main}
            currency={mainCurrency}
            direction={main === 0 ? undefined : direction}
            ink
            className={`${styles.statValue} ${styles.flowValue}`}
          />
          {others.map((f) => (
            <span key={f.currency} className={`${styles.statSub} num`}>
              {formatSigned(f[pick], f.currency, direction)}
            </span>
          ))}
        </>
      );
    }
    return (
      <div className={styles.stat}>
        <div className={styles.statLabel}>{label}</div>
        {value}
      </div>
    );
  }

  return (
    <section className={styles.stats} aria-label="Göstergeler">
      {balances.map((b) => (
        <div key={b.currency} className={`${styles.stat} ${styles.wide}`}>
          <div className={styles.statLabel}>{currencyNames[b.currency]} bakiye</div>
          <Money amount={b.total} currency={b.currency} className={styles.statValue} />
          <div className={styles.statSub}>{b.count} hesap</div>
        </div>
      ))}
      {flowStat('Son 30 gün giren', 'totalIn')}
      {flowStat('Son 30 gün çıkan', 'totalOut')}
    </section>
  );
}

function RecentTransactions({ account }: { account: Account }) {
  const history = useRecentTransactions(account.id);
  const items = history.data?.items ?? [];

  let body;
  if (history.isPending) body = <Loading rows={5} />;
  else if (history.isError)
    body = <LoadError title="İşlemler yüklenemedi." error={history.error} onRetry={() => history.refetch()} />;
  else if (items.length === 0) body = <EmptyState title="Henüz işlem yok." description={`${account.name} hesabında hareket yok.`} />;
  else
    body = (
      <div className={styles.scroll}>
        <RecentTable items={items} />
      </div>
    );

  return (
    <Panel
      title="Son işlemler"
      action={
        <Link to={`/hesaplar/${account.id}`} className={styles.link}>
          Tüm geçmiş
        </Link>
      }
      padded={false}
    >
      {body}
    </Panel>
  );
}
