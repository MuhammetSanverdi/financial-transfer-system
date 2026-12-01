import { useState } from 'react';
import { useCustomerAccounts, useCustomerSearch, useMyAccounts, type Account } from '../../api/queries';
import { sortAccounts } from '../../lib/accounts';
import { accountStatusLabels, currencyNames } from '../../lib/labels';
import { maskAccountNumber } from '../../lib/accountNumber';
import { useSession } from '../../app/useSession';
import { Combobox } from '../../ui/Combobox';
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

// Active accounts first (see sortAccounts); a passive one says so in its label.
function accountOptions(accounts: Account[], allLabel: string | null): SelectOption[] {
  const options = sortAccounts(accounts).map((a) => ({
    value: a.id,
    label: `${a.name} · ${currencyNames[a.currency]}${a.status === 'Active' ? '' : ` · ${accountStatusLabels[a.status]}`}`,
    meta: maskAccountNumber(a.accountNumber),
  }));
  return allLabel ? [{ value: ALL, label: allLabel }, ...options] : options;
}

export function ScopePicker(props: Props) {
  const { user } = useSession();
  return user?.role === 'Admin' ? <AdminPicker {...props} /> : <CustomerPicker {...props} />;
}

function CustomerPicker({ scope, onChange, requireAccount }: Props) {
  const accounts = useMyAccounts();
  const list = accounts.data ?? [];
  // Held while loading: most customers have more than one account, so the select usually stays.
  if (accounts.isPending)
    return (
      <div className={styles.scope}>
        <Select label="Hesap" value="" options={[]} placeholder="Hesaplar yükleniyor…" disabled onChange={() => {}} />
      </div>
    );
  if (list.length < 2 && !requireAccount) return null;
  const options = accountOptions(list, requireAccount ? null : 'Tüm hesaplarım');
  const value = scope.accountId || (requireAccount ? (sortAccounts(list)[0]?.id ?? '') : ALL);
  return (
    <div className={styles.scope}>
      <Select label="Hesap" value={value} options={options} onChange={(id) => onChange({ ...scope, accountId: id })} />
    </div>
  );
}

function AdminPicker({ scope, onChange, requireAccount, showAccount = true, customerPlaceholder = 'Tüm sistem' }: Props) {
  const [search, setSearch] = useState('');
  const customers = useCustomerSearch(search);
  const accounts = useCustomerAccounts(scope.customer?.id ?? '');
  const selected = scope.customer;
  const found: SelectOption[] = (customers.data?.items ?? []).map((c) => ({ value: c.id, label: c.fullName, meta: c.email }));

  return (
    <div className={styles.scope}>
      <Combobox
        label="Müşteri"
        placeholder={customerPlaceholder}
        selected={selected ? { value: selected.id, label: selected.name } : null}
        options={found}
        loading={customers.isPending}
        loadError={customers.isError ? 'Müşteriler yüklenemedi' : null}
        onSearch={setSearch}
        onSelect={(o) => onChange({ customer: { id: o.value, name: o.label }, accountId: '' })}
        onClear={() => onChange(emptyScope)}
        clearLabel="Müşteriyi temizle"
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
    </div>
  );
}
