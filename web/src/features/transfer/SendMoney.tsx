import { createContext, useContext, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { formatAmount } from '../../lib/money';
import { useToast } from '../../ui/Toast';
import { emptyDraft, type TransferDraft } from './TransferFlow';
import { TransferModal } from './TransferModal';
import { isUnknownOutcome } from './useMoneyIntent';
import { useTransferIntent } from './useTransferIntent';

// A new transfer filled from an earlier one (e.g. "Yeniden gönder" on a failed receipt).
export type SendMoneyPrefill = { targetAccountNumber: string; amount: number; description: string | null };

export type SendMoneyOptions = {
  sourceAccountId?: string;
  prefill?: SendMoneyPrefill;
  // Gets focus back on close; defaults to the focused element (Safari does not focus buttons on tap).
  opener?: HTMLElement | null;
};

type Opened = { fromId: string | null };
type Context = { open: (options?: SendMoneyOptions) => void };

const SendMoneyContext = createContext<Context | null>(null);

/**
 * The "Para gönder" modal for the whole shell. The intent and the form draft live here, not in the modal or a page:
 * after an unknown outcome, closing keeps both, so reopening anywhere shows the same body and resends under its key.
 */
export function SendMoneyProvider({ children }: { children: ReactNode }) {
  const intent = useTransferIntent();
  const toast = useToast();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [draft, setDraft] = useState<TransferDraft>(emptyDraft);
  const returnFocus = useRef<HTMLElement | null>(null);

  function open(options: SendMoneyOptions = {}) {
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    returnFocus.current = options.opener ?? focused;
    // A pending unknown outcome keeps its draft: reopening must resend that body under its key, not a new one.
    if (options.prefill && !intent.uncertain) {
      const { targetAccountNumber, amount, description } = options.prefill;
      setDraft({ ...emptyDraft, target: targetAccountNumber, amountText: formatAmount(amount), description: description ?? '' });
    }
    setOpened({ fromId: options.sourceAccountId ?? null });
  }

  function close() {
    if (intent.state === 'sending') return;
    const unknown = intent.uncertain || (intent.state === 'error' && intent.error !== null && isUnknownOutcome(intent.error));
    // cancel marks a lost response as uncertain and refetches balances; reset clears the steps but keeps the key.
    if (intent.state === 'error') intent.cancel();
    intent.reset();
    intent.setErrors({});
    if (unknown) toast.error('Son transferin sonucu bilinmiyor.', { detail: 'Tekrar göndermeden önce geçmişi kontrol edin.' });
    // Anything else ended (201/422/409) or never left: the next opening starts fresh.
    else setDraft(emptyDraft);
    setOpened(null);
  }

  // The back button leaves the page under the modal; links inside the modal close it themselves.
  const left = useEffectEvent(() => {
    if (opened) close();
  });
  useEffect(() => {
    window.addEventListener('popstate', left);
    return () => window.removeEventListener('popstate', left);
  }, []);

  return (
    <SendMoneyContext value={{ open }}>
      {children}
      {opened ? (
        <TransferModal
          intent={intent}
          draft={draft}
          setDraft={setDraft}
          fromId={opened.fromId}
          onClose={close}
          returnFocus={returnFocus}
        />
      ) : null}
    </SendMoneyContext>
  );
}

function useSendMoneyContext(): Context {
  const context = useContext(SendMoneyContext);
  if (!context) throw new Error('useSendMoney needs a SendMoneyProvider (Shell).');
  return context;
}

/** Opens the "Para gönder" modal, optionally with the source account preselected. */
export function useSendMoney() {
  const { open } = useSendMoneyContext();
  return { openSendMoney: open };
}

/** The old /transfer page: go to the overview with the modal open, so saved links keep working. */
export function TransferRedirect() {
  const { open } = useSendMoneyContext();
  const [params] = useSearchParams();
  // An unknown or foreign id is ignored by the form's source preselection.
  const openOnce = useEffectEvent(() => open({ sourceAccountId: params.get('from') ?? undefined }));
  useEffect(() => openOnce(), []);
  return <Navigate to="/" replace />;
}
