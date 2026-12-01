import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '../../api/errors';
import { useCustomer, type Account } from '../../api/queries';
import { BackLink } from '../../app/BackLink';
import { NotFound } from '../../app/NotFound';
import { maskAccountNumber } from '../../lib/accountNumber';
import { sortAccounts } from '../../lib/accounts';
import { formatDay } from '../../lib/dates';
import { accountStatusLabels } from '../../lib/labels';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { IconPause, IconResume } from '../../ui/icons';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { AccountNumber } from '../accounts/AccountNumber';
import { OpenAccountDialog } from '../accounts/OpenAccountDialog';
import { Bone, SkeletonRegion } from '../../ui/Skeleton';
import { LoadError } from '../accounts/states';
import { AccountStatusDialog } from './AccountStatusDialog';
import { CustomerFormDialog } from './CustomerFormDialog';
import page from '../../app/Page.module.css';
import stack from '../../ui/StackedRows.module.css';
import styles from './AdminCustomers.module.css';

export function CustomerDetailPage() {
  const { id = '' } = useParams();
  const customer = useCustomer(id);
  const [editing, setEditing] = useState(false);
  const [opening, setOpening] = useState(false);
  const [statusFor, setStatusFor] = useState<Account | null>(null);

  if (customer.error instanceof ApiError && customer.error.status === 404) return <NotFound />;

  const c = customer.data;
  if (!c && customer.isError) {
    return (
      <div className={page.page}>
        <div className={page.head}>
          <h1 className={page.title}>Müşteri detayı</h1>
        </div>
        <Panel>
          <LoadError error={customer.error} onRetry={() => customer.refetch()} />
        </Panel>
      </div>
    );
  }
  if (!c) return <CustomerDetailSkeleton />;

  return (
    <div className={page.page}>
      <div className={`${page.head} ${styles.head}`}>
        <div>
          <BackLink to="/yonetim/musteriler" label="Müşteriler" />
          <h1 className={page.title}>
            {c.firstName} {c.lastName}
          </h1>
        </div>
      </div>
      <Panel
        title="İletişim"
        action={
          <Button onClick={() => setEditing(true)}>
            Düzenle
          </Button>
        }
      >
        <dl className={styles.info}>
          <div>
            <dt>E-posta</dt>
            <dd>{c.email}</dd>
          </div>
          <div>
            <dt>Telefon</dt>
            <dd className="num">{c.phoneNumber}</dd>
          </div>
          <div>
            <dt>Kimlik numarası</dt>
            <dd className="num">{c.identityNumber}</dd>
          </div>
          <div>
            <dt>Kayıt tarihi</dt>
            <dd className="num">{formatDay(c.createdAt)}</dd>
          </div>
        </dl>
      </Panel>
      <Panel
        title="Hesaplar"
        padded={false}
        action={
          <Button variant="primary" onClick={() => setOpening(true)}>
            Hesap aç
          </Button>
        }
      >
        {c.accounts.length === 0 ? (
          <EmptyState title="Bu müşterinin hesabı yok." description="Hesap aç ile para birimini seçerek başlayın." />
        ) : (
          <div className={styles.scroll}>
            {/* On a phone each account is a stacked row with its status action at full width. */}
            <table className={`${styles.table} ${stack.stacked}`}>
              <thead>
                <tr>
                  <th scope="col">Hesap</th>
                  <th scope="col">Durum</th>
                  <th scope="col" className={styles.right}>
                    Bakiye
                  </th>
                  <th scope="col" className={styles.right}>
                    İşlem
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortAccounts(c.accounts).map((a) => (
                  <tr key={a.id} className={stack.row}>
                    <td className={`${stack.lead} ${stack.tall}`}>
                      <Link to={`/hesaplar/${a.id}`} className={styles.name}>
                        {a.name}
                      </Link>
                      <div>
                        <AccountNumber accountNumber={a.accountNumber} accountName={a.name} />
                      </div>
                    </td>
                    <td className={`${styles.muted} ${stack.subEnd}`}>{accountStatusLabels[a.status]}</td>
                    <td className={`${styles.right} ${stack.end}`}>
                      <Money amount={a.balance} currency={a.currency} />
                    </td>
                    <td className={`${styles.right} ${styles.action} ${stack.full}`}>
                      <Button
                        variant={a.status === 'Active' ? 'danger' : 'positive'}
                        aria-label={`${a.status === 'Active' ? 'Pasif yap' : 'Aktif yap'}, ${maskAccountNumber(a.accountNumber)}`}
                        onClick={() => setStatusFor(a)}
                      >
                        {a.status === 'Active' ? <IconPause /> : <IconResume />}
                        {a.status === 'Active' ? 'Pasif yap' : 'Aktif yap'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <CustomerFormDialog open={editing} customer={c} onClose={() => setEditing(false)} />
      <OpenAccountDialog open={opening} customerId={c.id} onClose={() => setOpening(false)} />
      <AccountStatusDialog account={statusFor} onClose={() => setStatusFor(null)} />
    </div>
  );
}

const INFO_LABELS = ['E-posta', 'Telefon', 'Kimlik numarası', 'Kayıt tarihi'];

// The loaded page's head, panels and table head, with grey values; its actions wait disabled.
function CustomerDetailSkeleton() {
  return (
    <SkeletonRegion className={page.page}>
      <div className={`${page.head} ${styles.head}`}>
        <div>
          <BackLink to="/yonetim/musteriler" label="Müşteriler" />
          <h1 className={page.title}>
            <span className="sr-only">Müşteri detayı</span>
            <Bone width={200} height="0.8em" inline />
          </h1>
        </div>
      </div>
      <Panel title="İletişim" action={<Button disabled>Düzenle</Button>}>
        <dl className={styles.info}>
          {INFO_LABELS.map((label) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <Bone width={140} height={13} inline />
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel
        title="Hesaplar"
        padded={false}
        action={
          <Button variant="primary" disabled>
            Hesap aç
          </Button>
        }
      >
        <div className={styles.scroll}>
          <table className={`${styles.table} ${stack.stacked}`}>
            <thead>
              <tr>
                <th scope="col">Hesap</th>
                <th scope="col">Durum</th>
                <th scope="col" className={styles.right}>
                  Bakiye
                </th>
                <th scope="col" className={styles.right}>
                  İşlem
                </th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 2 }, (_, i) => (
                <tr key={i} className={stack.row}>
                  <td className={`${stack.lead} ${stack.tall}`}>
                    <Bone width={110} height={14} inline />
                    <div>
                      <Bone width={90} height={12} inline />
                    </div>
                  </td>
                  <td className={stack.subEnd}>
                    <Bone width={36} height={12} inline />
                  </td>
                  <td className={`${styles.right} ${stack.end}`}>
                    <Bone width={96} height={14} inline />
                  </td>
                  <td className={`${styles.right} ${styles.action} ${stack.full}`}>
                    <Bone width={84} height={36} radius="var(--radius-control)" inline />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </SkeletonRegion>
  );
}
