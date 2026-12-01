import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import {
  postBatchTransfer,
  useInvalidateMoney,
  type Account,
  type BatchTransferRequest,
  type BatchTransferResult,
} from '../../api/queries';
import { groupAccountNumber, isValidAccountNumber, maskAccountNumber } from '../../lib/accountNumber';
import { currencyLabels } from '../../lib/labels';
import { formatMoney, fromCents, parseAmount, toCents } from '../../lib/money';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { Select } from '../../ui/Select';
import { ConfirmTransferDialog } from '../transfer/ConfirmTransferDialog';
import {
  DESCRIPTION_MAX,
  initialSource,
  RefreshWarning,
  SourceStates,
  sourceOptions,
  UncertainNote,
  useSourceAccounts,
} from '../transfer/sourceAccounts';
import { batchFailureText, dialogErrorKind, errorField, fieldErrors, formErrorMessage } from '../transfer/transferErrors';
import { TransferResult } from '../transfer/TransferResult';
import { useMoneyIntent } from '../transfer/useMoneyIntent';
import page from '../../app/Page.module.css';
import { IconClose } from '../../ui/icons';
import styles from '../transfer/Transfer.module.css';

export const MAX_ITEMS = 100;
const DUPLICATE = 'Bu hesap listede zaten var.';

type Row = { id: number; target: string; amount: string };
type RowErrors = { target?: string; amount?: string };

export function BatchTransferPage() {
  const { accounts, active } = useSourceAccounts();

  return (
    <div className={page.page}>
      <div className={page.head}>
        <h1 className={page.title}>Toplu transfer</h1>
        <p className={page.sub}>Tek hesaptan en fazla {MAX_ITEMS} alıcıya; hepsi gider ya da hiçbiri gitmez.</p>
      </div>
      {/* Gated on data, not status: a failed background refetch must not unmount the intent. */}
      {accounts.isPending ? (
        // The same form, disabled, holds the page's layout until the accounts arrive.
        <BatchForm key="loading" accounts={[]} loading />
      ) : accounts.data !== undefined && active.length > 0 ? (
        <>
          {accounts.isError ? <RefreshWarning /> : null}
          <BatchForm key="ready" accounts={active} />
        </>
      ) : (
        <Panel className={styles.formPanel}>
          <SourceStates accounts={accounts} hasActive={active.length > 0} />
        </Panel>
      )}
    </div>
  );
}

// Every occurrence after the first of the same number is a duplicate.
function duplicateIds(rows: Row[]): Set<number> {
  const seen = new Set<string>();
  const dup = new Set<number>();
  for (const r of rows) {
    if (r.target.length === 0) continue;
    if (seen.has(r.target)) dup.add(r.id);
    seen.add(r.target);
  }
  return dup;
}

// Integer cents, so 0,10 + 0,20 is exactly 0,30. Rows without a valid amount count as zero.
function totalCents(rows: Row[]): number {
  return rows.reduce((sum, r) => {
    const parsed = parseAmount(r.amount);
    return parsed.ok ? sum + toCents(parsed.value) : sum;
  }, 0);
}

function BatchForm({ accounts, loading = false }: { accounts: Account[]; loading?: boolean }) {
  // Preselected like Transfer: the first active account; the user can change it.
  const [sourceId, setSourceId] = useState(() => initialSource(accounts, accounts[0]?.id ?? null));
  const nextId = useRef(2);
  const [rows, setRows] = useState<Row[]>([{ id: 1, target: '', amount: '' }]);
  const [description, setDescription] = useState('');
  const [rowErrors, setRowErrors] = useState<Record<number, RowErrors>>({});
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const invalidate = useInvalidateMoney();
  const intent = useMoneyIntent<BatchTransferRequest, BatchTransferResult>(postBatchTransfer, {
    onRecorded: invalidate,
    onUncertain: invalidate,
    onError: (error) => {
      // 400/404 come back to the form; lost responses, 409 and 429 stay in the dialog.
      if (dialogErrorKind(error) !== null) return;
      const byRow: Record<number, RowErrors> = {};
      let shown = false;
      for (const [key, message] of Object.entries(fieldErrors(error))) {
        const field = errorField(key);
        const index = /^items\[(\d+)\]\./.exec(key);
        // Rows cannot change while the dialog is open, so the index still points at the sent row.
        const row = index ? rows[Number(index[1])] : undefined;
        if (row && (field === 'target' || field === 'amount')) {
          byRow[row.id] = { ...byRow[row.id], [field]: message };
          shown = true;
        } else if (field === 'source') {
          setSourceError(message);
          shown = true;
        } else if (field === 'description') {
          setDescriptionError(message);
          shown = true;
        } else if (field === 'items') {
          setFormError(message);
          shown = true;
        }
      }
      setRowErrors(byRow);
      if (!shown) setFormError(error.status === 404 ? 'Listedeki hesaplardan biri bulunamadı.' : formErrorMessage(error));
    },
  });

  const source = accounts.find((a) => a.id === sourceId);
  const duplicates = duplicateIds(rows);
  const total = totalCents(rows);

  // Any edit is a new intent; a failed outcome already dropped its key and keeps its reason on screen.
  function edited() {
    if (intent.state !== 'failed') intent.reset();
    setFormError(null);
  }

  function updateRow(id: number, patch: Partial<Row>, field: keyof RowErrors) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setRowErrors((e) => ({ ...e, [id]: { ...e[id], [field]: undefined } }));
    edited();
  }

  function addRow() {
    if (rows.length >= MAX_ITEMS) return;
    const id = nextId.current++;
    setRows((rs) => [...rs, { id, target: '', amount: '' }]);
    edited();
  }

  function removeRow(id: number) {
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.id !== id) : rs));
    edited();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<number, RowErrors> = {};
    const items: BatchTransferRequest['items'] = [];
    for (const r of rows) {
      const err: RowErrors = {};
      if (!isValidAccountNumber(r.target))
        err.target = r.target.length === 0 ? 'Alıcı hesap numarasını girin.' : 'Geçerli bir hesap numarası girin.';
      else if (duplicates.has(r.id)) err.target = DUPLICATE;
      const amount = parseAmount(r.amount);
      if (!amount.ok) err.amount = amount.message;
      if (err.target || err.amount) errs[r.id] = err;
      else if (amount.ok) items.push({ targetAccountNumber: r.target, amount: amount.value });
    }
    setRowErrors(errs);
    setFormError(null);
    setSourceError(source ? null : 'Gönderen hesabı seçin.');
    if (!source || Object.keys(errs).length > 0) return;
    intent.open({ sourceAccountId: source.id, items, description: description.trim() || null });
  }

  function startOver() {
    setRows([{ id: nextId.current++, target: '', amount: '' }]);
    setDescription('');
    setRowErrors({});
    intent.reset();
  }

  if (intent.state === 'succeeded' && intent.result && source) {
    const r = intent.result;
    return (
      <TransferResult
        outcome="succeeded"
        heading="Toplu transfer gönderildi"
        amount={r.totalAmount}
        currency={source.currency}
        replayed={intent.replayed}
        note={`${r.itemCount} transfer oluşturuldu.`}
        historyHref={`/hesaplar/${encodeURIComponent(source.id)}`}
        onNew={startOver}
        newLabel="Yeni toplu transfer"
      >
        <ul className={styles.numbers} aria-label="Oluşturulan işlemler">
          {r.transactions.map((t) => (
            <li key={t.transactionId}>
              <Link to={`/islemler/${encodeURIComponent(t.transactionNumber)}`} className="num">
                {t.transactionNumber}
              </Link>{' '}
              · <Money amount={t.amount} currency={t.currency} inline />
            </li>
          ))}
        </ul>
      </TransferResult>
    );
  }

  const rowError = (r: Row, field: keyof RowErrors): string | undefined =>
    rowErrors[r.id]?.[field] ?? (field === 'target' && duplicates.has(r.id) ? DUPLICATE : undefined);

  const request = intent.request;
  const requestCents = request ? request.items.reduce((sum, it) => sum + toCents(it.amount), 0) : 0;
  const currency = source?.currency ?? 'TRY';

  return (
    <>
      {intent.uncertain ? <UncertainNote /> : null}
      {intent.state === 'failed' && intent.result ? (
        <TransferResult
          outcome="failed"
          heading="Toplu transfer gerçekleşmedi"
          amount={intent.result.totalAmount}
          currency={currency}
          reason={batchFailureText(intent.result.failureReason)}
          replayed={intent.replayed}
          note="Hiçbir transfer yapılmadı; bakiyeniz değişmedi."
        />
      ) : null}
      <Panel className={`${styles.formPanel} ${styles.wide}`}>
        <form className={styles.form} onSubmit={submit} noValidate aria-busy={loading || undefined}>
          <fieldset className={styles.fieldset} disabled={loading}>
            <Select
              label="Gönderen hesap"
              value={sourceId}
              onChange={(v) => {
                setSourceId(v);
                setSourceError(null);
                edited();
              }}
              options={sourceOptions(accounts)}
              placeholder={loading ? 'Hesaplar yükleniyor…' : 'Hesap seçin'}
              error={sourceError}
            />
            <div className={styles.rowsHead} aria-hidden="true">
              <span />
              <span>Alıcı hesap numarası</span>
              <span>Tutar</span>
            </div>
            <ol className={styles.rows}>
              {rows.map((r, i) => (
                <li key={r.id} className={styles.row}>
                  <span className={`${styles.index} num`} aria-hidden="true">
                    {i + 1}
                  </span>
                  <Field
                    label={`${i + 1}. alıcı hesap numarası`}
                    value={groupAccountNumber(r.target)}
                    onChange={(v) => updateRow(r.id, { target: v.replace(/\D/g, '').slice(0, 16) }, 'target')}
                    error={rowError(r, 'target')}
                    hideLabel
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={19}
                    placeholder="#### #### #### ####"
                  />
                  <Field
                    label={`${i + 1}. tutar`}
                    value={r.amount}
                    onChange={(v) => updateRow(r.id, { amount: v }, 'amount')}
                    error={rowError(r, 'amount')}
                    hideLabel
                    inputMode="decimal"
                    placeholder="0,00"
                    autoComplete="off"
                    suffix={currencyLabels[currency]}
                  />
                  <Button
                    className={styles.remove}
                    aria-label={`${i + 1}. alıcıyı kaldır`}
                    title="Kaldır"
                    disabled={rows.length === 1}
                    onClick={() => removeRow(r.id)}
                  >
                    <IconClose size={16} />
                  </Button>
                </li>
              ))}
            </ol>
            <div className={styles.rowsActions}>
              <Button onClick={addRow} disabled={rows.length >= MAX_ITEMS}>
                Alıcı ekle
              </Button>
              <span className={`${styles.k} num`}>
                {rows.length}/{MAX_ITEMS} alıcı
              </span>
            </div>
            <Field
              label="Açıklama (isteğe bağlı)"
              value={description}
              onChange={(v) => {
                setDescription(v);
                setDescriptionError(null);
                edited();
              }}
              error={descriptionError}
              maxLength={DESCRIPTION_MAX}
              hint={`${description.length}/${DESCRIPTION_MAX}`}
              autoComplete="off"
            />
            <div className={styles.total}>
              <span className={styles.k}>Toplam</span>
              <Money amount={fromCents(total)} currency={currency} inline className={styles.totalFigure} />
            </div>
            {formError ? (
              <p role="alert" className={styles.formError}>
                {formError}
              </p>
            ) : null}
            <div className={styles.formActions}>
              <Button type="submit" variant="primary" size="lg">
                Devam et
              </Button>
            </div>
          </fieldset>
        </form>
      </Panel>
      {request && source ? (
        <ConfirmTransferDialog
          title="Toplu transferi onaylayın"
          amount={fromCents(requestCents)}
          currency={source.currency}
          rows={[
            { label: 'Gönderen', value: <span className="num">{`${source.name} · ${maskAccountNumber(source.accountNumber)}`}</span> },
            { label: 'Alıcı', value: <span className="num">{request.items.length} hesap</span> },
            ...(request.description ? [{ label: 'Açıklama', value: request.description }] : []),
            { label: 'Masraf', value: <span className="num">{formatMoney(0, source.currency)}</span> },
            {
              label: 'İşlem sonrası bakiye',
              value: (
                <span className="num">
                  {formatMoney(fromCents(toCents(source.balance) - requestCents), source.currency)}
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
