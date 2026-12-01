import { useEffect, useState } from 'react';
import { useCustomerAccounts, useCustomerSearch, useMyAccounts, type Account } from '../../api/queries';
import { currencyNames } from '../../lib/labels';
import { maskAccountNumber } from '../../lib/accountNumber';
import { useSession } from '../../app/useSession';
import { Field } from '../../ui/Field';
import { Select, type SelectOption } from '../../ui/Select';
import styles from './Reports.module.css';

export type Scope = { customer: { id: string; name: string } | null; accountId: string };
export const emptyScope: Scope = { customer: null, accountId: '' };

type Props = {
  scope: Scope;
  onChange: (scope: Scope) => void;
  // The statement needs one account; other reports may cover all.
  requireAccount: boolean;
  // Admin only: false stops at the customer (no account select).
  showAccount?: boolean;
  // Admin only: the empty customer choice; "Tüm sistem" for reports, a prompt where one customer is required.
  customerPlaceholder?: string;
};

const ALL = '';

function accountOptions(accounts: Account[], allLabel: string | null): SelectOption[] {
  const options = accounts.map((a) => ({
    value: a.id,
    label: `${a.name} · ${currencyNames[a.currency]}`,
    meta: maskAccountNumber(a.accountNumber),
  }));
  return allLabel ? [{ value: ALL, label: allLabel }, ...options] : options;
}

function useDebounced(value: string, ms: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function ScopePicker(props: Props) {
  const { user } = useSession();
  return user?.role === 'Admin' ? <AdminPicker {...props} /> : <CustomerPicker {...props} />;
}

function CustomerPicker({ scope, onChange, requireAccount }: Props) {
  const accounts = useMyAccounts();
  const list = accounts.data ?? [];
  if (list.length < 2 && !requireAccount) return null;
  const options = accountOptions(list, requireAccount ? null : 'Tüm hesaplarım');
  const value = scope.accountId || (requireAccount ? (list[0]?.id ?? '') : ALL);
  return (
    <div className={styles.scope}>
      <Select label="Hesap" value={value} options={options} onChange={(id) => onChange({ ...scope, accountId: id })} />
    </div>
  );
}

function AdminPicker({ scope, onChange, requireAccount, showAccount = true, customerPlaceholder = 'Tüm sistem' }: Props) {
  const [search, setSearch] = useState('');
  const customers = useCustomerSearch(useDebounced(search.trim(), 300));
  const accounts = useCustomerAccounts(scope.customer?.id ?? '');

  const found: SelectOption[] = (customers.data?.items ?? []).map((c) => ({ value: c.id, label: c.fullName, meta: c.email }));
  const selected = scope.customer;
  const options = selected && !found.some((o) => o.value === selected.id) ? [{ value: selected.id, label: selected.name }, ...found] : found;

  function pickCustomer(id: string) {
    const item = customers.data?.items.find((c) => c.id === id);
    if (item) onChange({ customer: { id: item.id, name: item.fullName }, accountId: '' });
  }

  return (
    <div className={styles.scope}>
      <Field label="Müşteri ara" value={search} onChange={setSearch} autoComplete="off" placeholder="Ad, e-posta veya kimlik no" />
      <Select
        label="Müşteri"
        value={selected?.id ?? ''}
        options={options}
        placeholder={customers.isError ? 'Müşteriler yüklenemedi' : customerPlaceholder}
        onChange={pickCustomer}
      />
      {selected && showAccount ? (
        <Select
          label="Hesap"
          value={scope.accountId}
          options={accountOptions(accounts.data ?? [], requireAccount ? null : 'Tüm hesapları')}
          placeholder={requireAccount ? 'Hesap seçin' : undefined}
          onChange={(id) => onChange({ ...scope, accountId: id })}
        />
      ) : null}
      {selected ? (
        <button type="button" className={styles.clear} onClick={() => onChange(emptyScope)}>
          Kapsamı temizle
        </button>
      ) : null}
    </div>
  );
}
