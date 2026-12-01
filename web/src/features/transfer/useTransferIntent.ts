import { useState } from 'react';
import { postTransfer, useInvalidateMoney, type TransactionResult, type TransferRequest } from '../../api/queries';
import { dialogErrorKind, errorField, fieldErrors, formErrorMessage, isRecipientNotFound } from './transferErrors';
import { useMoneyIntent } from './useMoneyIntent';

export type TransferErrors = Partial<Record<'source' | 'target' | 'amount' | 'description' | 'form', string>>;

/** One transfer intent plus the form errors its answers produce; owned by whatever outlives the form. */
export function useTransferIntent() {
  const invalidate = useInvalidateMoney();
  const [errors, setErrors] = useState<TransferErrors>({});
  const intent = useMoneyIntent<TransferRequest, TransactionResult>(postTransfer, {
    onRecorded: invalidate,
    onUncertain: invalidate,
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
  return { ...intent, errors, setErrors };
}

export type TransferIntent = ReturnType<typeof useTransferIntent>;
