import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CUSTOMER_PAGE_SIZE, useCustomers } from '../../api/queries';
import { formatDay } from '../../lib/dates';
import { Button } from '../../ui/Button';
import { openRowLink } from '../../ui/rowLink';
import { EmptyState } from '../../ui/EmptyState';
import { Field } from '../../ui/Field';
import { Panel } from '../../ui/Panel';
import { Bone, Refreshing, SkeletonRegion } from '../../ui/Skeleton';
import { LoadError } from '../accounts/states';
import { CustomerFormDialog } from './CustomerFormDialog';
import page from '../../app/Page.module.css';
import stack from '../../ui/StackedRows.module.css';
import styles from './AdminCustomers.module.css';

const DEBOUNCE_MS = 300;

// Same head for the skeleton rows and the real ones.
function CustomersTable({ children }: { children: ReactNode }) {
  return (
    <div className={styles.scroll}>
      <table className={`${styles.table} ${styles.fixed} ${stack.stacked}`}>
        <thead>
          <tr>
            <th scope="col">Müşteri</th>
            <th scope="col">E-posta</th>
            <th scope="col">Telefon</th>
            <th scope="col" className={styles.right}>
              Hesap
            </th>
            <th scope="col">Kayıt</th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function CustomersPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const pageNumber = Math.max(1, Math.floor(Number(params.get('page'))) || 1);
  const [input, setInput] = useState(q);
  const [creating, setCreating] = useState(false);
  const customers = useCustomers(q, pageNumber);

  // Back or the menu link changed `q`: show it, so the debounce below does not write the old text back.
  const [syncedQ, setSyncedQ] = useState(q);
  if (q !== syncedQ) {
    setSyncedQ(q);
    if (input.trim() !== q) setInput(q);
  }

  // The URL follows the input after a pause, and a new search always starts on page 1.
  useEffect(() => {
    const next = input.trim();
    if (next === q) return;
    const timer = setTimeout(() => {
      setParams(next ? { q: next } : {}, { replace: true });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input, q, setParams]);

  const goToPage = (n: number) => {
    const next = new URLSearchParams(params);
    if (n <= 1) next.delete('page');
    else next.set('page', String(n));
    setParams(next);
  };

  const data = customers.data;
  const total = data?.totalCount ?? 0;
  const from = (pageNumber - 1) * CUSTOMER_PAGE_SIZE + 1;
  const to = Math.min(pageNumber * CUSTOMER_PAGE_SIZE, total);
  // The empty state carries the only "Yeni müşteri" button then.
  const noCustomers = customers.isSuccess && total === 0 && !q;

  let body;
  if (customers.isPending)
    body = (
      <SkeletonRegion>
        <CustomersTable>
          {Array.from({ length: 8 }, (_, i) => (
            <tr key={i} className={stack.row}>
              <td className={stack.lead}>
                <Bone width={130} height={14} inline />
              </td>
              <td className={stack.sub}>
                <Bone width={170} height={12} inline />
              </td>
              <td className={stack.full}>
                <Bone width={100} height={12} inline />
              </td>
              <td className={`${styles.right} ${stack.end}`}>
                <Bone width={16} height={12} inline />
              </td>
              <td className={stack.subEnd}>
                <Bone width={72} height={12} inline />
              </td>
            </tr>
          ))}
        </CustomersTable>
      </SkeletonRegion>
    );
  else if (customers.isError) body = <LoadError title="Müşteriler yüklenemedi." error={customers.error} onRetry={() => customers.refetch()} />;
  else if (total === 0)
    body = q ? (
      <EmptyState title="Aramayla eşleşen müşteri yok." description="Ad, e-posta veya kimlik numarasının başını yazın." />
    ) : (
      <EmptyState title="Henüz müşteri yok." action={<Button variant="primary" onClick={() => setCreating(true)}>Yeni müşteri</Button>} />
    );
  else if (data && data.items.length === 0)
    body = <EmptyState title="Bu sayfada kayıt yok." action={<Button onClick={() => goToPage(1)}>İlk sayfaya dön</Button>} />;
  else
    body = (
      <Refreshing active={customers.isPlaceholderData} resultKey={`${q}|${pageNumber}`}>
        <CustomersTable>
          {data?.items.map((c) => (
            <tr key={c.id} className={`${styles.linkRow} ${stack.row}`} onClick={openRowLink}>
              <td className={stack.lead}>
                {/* The whole row opens the customer (openRowLink). */}
                <Link to={`/yonetim/musteriler/${c.id}`} className={styles.name}>
                  {c.fullName}
                </Link>
              </td>
              <td className={`${styles.muted} ${styles.wrap} ${stack.sub}`}>{c.email}</td>
              <td className={`${styles.muted} ${stack.full} num`}>{c.phoneNumber}</td>
              <td className={`${styles.right} ${stack.end} num`}>
                {c.accountCount}
                <span className={styles.phoneOnly}> hesap</span>
              </td>
              <td className={`${styles.muted} ${stack.subEnd} num`}>{formatDay(c.createdAt)}</td>
            </tr>
          ))}
        </CustomersTable>
        <div className={styles.foot}>
          <span className="num" aria-live="polite">
            {from}–{to} / {total}
          </span>
          <div className={styles.pager}>
            <Button disabled={pageNumber <= 1} onClick={() => goToPage(pageNumber - 1)}>
              Önceki
            </Button>
            <Button disabled={to >= total} onClick={() => goToPage(pageNumber + 1)}>
              Sonraki
            </Button>
          </div>
        </div>
      </Refreshing>
    );

  return (
    <div className={page.page}>
      <div className={`${page.head} ${styles.head}`}>
        <div>
          <h1 className={page.title}>Müşteriler</h1>
          {customers.isSuccess ? <p className={`${page.sub} num`}>{total} müşteri</p> : null}
          {customers.isPending ? (
            <p className={page.sub}>
              <Bone width={72} height={11} inline />
            </p>
          ) : null}
        </div>
        {noCustomers ? null : (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Yeni müşteri
          </Button>
        )}
      </div>
      <Panel padded={false}>
        <div className={styles.search}>
          <Field label="Müşteri ara" type="search" value={input} onChange={setInput} placeholder="Ad, e-posta veya kimlik no" autoComplete="off" />
        </div>
        {body}
      </Panel>
      <CustomerFormDialog open={creating} onClose={() => setCreating(false)} onCreated={(c) => void navigate(`/yonetim/musteriler/${c.id}`)} />
    </div>
  );
}
