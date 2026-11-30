import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { ApiError } from '../../api/errors';
import {
  postTransfer,
  useAccountLookup,
  useInvalidateMoney,
  type Account,
  type TransactionResult,
  type TransferRequest,
} from '../../api/queries';
import { groupAccountNumber, isValidAccountNumber, maskAccountNumber } from '../../lib/accountNumber';
import { currencyLabels, currencyNames, failureReasonLabels, unknownFailureReasonLabel } from '../../lib/labels';
import { formatMoney, fromCents, parseAmount, toCents } from '../../lib/money';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { Panel } from '../../ui/Panel';
import { Select } from '../../ui/Select';
import { ConfirmTransferDialog } from './ConfirmTransferDialog';
import {
  DESCRIPTION_MAX,
  initialSource,
  RefreshWarning,
  SourceStates,
  sourceOptions,
  UncertainNote,
  useSourceAccounts,
} from './sourceAccounts';
import { dialogErrorKind, errorField, fieldErrors, formErrorMessage, isRecipientNotFound } from './transferErrors';
import { TransferResult } from './TransferResult';
import { useMoneyIntent } from './useMoneyIntent';
import page from '../../app/Page.module.css';
import styles from './Transfer.module.css';

type Errors = Partial<Record<'source' | 'target' | 'amount' | 'description' | 'form', string>>;

export function TransferPage() {
  const { accounts, active } = useSourceAccounts();
  const [params] = useSearchParams();

  return (
    <div className={page.page}>
      <div className={page.head}>
        <h1 className={page.title}>Transfer</h1>
        <p className={page.sub}>Kendi hesabınızdan başka bir hesaba, aynı para biriminde.</p>
      </div>
      {/* Gated on data, not on status: a failed background refetch keeps the data, and must not
          unmount the form together with an intent whose outcome may still be unknown. */}
      {accounts.data !== undefined && active.length > 0 ? (
        <>
          {accounts.isError ? <RefreshWarning /> : null}
          <TransferForm accounts={active} initialSourceId={params.get('from')} />
        </>
      ) : (
        <Panel className={styles.formPanel}>
          <SourceStates accounts={accounts} hasActive={active.length > 0} />
        </Panel>
      )}
    </div>
  );
}

function TransferForm({ accounts, initialSourceId }: { accounts: Account[]; initialSourceId: string | null }) {
  const [sourceId, setSourceId] = useState(() => initialSource(accounts, initialSourceId));
  const [target, setTarget] = useState('');
  const [amountText, setAmountText] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [lookupNumber, setLookupNumber] = useState<string | null>(null);
  const lookup = useAccountLookup(lookupNumber);
  const invalidate = useInvalidateMoney();
  const intent = useMoneyIntent<TransferRequest, TransactionResult>(postTransfer, {
    onRecorded: invalidate,
    onUncertain: invalidate,
    onError: (error) => {
      // 400/404 come back to the form; lost responses, 409 and 429 stay in the dialog.
      if (dialogErrorKind(error) !== null) return;
      const next: Errors = {};
      for (const [key, message] of Object.entries(fieldErrors(error))) {
        const field = errorField(key);
        if (field === 'source' || field === 'target' || field === 'amount' || field === 'description') next[field] = message;
      }
      if (isRecipientNotFound(error)) next.target = 'Alıcı hesap bulunamadı.';
      // Nothing landed under a field: say so above the button instead of failing silently.
      if (Object.keys(next).length === 0) next.form = formErrorMessage(error);
      setErrors(next);
    },
  });

  const source = accounts.find((a) => a.id === sourceId);

  // Any edit is a new intent. A failed outcome already dropped its key; keep its reason on screen while editing.
  function edited(field: keyof Errors) {
    if (intent.state !== 'failed') intent.reset();
    setErrors((e) => ({ ...e, [field]: undefined, form: undefined }));
  }

  function changeTarget(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 16);
    setTarget(digits);
    edited('target');
    // A complete number is looked up right away, without waiting for blur.
    setLookupNumber(isValidAccountNumber(digits) ? digits : null);
  }

  function blurTarget() {
    if (target.length === 0) return;
    if (isValidAccountNumber(target)) setLookupNumber(target);
    else setErrors((e) => ({ ...e, target: 'Geçerli bir hesap numarası girin.' }));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (!source) next.source = 'Gönderen hesabı seçin.';
    if (!isValidAccountNumber(target))
      next.target = target.length === 0 ? 'Alıcı hesap numarasını girin.' : 'Geçerli bir hesap numarası girin.';
    const amount = parseAmount(amountText);
    if (!amount.ok) next.amount = amount.message;
    setErrors(next);
    if (!source || !amount.ok || Object.keys(next).length > 0) return;
    intent.open({
      sourceAccountId: source.id,
      targetAccountNumber: target,
      amount: amount.value,
      description: description.trim() || null,
    });
  }

  function startOver() {
    setTarget('');
    setAmountText('');
    setDescription('');
    setErrors({});
    setLookupNumber(null);
    intent.reset();
  }

  if (intent.state === 'succeeded' && intent.result) {
    const r = intent.result;
    return (
      <TransferResult
        outcome="succeeded"
        heading="Transfer gönderildi"
        amount={r.amount}
        currency={r.currency}
        replayed={intent.replayed}
        transactionNumber={r.transactionNumber}
        historyHref={`/islemler/${encodeURIComponent(r.transactionNumber)}`}
        onNew={startOver}
        newLabel="Yeni transfer"
      />
    );
  }

  const request = intent.request;
  const holder = lookup.data?.accountNumber === request?.targetAccountNumber ? lookup.data?.maskedHolderName : undefined;

  return (
    <>
      {intent.uncertain ? <UncertainNote /> : null}
      {intent.state === 'failed' && intent.result ? (
        <TransferResult
          outcome="failed"
          heading="Transfer gerçekleşmedi"
          amount={intent.result.amount}
          currency={intent.result.currency}
          reason={intent.result.failureReason ? failureReasonLabels[intent.result.failureReason] : unknownFailureReasonLabel}
          replayed={intent.replayed}
          note="Deneme işlem geçmişinize kaydedildi; bakiyeniz değişmedi."
          historyHref={`/islemler/${encodeURIComponent(intent.result.transactionNumber)}`}
        />
      ) : null}
      <Panel className={styles.formPanel}>
        <form className={styles.form} onSubmit={submit} noValidate>
          <Select
            label="Gönderen hesap"
            value={sourceId}
            onChange={(v) => {
              setSourceId(v);
              edited('source');
            }}
            options={sourceOptions(accounts)}
            placeholder="Hesap seçin"
            error={errors.source}
          />
          <div className={styles.targetField}>
            <Field
              label="Alıcı hesap numarası"
              value={groupAccountNumber(target)}
              onChange={changeTarget}
              onBlur={blurTarget}
              error={errors.target}
              inputMode="numeric"
              autoComplete="off"
              maxLength={19}
              placeholder="#### #### #### ####"
            />
            <TargetPreview lookup={lookup} lookupNumber={lookupNumber} target={target} source={source} />
          </div>
          <Field
            label="Tutar"
            size="lg"
            value={amountText}
            onChange={(v) => {
              setAmountText(v);
              edited('amount');
            }}
            error={errors.amount}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            suffix={source ? currencyLabels[source.currency] : undefined}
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
          <div className={styles.formActions}>
            <Button type="submit" variant="primary" size="lg">
              Devam et
            </Button>
          </div>
        </form>
      </Panel>
      {request && source ? (
        <ConfirmTransferDialog
          title="Transferi onaylayın"
          amount={request.amount}
          currency={source.currency}
          rows={[
            { label: 'Gönderen', value: <span className="num">{`${source.name} · ${maskAccountNumber(source.accountNumber)}`}</span> },
            {
              label: 'Alıcı',
              value: <span className="num">{[holder, maskAccountNumber(request.targetAccountNumber)].filter(Boolean).join(' · ')}</span>,
            },
            ...(request.description ? [{ label: 'Açıklama', value: request.description }] : []),
            { label: 'Masraf', value: <span className="num">{formatMoney(0, source.currency)}</span> },
            {
              label: 'İşlem sonrası bakiye',
              value: (
                <span className="num">
                  {formatMoney(fromCents(toCents(source.balance) - toCents(request.amount)), source.currency)}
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
    </>
  );
}

type PreviewProps = {
  lookup: ReturnType<typeof useAccountLookup>;
  lookupNumber: string | null;
  target: string;
  source: Account | undefined;
};

/** Masked holder, currency and status of the target; mismatches warn but do not block (the server decides). */
function TargetPreview({ lookup, lookupNumber, target, source }: PreviewProps) {
  const warnings: string[] = [];
  if (source && target === source.accountNumber) warnings.push('Gönderen hesapla aynı hesap.');

  let info: string | null = null;
  if (lookupNumber && lookupNumber === target) {
    if (lookup.isFetching && !lookup.data) info = 'Hesap aranıyor…';
    else if (lookup.data) {
      const t = lookup.data;
      info = `${t.maskedHolderName} · ${currencyNames[t.currency]} · ${t.isActive ? 'aktif' : 'pasif'}`;
      if (!t.isActive) warnings.push('Alıcı hesap pasif; transfer gerçekleşmeyebilir.');
      if (source && t.currency !== source.currency)
        warnings.push(
          `Para birimi farklı: alıcı ${currencyNames[t.currency]}, gönderen ${currencyNames[source.currency]}. Transfer gerçekleşmeyebilir.`,
        );
    } else if (lookup.error instanceof ApiError) {
      if (lookup.error.status === 404) warnings.push('Bu numarayla bir hesap bulunamadı.');
      else if (lookup.error.status === 429) warnings.push('Çok sık sorguladınız; biraz sonra tekrar deneyin.');
      else warnings.push('Alıcı bilgisi alınamadı.');
    }
  }

  return (
    <div aria-live="polite" className={styles.preview}>
      {info ? <p className={`${styles.lookup} num`}>{info}</p> : null}
      {warnings.map((w) => (
        <p key={w} className={styles.warn}>
          {w}
        </p>
      ))}
    </div>
  );
}
