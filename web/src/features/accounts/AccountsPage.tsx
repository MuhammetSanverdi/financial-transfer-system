import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useMyAccounts, type Account } from '../../api/queries';
import { sortAccounts } from '../../lib/accounts';
import { accountStatusLabels, currencyNames } from '../../lib/labels';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Money } from '../../ui/Money';
import { IconChevron, IconRight } from '../../ui/icons';
import { Panel } from '../../ui/Panel';
import { openRowLink } from '../../ui/rowLink';
import { Bone, SkeletonRegion } from '../../ui/Skeleton';
import { LoadError, NoAccounts } from './states';
import { AccountNumber } from './AccountNumber';
import { OpenAccountDialog } from './OpenAccountDialog';
import page from '../../app/Page.module.css';
import stack from '../../ui/StackedRows.module.css';
import styles from './AccountsPage.module.css';

// Same head and cells for the skeleton rows and the real ones.
function AccountsTable({ children }: { children: ReactNode }) {
  return (
    <div className={styles.scroll}>
      <table className={`${styles.table} ${stack.stacked}`}>
        <thead>
          <tr>
            <th scope="col">Hesap</th>
            <th scope="col">Durum</th>
            <th scope="col" className={styles.right}>
              Bakiye
            </th>
            <td className={styles.chevron} aria-hidden="true" />
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function AccountRow({ account: a }: { account: Account }) {
  const passive = a.status !== 'Active';
  return (
    <tr className={[styles.row, stack.row, passive ? styles.passive : ''].filter(Boolean).join(' ')} onClick={openRowLink}>
      <td className={`${stack.lead} ${stack.tall}`}>
        {/* The whole row opens the account (openRowLink). */}
        <Link to={`/hesaplar/${a.id}`} className={styles.name}>
          {a.name}
        </Link>
        <div className={styles.subline}>
          <span>{currencyNames[a.currency]} ·</span>
          <AccountNumber accountNumber={a.accountNumber} accountName={a.name} />
        </div>
      </td>
      <td className={`${styles.muted} ${stack.subEnd}`}>{accountStatusLabels[a.status]}</td>
      <td className={`${styles.right} ${stack.end}`}>
        <Money amount={a.balance} currency={a.currency} muted={passive} className={styles.balance} />
      </td>
      <td className={styles.chevron} aria-hidden="true">
        <IconRight size={16} />
      </td>
    </tr>
  );
}

// Above this many, the passive accounts start folded away.
const PASSIVE_OPEN_MAX = 3;

function Sections({ accounts }: { accounts: Account[] }) {
  const sorted = sortAccounts(accounts);
  const active = sorted.filter((a) => a.status === 'Active');
  const passive = sorted.filter((a) => a.status !== 'Active');
  return (
    <>
      <Panel title={`Aktif hesaplar (${active.length})`} padded={false}>
        {active.length > 0 ? (
          <AccountsTable>
            {active.map((a) => (
              <AccountRow key={a.id} account={a} />
            ))}
          </AccountsTable>
        ) : (
          <EmptyState title="Aktif hesabınız yok." description="Pasif hesaplarınız aşağıda; yeni bir hesap açabilirsiniz." />
        )}
      </Panel>
      {passive.length > 0 ? (
        <details className={styles.fold} open={passive.length <= PASSIVE_OPEN_MAX}>
          <summary className={styles.foldHead}>
            <span>Pasif hesaplar ({passive.length})</span>
            <span className={styles.foldIcon}>
              <IconChevron size={16} />
            </span>
          </summary>
          <AccountsTable>
            {passive.map((a) => (
              <AccountRow key={a.id} account={a} />
            ))}
          </AccountsTable>
        </details>
      ) : null}
    </>
  );
}

function countText(accounts: Account[]): string {
  const active = accounts.filter((a) => a.status === 'Active').length;
  const passive = accounts.length - active;
  return passive > 0 ? `${active} aktif · ${passive} pasif hesap` : `${active} aktif hesap`;
}

export function AccountsPage() {
  const accounts = useMyAccounts();
  const [dialogOpen, setDialogOpen] = useState(false);
  const list = accounts.data ?? [];
  const openDialog = () => setDialogOpen(true);

  let body;
  if (accounts.isPending)
    body = (
      <Panel title="Aktif hesaplar" padded={false}>
        <SkeletonRegion>
          <AccountsTable>
            {Array.from({ length: 2 }, (_, i) => (
              <tr key={i} className={stack.row}>
                <td className={`${stack.lead} ${stack.tall}`}>
                  <Bone width={120} height={15} inline />
                  <div className={styles.subline}>
                    <Bone width={150} height={12} inline />
                  </div>
                </td>
                <td className={stack.subEnd}>
                  <Bone width={36} height={12} inline />
                </td>
                <td className={`${styles.right} ${stack.end}`}>
                  <Bone width={96} height={15} inline />
                </td>
                <td className={styles.chevron} aria-hidden="true" />
              </tr>
            ))}
          </AccountsTable>
        </SkeletonRegion>
      </Panel>
    );
  else if (accounts.isError)
    body = (
      <Panel padded={false}>
        <LoadError error={accounts.error} onRetry={() => accounts.refetch()} />
      </Panel>
    );
  else if (list.length === 0)
    body = (
      <Panel padded={false}>
        <NoAccounts onOpen={openDialog} />
      </Panel>
    );
  else body = <Sections accounts={list} />;

  return (
    <div className={page.page}>
      <div className={`${page.head} ${styles.head}`}>
        <div>
          <h1 className={page.title}>Hesaplarım</h1>
          {accounts.isSuccess ? <p className={`${page.sub} num`}>{countText(list)}</p> : null}
          {accounts.isPending ? (
            <p className={page.sub}>
              <Bone width={56} height={11} inline />
            </p>
          ) : null}
        </div>
        {/* Held (disabled) while loading so the header does not grow when it appears. */}
        {list.length > 0 || accounts.isPending ? (
          <Button variant="primary" onClick={openDialog} disabled={accounts.isPending}>
            Hesap aç
          </Button>
        ) : null}
      </div>
      {body}
      <OpenAccountDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </div>
  );
}
