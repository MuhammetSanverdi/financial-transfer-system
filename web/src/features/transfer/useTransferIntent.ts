import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  postTransfer,
  queryKeys,
  useInvalidateMoney,
  type Account,
  type TransactionResult,
  type TransferRequest,
} from '../../api/queries';
import { dialogErrorKind, errorField, fieldErrors, formErrorMessage, isRecipientNotFound } from './transferErrors';
import { useMoneyIntent } from './useMoneyIntent';

export type TransferErrors = Partial<Record<'source' | 'target' | 'amount' | 'description' | 'form', string>>;

// The source balance the server reports after a recorded outcome, tied to the request it belongs to.
type BalanceAfter = { request: TransferRequest; balance: number };

/** One transfer intent plus the form errors its answers produce; owned by whatever outlives the form. */
export function useTransferIntent() {
  const invalidate = useInvalidateMoney();
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<TransferErrors>({});
  const [balanceAfter, setBalanceAfter] = useState<BalanceAfter | null>(null);

  // The receipt shows the refetched balance only: never one computed on the client.
  async function recorded(request: TransferRequest) {
    await invalidate();
    const state = queryClient.getQueryState<Account[]>(queryKeys.myAccounts);
    if (!state || state.status !== 'success' || state.isInvalidated) return;
    const source = state.data?.find((a) => a.id === request.sourceAccountId);
    if (source) setBalanceAfter({ request, balance: source.balance });
  }

  const intent = useMoneyIntent<TransferRequest, TransactionResult>(postTransfer, {
    onRecorded: (request) => void recorded(request),
    onUncertain: () => void invalidate(),
    onError: (error) => {
      // 400/404 come back to the form; lost responses, 409 and 429 stay in the confirm step.
      if (dialogErrorKind(error) !== null) return;
      const next: TransferErrors = {};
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
  // Only for the outcome on screen: the same request object the intent settled with.
  const newBalance = balanceAfter && balanceAfter.request === intent.request ? balanceAfter.balance : null;
  return { ...intent, errors, setErrors, newBalance };
}

export type TransferIntent = ReturnType<typeof useTransferIntent>;
