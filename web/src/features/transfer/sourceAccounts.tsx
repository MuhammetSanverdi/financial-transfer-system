import { Link } from 'react-router';
import { useMyAccounts, type Account } from '../../api/queries';
import { maskAccountNumber } from '../../lib/accountNumber';
import { sortAccounts } from '../../lib/accounts';
import { formatMoney } from '../../lib/money';
import { EmptyState } from '../../ui/EmptyState';
import type { SelectOption } from '../../ui/Select';
import { LoadError, Loading } from '../accounts/states';
import styles from './Transfer.module.css';

// Source account pieces shared by the transfer and batch screens.

export const DESCRIPTION_MAX = 250;

// Only active own accounts can send money.
export function useSourceAccounts() {
  const accounts = useMyAccounts();
  const active = sortAccounts(accounts.data ?? []).filter((a) => a.status === 'Active');
  return { accounts, active };
}

export function sourceOptions(accounts: Account[]): SelectOption[] {
  return accounts.map((a) => ({
    value: a.id,
    label: `${a.name} · ${maskAccountNumber(a.accountNumber)}`,
    meta: formatMoney(a.balance, a.currency),
  }));
}

// `?from=<id>` or the account page's "Para gönder" preselects; a single account is preselected anyway.
export function initialSource(accounts: Account[], from: string | null): string {
  if (from && accounts.some((a) => a.id === from)) return from;
  return accounts.length === 1 ? accounts[0].id : '';
}

type SourceStatesProps = {
  accounts: ReturnType<typeof useMyAccounts>;
  hasActive: boolean;
  // Called as the "Hesaplarım" link is followed, e.g. to close the modal first.
  onLeave?: () => void;
};

export function SourceStates({ accounts, hasActive, onLeave }: SourceStatesProps) {
  if (accounts.isPending) return <Loading />;
  if (accounts.isError) return <LoadError error={accounts.error} onRetry={() => accounts.refetch()} />;
  if (!hasActive)
    return (
      <EmptyState
        title="Gönderebileceğiniz aktif hesap yok."
        description="Para göndermek için aktif bir hesabınız olmalı."
        action={
          <Link to="/hesaplar" onClick={onLeave}>
            Hesaplarım
          </Link>
        }
      />
    );
  return null;
}


// Shown above the form when a background refresh failed; the form (and its intent) stays.
export function RefreshWarning() {
  return (
    <p role="status" className={styles.pageNote}>
      Hesap bilgileri yenilenemedi; bakiyeler güncel olmayabilir.
    </p>
  );
}

// The dialog was closed after a lost response: the transfer may or may not have happened.
export function UncertainNote() {
  return (
    <p role="status" className={styles.pageNote}>
      Son transferin sonucu bilinmiyor. Tekrar göndermeden önce geçmişi kontrol edin.
    </p>
  );
}
