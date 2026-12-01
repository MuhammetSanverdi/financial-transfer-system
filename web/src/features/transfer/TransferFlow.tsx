import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { ApiError } from '../../api/errors';
import { useAccountLookup, type Account, type AccountLookup } from '../../api/queries';
import { groupAccountNumber, isValidAccountNumber, maskAccountNumber } from '../../lib/accountNumber';
import { formatDateTime } from '../../lib/dates';
import { currencyLabels, currencyNames, failureReasonLabels, unknownFailureReasonLabel } from '../../lib/labels';
import { fromCents, parseAmount, toCents } from '../../lib/money';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { IconCheck } from '../../ui/icons';
import { Money } from '../../ui/Money';
import { StepModal } from '../../ui/StepModal';
import { FOCUSABLE } from '../../ui/modal';
import { Panel } from '../../ui/Panel';
import { Select } from '../../ui/Select';
import { CONFIRM_DESCRIPTION, ConfirmSummary, ConfirmTransferDialog, confirmStep, type SummaryRow } from './ConfirmTransferDialog';
import { DESCRIPTION_MAX, initialSource, RefreshWarning, sourceOptions, UncertainNote } from './sourceAccounts';
import { TransferResult } from './TransferResult';
import type { TransferErrors, TransferIntent } from './useTransferIntent';
import styles from './Transfer.module.css';

type Props = {
  // Active own accounts; the caller gates on the accounts data being there.
  accounts: Account[];
  initialSourceId: string | null;
  intent: TransferIntent;
  // A background refetch failed; the flow (and its intent) stays.
  refreshFailed?: boolean;
  // Rendered as the steps of a modal (form → confirm → result) instead of a page form with a confirm dialog.
  modal?: { onClose: () => void; returnFocus: RefObject<HTMLElement | null> };
};

type Step = 'form' | 'confirm' | 'succeeded' | 'failed';

const stepTitles: Record<Step, string> = {
  form: 'Para gönder',
  confirm: 'Transferi onaylayın',
  succeeded: 'Transfer gönderildi',
  failed: 'Transfer gerçekleşmedi',
};

const OVERDRAFT_WARNING = 'Bakiyeniz bu tutar için yetersiz; işlem gerçekleşmeyebilir.';

// Warn only: the server decides and records a failed attempt.
function exceedsBalance(account: Account | undefined, amount: number | null): boolean {
  return account !== undefined && amount !== null && toCents(amount) > toCents(account.balance);
}

/** The transfer form, its confirmation and outcome; used by the /transfer page and the "Para gönder" modal. */
export function TransferFlow({ accounts, initialSourceId, intent, refreshFailed = false, modal }: Props) {
  const [sourceId, setSourceId] = useState(() => initialSource(accounts, initialSourceId));
  const [target, setTarget] = useState('');
  const [amountText, setAmountText] = useState('');
  const [description, setDescription] = useState('');
  const [lookupNumber, setLookupNumber] = useState<string | null>(null);
  const lookup = useAccountLookup(lookupNumber);
  const { errors, setErrors } = intent;
  const titleId = useId();
  const leadId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);

  const source = accounts.find((a) => a.id === sourceId);
  const typedAmount = parseAmount(amountText);
  const overdraftTyped = exceedsBalance(source, typedAmount.ok ? typedAmount.value : null);
  const request = intent.request;
  const sent = request ? accounts.find((a) => a.id === request.sourceAccountId) : undefined;
  const confirm = confirmStep(intent.state, intent.error);
  const result = intent.result;
  let step: Step = 'form';
  if (intent.state === 'succeeded' && result) step = 'succeeded';
  else if (intent.state === 'failed' && result) step = 'failed';
  else if (confirm && request && sent) step = 'confirm';

  // A new modal step is announced by moving focus: its heading, or "Vazgeç" on the money confirmation.
  const inModal = modal !== undefined;
  const shownStep = useRef(step);
  useEffect(() => {
    if (!inModal || shownStep.current === step) return;
    shownStep.current = step;
    const to = step === 'confirm' ? bodyRef.current?.querySelector<HTMLElement>('[data-step-focus]') : document.getElementById(titleId);
    to?.focus();
  }, [inModal, step, titleId]);

  // Any edit is a new intent. A failed outcome already dropped its key; keep its reason on screen while editing.
  function edited(field: keyof TransferErrors) {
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
    const next: TransferErrors = {};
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

  const holder = lookup.data?.accountNumber === request?.targetAccountNumber ? lookup.data?.maskedHolderName : undefined;
  const overdraftSent = request !== null && exceedsBalance(sent, request.amount);
  const partyRows: SummaryRow[] =
    request && sent
      ? [
          { label: 'Gönderen', value: <span className="num">{`${sent.name} · ${maskAccountNumber(sent.accountNumber)}`}</span> },
          {
            label: 'Alıcı',
            value: <span className="num">{[holder, maskAccountNumber(request.targetAccountNumber)].filter(Boolean).join(' · ')}</span>,
          },
          ...(request.description ? [{ label: 'Açıklama', value: request.description }] : []),
        ]
      : [];
  const rows: SummaryRow[] =
    request && sent
      ? [
          ...partyRows,
          { label: 'Masraf', value: <Money amount={0} currency={sent.currency} inline /> },
          {
            label: 'İşlem sonrası bakiye',
            value: (
              <span className={overdraftSent ? styles.danger : undefined}>
                <Money amount={fromCents(toCents(sent.balance) - toCents(request.amount))} currency={sent.currency} inline />
              </span>
            ),
          },
        ]
      : [];
  const confirmWarning = overdraftSent ? OVERDRAFT_WARNING : undefined;

  const form = (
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
      <div className={styles.targetField}>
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
          suffix={source ? currencyLabels[source.currency] : undefined}
        />
        <div aria-live="polite" className={styles.preview}>
          {overdraftTyped && !errors.amount ? <p className={styles.warn}>{OVERDRAFT_WARNING}</p> : null}
        </div>
      </div>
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
  );

  const finishedAt = result ? formatDateTime(result.completedAt ?? result.createdAt, { zone: true }) : '';
  let balanceText: ReactNode = refreshFailed ? 'Alınamadı' : 'Güncelleniyor…';
  if (intent.newBalance !== null && sent) balanceText = <Money amount={intent.newBalance} currency={sent.currency} inline />;
  // The receipt: who, from where, the new balance (success only) and when.
  const receipt = (succeeded: boolean): SummaryRow[] => [
    ...partyRows,
    ...(succeeded ? [{ label: 'Yeni bakiye', value: balanceText }] : []),
    { label: 'Tarih', value: <span className="num">{finishedAt}</span> },
  ];
  const failure =
    intent.state === 'failed' && result
      ? {
          amount: result.amount,
          currency: result.currency,
          reason: result.failureReason ? failureReasonLabels[result.failureReason] : unknownFailureReasonLabel,
          replayed: intent.replayed,
          note: 'Deneme işlem geçmişinize kaydedildi; bakiyeniz değişmedi.',
          transactionNumber: result.transactionNumber,
          historyHref: `/islemler/${encodeURIComponent(result.transactionNumber)}`,
          rows: receipt(false),
        }
      : null;
  const success =
    intent.state === 'succeeded' && result
      ? {
          amount: result.amount,
          currency: result.currency,
          replayed: intent.replayed,
          transactionNumber: result.transactionNumber,
          historyHref: `/islemler/${encodeURIComponent(result.transactionNumber)}`,
          rows: receipt(true),
        }
      : null;

  if (modal) {
    return (
      <StepModal
        title={stepTitles[step]}
        titleId={titleId}
        busy={intent.state === 'sending'}
        onClose={modal.onClose}
        returnFocus={modal.returnFocus}
        initialFocus={() => bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE)}
      >
        <div ref={bodyRef} className={styles.steps}>
          {step === 'form' ? (
            <>
              {refreshFailed ? <RefreshWarning /> : null}
              {intent.uncertain ? <UncertainNote /> : null}
              {form}
            </>
          ) : null}
          {step === 'confirm' && request && sent && confirm ? (
            <div>
              <p id={leadId} className={styles.lead}>
                {CONFIRM_DESCRIPTION}
              </p>
              <ConfirmSummary
                amount={request.amount}
                currency={sent.currency}
                rows={rows}
                warning={confirmWarning}
                error={intent.error}
                showError={confirm.errorKind !== null}
              />
              <div className={styles.stepActions}>
                <Button
                  size="lg"
                  className={styles.stepCancel}
                  data-step-focus=""
                  aria-describedby={`${titleId} ${leadId}`}
                  disabled={confirm.busy}
                  onClick={intent.cancel}
                >
                  Vazgeç
                </Button>
                <Button
                  size="lg"
                  variant="primary"
                  className={styles.stepConfirm}
                  busy={confirm.busy}
                  onClick={confirm.errorKind ? intent.retry : intent.confirm}
                >
                  {confirm.confirmLabel}
                </Button>
              </div>
            </div>
          ) : null}
          {step === 'succeeded' && success ? (
            <TransferResult bare outcome="succeeded" heading={stepTitles.succeeded} {...success} onClose={modal.onClose} />
          ) : null}
          {step === 'failed' && failure ? (
            <TransferResult
              bare
              outcome="failed"
              heading={stepTitles.failed}
              {...failure}
              onNew={() => intent.reset()}
              newLabel="Düzenle"
              onClose={modal.onClose}
            />
          ) : null}
        </div>
      </StepModal>
    );
  }

  if (success) {
    return (
      <>
        {refreshFailed ? <RefreshWarning /> : null}
        <TransferResult
          outcome="succeeded"
          heading={stepTitles.succeeded}
          {...success}
          onNew={startOver}
          newLabel="Yeni transfer"
          className={styles.formPanel}
        />
      </>
    );
  }

  return (
    <>
      {refreshFailed ? <RefreshWarning /> : null}
      {intent.uncertain ? <UncertainNote /> : null}
      {failure ? <TransferResult outcome="failed" heading={stepTitles.failed} {...failure} className={styles.formPanel} /> : null}
      <Panel className={styles.formPanel}>{form}</Panel>
      {request && sent ? (
        <ConfirmTransferDialog
          title={stepTitles.confirm}
          amount={request.amount}
          currency={sent.currency}
          rows={rows}
          warning={confirmWarning}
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

/** The recipient as a confirmed row (masked holder, currency, status); mismatches warn but do not block (the server decides). */
function TargetPreview({ lookup, lookupNumber, target, source }: PreviewProps) {
  const warnings: string[] = [];
  if (source && target === source.accountNumber) warnings.push('Gönderen hesapla aynı hesap.');

  let found: AccountLookup | null = null;
  let searching = false;
  if (lookupNumber && lookupNumber === target) {
    if (lookup.isFetching && !lookup.data) searching = true;
    else if (lookup.data) {
      const t = lookup.data;
      found = t;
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
      {searching ? <p className={styles.searching}>Hesap aranıyor…</p> : null}
      {found ? (
        <p className={`${styles.recipient} num`}>
          <span className={styles.recipientIcon}>
            <IconCheck />
          </span>
          <span>
            {found.maskedHolderName} · {currencyNames[found.currency]} hesabı
          </span>
          <span className={styles.recipientStatus}>{found.isActive ? 'aktif' : 'pasif'}</span>
        </p>
      ) : null}
      {warnings.map((w) => (
        <p key={w} className={styles.warn}>
          {w}
        </p>
      ))}
    </div>
  );
}
