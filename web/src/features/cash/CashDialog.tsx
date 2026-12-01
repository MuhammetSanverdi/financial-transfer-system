import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import {
  postCash,
  queryKeys,
  useCustomerAccounts,
  useInvalidateMoney,
  useMyAccounts,
  type Account,
  type CashMode,
  type CashRequest,
  type TransactionResult,
} from '../../api/queries';
import { maskAccountNumber } from '../../lib/accountNumber';
import { sortAccounts } from '../../lib/accounts';
import { currencyLabels, failureReasonLabels, unknownFailureReasonLabel } from '../../lib/labels';
import { formatMoney, fromCents, parseAmount, toCents } from '../../lib/money';
import { CopyButton } from '../../ui/CopyButton';
import { Dialog } from '../../ui/Dialog';
import { Field } from '../../ui/Field';
import { Money } from '../../ui/Money';
import { Select } from '../../ui/Select';
import { dialogErrorKind, errorField, fieldErrors } from '../transfer/transferErrors';
import { ConfirmTransferDialog } from '../transfer/ConfirmTransferDialog';
import { DESCRIPTION_MAX, sourceOptions } from '../transfer/sourceAccounts';
import { useMoneyIntent } from '../transfer/useMoneyIntent';
import { emptyScope, ScopePicker, type Scope } from '../reports/ScopePicker';
import { Segmented } from '../../ui/Segmented';
import styles from './CashDialog.module.css';

const MODES = [
  { value: 'deposit', label: 'Para yatır' },
  { value: 'withdrawal', label: 'Para çek' },
] as const;

const text: Record<CashMode, { confirm: string; done: string; failed: string; row: string }> = {
  deposit: { confirm: 'Para yatırmayı onaylayın', done: 'Para yatırıldı', failed: 'Para yatırma gerçekleşmedi', row: 'Yatırılan hesap' },
  withdrawal: { confirm: 'Para çekmeyi onaylayın', done: 'Para çekildi', failed: 'Para çekme gerçekleşmedi', row: 'Çekilen hesap' },
};

type Errors = Partial<Record<'account' | 'amount' | 'description' | 'form', string>>;

// What an entry point preselects, e.g. the account page's "Para çek".
export type CashPreset = { accountId?: string; mode?: CashMode };

type Props = {
  open: boolean;
  onClose: () => void;
  // Admin picks a customer first; a customer picks among their own active accounts.
  variant: 'admin' | 'customer';
  // A new object per opening; applied once, unless an unknown outcome is pending.
  preset?: CashPreset | null;
};

// The server balance after a recorded outcome, tied to the request it belongs to.
type BalanceAfter = { request: CashRequest; balance: number };

/**
 * Cash desk: (customer →) active account → amount, then the shared confirm step and result.
 * Stays mounted while closed so an intent with an unknown outcome keeps its key.
 */
export function CashDialog({ open, onClose, variant, preset = null }: Props) {
  const isAdmin = variant === 'admin';
  const [mode, setMode] = useState<CashMode>('deposit');
  const [scope, setScope] = useState<Scope>(emptyScope);
  const [amountText, setAmountText] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  // The account as confirmed: the confirm step must not vanish if it is passivated during a retry.
  const [chosen, setChosen] = useState<Account | null>(null);
  const [balanceAfter, setBalanceAfter] = useState<BalanceAfter | null>(null);
  const customerId = scope.customer?.id ?? '';
  const customerAccounts = useCustomerAccounts(isAdmin ? customerId : '');
  const myAccounts = useMyAccounts(!isAdmin);
  const accounts = isAdmin ? customerAccounts : myAccounts;
  const accountsKey = isAdmin ? [...queryKeys.customer(customerId), 'accounts'] : queryKeys.myAccounts;
  const queryClient = useQueryClient();
  const invalidate = useInvalidateMoney();

  // The result shows the refetched balance only, never one computed on the client.
  async function recorded(request: CashRequest) {
    await invalidate();
    const state = queryClient.getQueryState<Account[]>(accountsKey);
    if (!state || state.status !== 'success' || state.isInvalidated) return;
    const after = state.data?.find((a) => a.id === request.accountId);
    if (after) setBalanceAfter({ request, balance: after.balance });
  }

  const intent = useMoneyIntent<CashRequest, TransactionResult>(postCash, {
    onRecorded: (request) => void recorded(request),
    onUncertain: invalidate,
    onError: (error) => {
      // 400/404 come back to the form; lost responses, 409 and 429 stay in the confirm dialog.
      if (dialogErrorKind(error) !== null) return;
      const next: Errors = {};
      for (const [key, message] of Object.entries(fieldErrors(error))) {
        const field = errorField(key);
        if (field === 'amount' || field === 'description') next[field] = message;
      }
      if (Object.keys(next).length === 0) next.form = error.status === 404 ? 'Hesap bulunamadı.' : 'İşlem gönderilemedi.';
      setErrors(next);
    },
  });

  // Applied while rendering, so the first frame already shows the preselection.
  const [appliedPreset, setAppliedPreset] = useState<CashPreset | null>(null);
  if (preset !== appliedPreset) {
    setAppliedPreset(preset);
    // A pending unknown outcome keeps its form: reopening must resend that body under its key.
    if (preset && !intent.uncertain) {
      if (preset.mode) setMode(preset.mode);
      if (preset.accountId) setScope({ customer: null, accountId: preset.accountId });
      setErrors({});
    }
  }

  const active = sortAccounts((accounts.data ?? []).filter((a) => a.status === 'Active'));
  const hasOwner = !isAdmin || scope.customer !== null;
  let accountPlaceholder = 'Önce müşteri seçin';
  if (hasOwner) accountPlaceholder = accounts.isPending ? 'Hesaplar yükleniyor…' : active.length === 0 ? 'Aktif hesap yok' : 'Hesap seçin';
  // A customer with a single active account gets it preselected.
  const accountId = scope.accountId || (!isAdmin && active.length === 1 ? active[0].id : '');
  const account = active.find((a) => a.id === accountId);

  function edited(field?: keyof Errors) {
    intent.reset();
    setErrors((e) => (field ? { ...e, [field]: undefined, form: undefined } : {}));
  }

  function submit() {
    const next: Errors = {};
    if (!account) next.account = 'Hesap seçin.';
    const amount = parseAmount(amountText);
    if (!amount.ok) next.amount = amount.message;
    setErrors(next);
    if (!account || !amount.ok) return;
    setChosen(account);
    intent.open({ mode, accountId: account.id, amount: amount.value, description: description.trim() || null });
  }

  function close() {
    intent.reset();
    setErrors({});
    onClose();
  }

  // The back button leaves the page under the dialog: close it like "Vazgeç" would.
  const left = useEffectEvent(() => {
    if (!open || intent.state === 'sending') return;
    if (intent.state === 'error') intent.cancel();
    close();
  });
  useEffect(() => {
    window.addEventListener('popstate', left);
    return () => window.removeEventListener('popstate', left);
  }, []);

  const request = intent.request;
  const result = intent.result;
  const confirmOpen = intent.state === 'confirming' || intent.state === 'sending' || (intent.state === 'error' && intent.error !== null && dialogErrorKind(intent.error) !== null);
  const resultOpen = (intent.state === 'succeeded' || intent.state === 'failed') && result !== null && request !== null;
  const newBalance = balanceAfter && balanceAfter.request === request ? balanceAfter.balance : null;

  return (
    <>
      <Dialog
        open={open && !confirmOpen && !resultOpen}
        title="Para yatır / çek"
        initialFocus="content"
        confirmLabel="Devam et"
        onConfirm={submit}
        onClose={close}
      >
        <form
          className={styles.form}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {intent.uncertain ? (
            <p role="status" className={styles.note}>
              Son işlemin sonucu bilinmiyor. Tekrar göndermeden önce {isAdmin ? 'işlem listesini' : 'hesap hareketlerini'} kontrol edin.
            </p>
          ) : null}
          <Segmented
            label="İşlem türü"
            value={mode}
            options={MODES}
            onChange={(m) => {
              setMode(m);
              edited();
            }}
          />
          {isAdmin ? (
            <ScopePicker
              scope={scope}
              requireAccount={false}
              showAccount={false}
              customerPlaceholder="Müşteri seçin"
              onChange={(s) => {
                setScope(s);
                edited('account');
              }}
            />
          ) : null}
          {/* Always shown so the steps are visible; usable once a customer is picked. */}
          {hasOwner && accounts.isError ? (
            <p role="alert" className={styles.formError}>
              Hesaplar yüklenemedi.
            </p>
          ) : (
            <Select
              label="Hesap"
              value={accountId}
              options={sourceOptions(active)}
              placeholder={accountPlaceholder}
              disabled={!hasOwner || accounts.isPending || active.length === 0}
              onChange={(id) => {
                setScope({ ...scope, accountId: id });
                edited('account');
              }}
              error={hasOwner ? errors.account : errors.account && 'Önce müşteri seçin.'}
            />
          )}
          <Field
            label="Tutar"
            value={amountText}
            onChange={(v) => {
              setAmountText(v);
              edited('amount');
            }}
            error={errors.amount}
            inputMode="decimal"
            autoComplete="off"
            suffix={account ? currencyLabels[account.currency] : undefined}
          />
          <Field
            label="Açıklama (isteğe bağlı)"
            value={description}
            onChange={(v) => {
              setDescription(v);
              edited('description');
            }}
            error={errors.description}
            maxLength={DESCRIPTION_MAX}
            hint={`${description.length}/${DESCRIPTION_MAX}`}
            autoComplete="off"
          />
          {errors.form ? (
            <p role="alert" className={styles.formError}>
              {errors.form}
            </p>
          ) : null}
        </form>
      </Dialog>
      {open && confirmOpen && request && chosen ? (
        <ConfirmTransferDialog
          title={text[request.mode].confirm}
          amount={request.amount}
          currency={chosen.currency}
          rows={[
            ...(isAdmin ? [{ label: 'Müşteri', value: scope.customer?.name }] : []),
            { label: text[request.mode].row, value: <span className="num">{`${chosen.name} · ${maskAccountNumber(chosen.accountNumber)}`}</span> },
            ...(request.description ? [{ label: 'Açıklama', value: request.description }] : []),
            {
              label: 'İşlem sonrası bakiye',
              value: (
                <span className="num">
                  {formatMoney(
                    fromCents(toCents(chosen.balance) + (request.mode === 'deposit' ? 1 : -1) * toCents(request.amount)),
                    chosen.currency,
                  )}
                </span>
              ),
            },
          ]}
          state={intent.state}
          error={intent.error}
          onConfirm={intent.confirm}
          onRetry={intent.retry}
          onCancel={intent.cancel}
        />
      ) : null}
      {open && resultOpen ? (
        <Dialog
          open
          role="alertdialog"
          initialFocus="confirm"
          title={intent.state === 'succeeded' ? text[request.mode].done : text[request.mode].failed}
          confirmLabel={intent.state === 'succeeded' ? 'Yeni işlem' : 'Formu düzenle'}
          cancelLabel="Kapat"
          onConfirm={() => {
            if (intent.state === 'succeeded') {
              setAmountText('');
              setDescription('');
            }
            intent.reset();
          }}
          onClose={() => {
            if (intent.state === 'succeeded') {
              setAmountText('');
              setDescription('');
              setScope(emptyScope);
            }
            close();
          }}
        >
          <Money amount={result.amount} currency={result.currency} inline muted={intent.state === 'failed'} />
          {intent.state === 'failed' ? (
            <p className={styles.reason}>
              <span aria-hidden="true">✕ </span>Gerçekleşmedi ·{' '}
              {result.failureReason ? failureReasonLabels[result.failureReason] : unknownFailureReasonLabel}
            </p>
          ) : null}
          {intent.state === 'succeeded' ? (
            <p className={styles.number}>
              <span>Yeni bakiye</span>
              {newBalance !== null && chosen ? <Money amount={newBalance} currency={chosen.currency} inline /> : <span>Güncelleniyor…</span>}
            </p>
          ) : null}
          {intent.state === 'failed' ? <p className={styles.muted}>Deneme işlem geçmişine kaydedildi; bakiye değişmedi.</p> : null}
          <p className={styles.number}>
            <span>İşlem numarası</span>
            <span className="num">{result.transactionNumber}</span>
            <CopyButton text={result.transactionNumber} label="İşlem numarasını kopyala" what="İşlem numarası" />
          </p>
          {intent.replayed ? <p className={styles.muted}>Bu işlem daha önce kaydedilmişti; ikinci kez yapılmadı.</p> : null}
        </Dialog>
      ) : null}
    </>
  );
}
