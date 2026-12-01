import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { ApiError } from '../../api/errors';
import { useAccountLookup, type Account, type AccountLookup } from '../../api/queries';
import { sortAccounts } from '../../lib/accounts';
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
import { Select } from '../../ui/Select';
import { CONFIRM_DESCRIPTION, ConfirmSummary, confirmStep, type SummaryRow } from './ConfirmTransferDialog';
import { DESCRIPTION_MAX, initialSource, RefreshWarning, sourceOptions, UncertainNote } from './sourceAccounts';
import { TransferResult } from './TransferResult';
import type { TransferErrors, TransferIntent } from './useTransferIntent';
import styles from './Transfer.module.css';

/** The form's values; held by SendMoneyProvider so they outlive the modal. */
export type TransferDraft = {
  // null until chosen or sent: the preselection (`initialSourceId`, a single account) applies.
  sourceId: string | null;
  target: string;
  amountText: string;
  description: string;
};

export const emptyDraft: TransferDraft = { sourceId: null, target: '', amountText: '', description: '' };

type Props = {
  // Active own accounts; the caller gates on the accounts data being there.
  accounts: Account[];
  initialSourceId: string | null;
  intent: TransferIntent;
  draft: TransferDraft;
  setDraft: (update: (draft: TransferDraft) => TransferDraft) => void;
  // A background refetch failed; the flow (and its intent) stays.
  refreshFailed?: boolean;
  // Accounts still loading: the form is shown disabled, so the modal keeps its size when they arrive.
  loading?: boolean;
  onClose: () => void;
  // The control that opened the modal; focus returns there.
  returnFocus: RefObject<HTMLElement | null>;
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

/** The "Para gönder" modal's steps: form → confirm → outcome. */
export function TransferFlow({ accounts, initialSourceId, intent, draft, setDraft, refreshFailed = false, loading = false, onClose, returnFocus }: Props) {
  const { target, amountText, description } = draft;
  const sourceId = draft.sourceId ?? initialSource(accounts, initialSourceId);
  const set = (field: keyof TransferDraft, value: string) => setDraft((d) => ({ ...d, [field]: value }));
  // A restored draft looks its recipient up again.
  const [lookupNumber, setLookupNumber] = useState<string | null>(() => (isValidAccountNumber(target) ? target : null));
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

  // Opened while the accounts loaded, focus started on the close button; move it into the form once it is usable.
  const wasLoading = useRef(loading);
  useEffect(() => {
    if (!wasLoading.current || loading) return;
    wasLoading.current = false;
    const body = bodyRef.current;
    if (body && !body.contains(document.activeElement)) body.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  }, [loading]);

  // A new step is announced by moving focus: its heading, or "Vazgeç" on the money confirmation.
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    const to = step === 'confirm' ? bodyRef.current?.querySelector<HTMLElement>('[data-step-focus]') : document.getElementById(titleId);
    to?.focus();
  }, [step, titleId]);

  // Any edit is a new intent. A failed outcome already dropped its key; keep its reason on screen while editing.
  function edited(field: keyof TransferErrors) {
    if (intent.state !== 'failed') intent.reset();
    setErrors((e) => ({ ...e, [field]: undefined, form: undefined }));
  }

  function changeTarget(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 16);
    set('target', digits);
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
    // Pinned, so a reopened draft keeps the body even if another preselection is asked for.
    set('sourceId', source.id);
    intent.open({
      sourceAccountId: source.id,
      targetAccountNumber: target,
      amount: amount.value,
      description: description.trim() || null,
    });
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
    <form className={styles.form} onSubmit={submit} noValidate aria-busy={loading || undefined}>
      <fieldset className={styles.fieldset} disabled={loading}>
        <Select
          label="Gönderen hesap"
          value={sourceId}
          onChange={(v) => {
            set('sourceId', v);
            edited('source');
          }}
          options={sourceOptions(accounts)}
          placeholder={loading ? 'Hesaplar yükleniyor…' : 'Hesap seçin'}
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
          <OwnAccounts accounts={accounts} source={source} target={target} onPick={changeTarget} />
        </div>
        <div className={styles.targetField}>
          <Field
            label="Tutar"
            size="lg"
            value={amountText}
            onChange={(v) => {
              set('amountText', v);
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
            set('description', v);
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
      </fieldset>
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
          historyLabel: 'Dekontu gör',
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
          historyLabel: 'Dekontu gör',
          rows: receipt(true),
        }
      : null;

  return (
    <StepModal
      title={stepTitles[step]}
      titleId={titleId}
      busy={intent.state === 'sending'}
      onClose={onClose}
      returnFocus={returnFocus}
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
          <TransferResult bare outcome="succeeded" heading={stepTitles.succeeded} {...success} onHistory={onClose} onClose={onClose} />
        ) : null}
        {step === 'failed' && failure ? (
          <TransferResult
            bare
            outcome="failed"
            heading={stepTitles.failed}
            {...failure}
            onHistory={onClose}
            onNew={() => intent.reset()}
            newLabel="Düzenle"
            onClose={onClose}
          />
        ) : null}
      </div>
    </StepModal>
  );
}

/** "Hesaplarım": the customer's other active accounts in the source's currency, one tap fills the recipient. */
function OwnAccounts({
  accounts,
  source,
  target,
  onPick,
}: {
  accounts: Account[];
  source: Account | undefined;
  target: string;
  onPick: (accountNumber: string) => void;
}) {
  const labelId = useId();
  if (!source) return null;
  const others = sortAccounts(accounts.filter((a) => a.id !== source.id && a.currency === source.currency && a.status === 'Active'));
  if (others.length === 0) return null;
  return (
    <div className={styles.own} role="group" aria-labelledby={labelId}>
      <span id={labelId} className={styles.ownLabel}>
        Hesaplarım
      </span>
      {others.map((a) => (
        <button
          key={a.id}
          type="button"
          className={styles.ownChip}
          aria-pressed={target === a.accountNumber}
          onClick={() => onPick(a.accountNumber)}
        >
          {a.name} <span className="num">{maskAccountNumber(a.accountNumber)}</span>
        </button>
      ))}
    </div>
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
