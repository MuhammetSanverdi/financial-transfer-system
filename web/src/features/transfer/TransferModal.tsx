import { useId, useState, type RefObject } from 'react';
import { StepModal } from '../../ui/StepModal';
import { useToast } from '../../ui/Toast';
import { SourceStates, useSourceAccounts } from './sourceAccounts';
import { TransferFlow } from './TransferFlow';
import { isUnknownOutcome } from './useMoneyIntent';
import { useTransferIntent } from './useTransferIntent';

/**
 * State behind a "Para gönder" button. The intent lives here, in the page that owns the button, not in the
 * modal: closing the modal after an unknown outcome must keep its key, so the same body reopened resends under it.
 */
export function useSendMoney() {
  const intent = useTransferIntent();
  const [open, setOpen] = useState(false);
  return { intent, open, show: () => setOpen(true), hide: () => setOpen(false) };
}

export type SendMoney = ReturnType<typeof useSendMoney>;

type Props = {
  send: SendMoney;
  // The "Para gönder" button; focus returns there on close.
  returnFocus: RefObject<HTMLElement | null>;
  // Preselects the source account.
  fromId?: string;
};

/** The transfer flow in a modal. */
export function TransferModal({ send, returnFocus, fromId }: Props) {
  return send.open ? <OpenTransferModal send={send} returnFocus={returnFocus} fromId={fromId ?? null} /> : null;
}

function OpenTransferModal({ send, returnFocus, fromId }: Omit<Props, 'fromId'> & { fromId: string | null }) {
  const { accounts, active } = useSourceAccounts();
  const toast = useToast();
  const titleId = useId();
  const { intent } = send;

  function close() {
    if (intent.state === 'sending') return;
    const unknown = intent.uncertain || (intent.state === 'error' && intent.error !== null && isUnknownOutcome(intent.error));
    // cancel marks a lost response as uncertain and refetches balances; reset clears the steps but keeps the key.
    if (intent.state === 'error') intent.cancel();
    intent.reset();
    intent.setErrors({});
    if (unknown) toast.error('Son transferin sonucu bilinmiyor.', { detail: 'Tekrar göndermeden önce geçmişi kontrol edin.' });
    send.hide();
  }

  // Gated on data like the page, so a failed background refetch does not unmount the flow.
  if (accounts.data !== undefined && active.length > 0) {
    return (
      <TransferFlow
        accounts={active}
        initialSourceId={fromId}
        intent={intent}
        refreshFailed={accounts.isError}
        modal={{ onClose: close, returnFocus }}
      />
    );
  }
  return (
    <StepModal title="Para gönder" titleId={titleId} onClose={close} returnFocus={returnFocus}>
      <SourceStates accounts={accounts} hasActive={active.length > 0} />
    </StepModal>
  );
}
