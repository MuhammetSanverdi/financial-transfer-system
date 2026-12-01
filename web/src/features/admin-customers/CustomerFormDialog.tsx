import { useRef, useState, type FormEvent } from 'react';
import { ApiError, errorText } from '../../api/errors';
import { useCreateCustomer, useUpdateCustomer, type Customer } from '../../api/queries';
import { Dialog } from '../../ui/Dialog';
import { Field } from '../../ui/Field';
import { useToast } from '../../ui/Toast';
import { conflictErrors, customerFieldErrors, passwordRules, validateCustomer, type CustomerFieldErrors, type CustomerValues } from './customerForm';
import styles from './CustomerFormDialog.module.css';

type Props = {
  open: boolean;
  onClose: () => void;
  // Present: edit contact details of this customer; absent: create a new one.
  customer?: Customer;
  onCreated?: (customer: Customer) => void;
};

export function CustomerFormDialog(props: Props) {
  // Remounted per opening so every opening starts from fresh values.
  return props.open ? <CustomerForm {...props} /> : null;
}

function CustomerForm({ onClose, customer, onCreated }: Props) {
  const editing = customer !== undefined;
  const [values, setValues] = useState<CustomerValues>({
    firstName: customer?.firstName ?? '',
    lastName: customer?.lastName ?? '',
    identityNumber: customer?.identityNumber ?? '',
    email: customer?.email ?? '',
    phoneNumber: customer?.phoneNumber ?? '',
    initialPassword: '',
  });
  const [errors, setErrors] = useState<CustomerFieldErrors>({});
  const create = useCreateCustomer();
  const update = useUpdateCustomer(customer?.id ?? '');
  const toast = useToast();
  const sending = useRef(false);

  function set(name: keyof CustomerValues) {
    return (value: string) => {
      setValues((v) => ({ ...v, [name]: value }));
      if (errors[name]) setErrors((e) => ({ ...e, [name]: undefined }));
    };
  }

  function onError(error: Error) {
    if (error instanceof ApiError && error.status === 409) {
      setErrors(conflictErrors(error));
    } else if (error instanceof ApiError && error.status === 400 && Object.keys(customerFieldErrors(error)).length > 0) {
      setErrors(customerFieldErrors(error));
    } else {
      toast.error(editing ? 'Müşteri güncellenemedi' : 'Müşteri oluşturulamadı', {
        detail: errorText(error),
      });
    }
  }

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (sending.current) return;
    const found = validateCustomer(values, editing ? 'edit' : 'create');
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const contact = {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      email: values.email.trim(),
      phoneNumber: values.phoneNumber.trim(),
    };
    sending.current = true;
    const settled = { onError, onSettled: () => (sending.current = false) };
    if (editing) {
      update.mutate(contact, {
        ...settled,
        onSuccess: () => {
          toast.success('Müşteri bilgileri güncellendi');
          onClose();
        },
      });
    } else {
      create.mutate(
        { ...contact, identityNumber: values.identityNumber, initialPassword: values.initialPassword },
        {
          ...settled,
          onSuccess: (created) => {
            toast.success('Müşteri oluşturuldu', { detail: `${created.firstName} ${created.lastName}` });
            onClose();
            onCreated?.(created);
          },
        },
      );
    }
  }

  return (
    <Dialog
      open
      title={editing ? 'İletişim bilgilerini düzenle' : 'Yeni müşteri'}
      description={editing ? undefined : 'Müşteri ilk girişte bu geçici şifreyi değiştirmek zorundadır.'}
      confirmLabel={editing ? 'Kaydet' : 'Müşteri oluştur'}
      initialFocus="content"
      busy={create.isPending || update.isPending}
      onConfirm={() => submit()}
      onClose={onClose}
    >
      <form className={styles.form} onSubmit={submit} noValidate>
        <div className={styles.pair}>
          <Field label="Ad" value={values.firstName} onChange={set('firstName')} error={errors.firstName} autoComplete="off" />
          <Field label="Soyad" value={values.lastName} onChange={set('lastName')} error={errors.lastName} autoComplete="off" />
        </div>
        {editing ? null : (
          <Field
            label="Kimlik numarası"
            value={values.identityNumber}
            onChange={(v) => set('identityNumber')(v.replace(/\D/g, '').slice(0, 11))}
            error={errors.identityNumber}
            inputMode="numeric"
            autoComplete="off"
          />
        )}
        <Field label="E-posta" type="email" value={values.email} onChange={set('email')} error={errors.email} autoComplete="off" />
        <Field
          label="Telefon"
          type="tel"
          value={values.phoneNumber}
          onChange={set('phoneNumber')}
          error={errors.phoneNumber}
          hint="Uluslararası biçimde, ör. +905551234567"
          autoComplete="off"
        />
        {editing ? null : (
          <>
            {/* Visible on purpose: the admin hands it over and the customer must change it at first sign-in. */}
            <Field
              label="Geçici şifre"
              value={values.initialPassword}
              onChange={set('initialPassword')}
              error={errors.initialPassword}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
            />
            <ul className={styles.rules} aria-label="Şifre kuralları">
              {passwordRules.map((rule) => (
                <li key={rule.id} data-met={rule.test(values.initialPassword) || undefined}>
                  {rule.label}
                </li>
              ))}
            </ul>
          </>
        )}
      </form>
    </Dialog>
  );
}
