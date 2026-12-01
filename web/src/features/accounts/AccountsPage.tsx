import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useMyAccounts } from '../../api/queries';
import { accountStatusLabels, currencyNames } from '../../lib/labels';
import { Button } from '../../ui/Button';
import { Money } from '../../ui/Money';
import { IconRight } from '../../ui/icons';
import { Panel } from '../../ui/Panel';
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

export function AccountsPage() {
  const accounts = useMyAccounts();
  const [dialogOpen, setDialogOpen] = useState(false);
  const list = accounts.data ?? [];
  const openDialog = () => setDialogOpen(true);

  let body;
  if (accounts.isPending)
    body = (
      <SkeletonRegion>
        <AccountsTable>
          {Array.from({ length: 3 }, (_, i) => (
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
    );
  else if (accounts.isError) body = <LoadError error={accounts.error} onRetry={() => accounts.refetch()} />;
  else if (list.length === 0) body = <NoAccounts onOpen={openDialog} />;
  else
    body = (
      <AccountsTable>
        {list.map((a) => (
          <tr key={a.id} className={`${styles.row} ${stack.row}`}>
            <td className={`${stack.lead} ${stack.tall}`}>
              {/* Stretched over the row by CSS: the whole row opens the account. */}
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
              <Money amount={a.balance} currency={a.currency} className={styles.balance} />
            </td>
            <td className={styles.chevron} aria-hidden="true">
              <IconRight size={16} />
            </td>
          </tr>
        ))}
      </AccountsTable>
    );

  return (
    <div className={page.page}>
      <div className={`${page.head} ${styles.head}`}>
        <div>
          <h1 className={page.title}>Hesaplarım</h1>
          {accounts.isSuccess ? <p className={`${page.sub} num`}>{list.length} hesap</p> : null}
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
      <Panel padded={false}>{body}</Panel>
      <OpenAccountDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </div>
  );
}
