import { useId, type RefObject } from 'react';
import { StepModal } from '../../ui/StepModal';
import { SourceStates, useSourceAccounts } from './sourceAccounts';
import { TransferFlow } from './TransferFlow';
import type { TransferIntent } from './useTransferIntent';
import type { TransferDraft } from './TransferFlow';

type Props = {
  // Owned by SendMoneyProvider, so it outlives the modal.
  intent: TransferIntent;
  draft: TransferDraft;
  setDraft: (update: (draft: TransferDraft) => TransferDraft) => void;
  // Preselects the source account.
  fromId: string | null;
  onClose: () => void;
  // The control that opened the modal; focus returns there.
  returnFocus: RefObject<HTMLElement | null>;
};

/** The transfer flow in a modal. Mount it only while open. */
export function TransferModal({ intent, draft, setDraft, fromId, onClose, returnFocus }: Props) {
  const { accounts, active } = useSourceAccounts();
  const titleId = useId();

  // Gated on data, not on status: a failed background refetch must not unmount the flow.
  // While loading the same flow shows disabled, so the modal does not resize or remount.
  if (accounts.isPending || (accounts.data !== undefined && active.length > 0)) {
    return (
      <TransferFlow
        loading={accounts.isPending}
        accounts={active}
        initialSourceId={fromId}
        intent={intent}
        draft={draft}
        setDraft={setDraft}
        refreshFailed={accounts.isError}
        onClose={onClose}
        returnFocus={returnFocus}
      />
    );
  }
  return (
    <StepModal title="Para gönder" titleId={titleId} onClose={onClose} returnFocus={returnFocus}>
      <SourceStates accounts={accounts} hasActive={active.length > 0} onLeave={onClose} />
    </StepModal>
  );
}
