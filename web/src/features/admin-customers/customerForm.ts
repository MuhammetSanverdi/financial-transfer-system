import type { ApiError } from '../../api/errors';

export type CustomerField = 'firstName' | 'lastName' | 'identityNumber' | 'email' | 'phoneNumber' | 'initialPassword';
export type CustomerFieldErrors = Partial<Record<CustomerField, string>>;

export type CustomerValues = Record<CustomerField, string>;

const NAME_MIN = 2;
const NAME_MAX = 100;

export const passwordRules = [
  { id: 'length', label: 'En az 8 karakter', test: (p: string) => p.length >= 8 },
  { id: 'upper', label: 'Büyük harf', test: (p: string) => /[A-Z]/.test(p) },
  { id: 'lower', label: 'Küçük harf', test: (p: string) => /[a-z]/.test(p) },
  { id: 'digit', label: 'Rakam', test: (p: string) => /[0-9]/.test(p) },
  { id: 'symbol', label: 'Sembol', test: (p: string) => /[^a-zA-Z0-9]/.test(p) },
];

const nameError = (label: string) => `${label} ${NAME_MIN}–${NAME_MAX} karakter olmalı.`;

// Client-side shape checks only; the server stays the authority.
export function validateCustomer(v: CustomerValues, mode: 'create' | 'edit'): CustomerFieldErrors {
  const errors: CustomerFieldErrors = {};
  const first = v.firstName.trim().length;
  const last = v.lastName.trim().length;
  if (first < NAME_MIN || first > NAME_MAX) errors.firstName = nameError('Ad');
  if (last < NAME_MIN || last > NAME_MAX) errors.lastName = nameError('Soyad');
  if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) errors.email = 'Geçerli bir e-posta adresi girin.';
  if (v.phoneNumber.trim() === '') errors.phoneNumber = 'Telefon numarasını girin.';
  if (mode === 'create') {
    if (!/^\d{11}$/.test(v.identityNumber)) errors.identityNumber = 'Kimlik numarası 11 haneli olmalı.';
    if (passwordRules.some((r) => !r.test(v.initialPassword))) errors.initialPassword = 'Şifre kurallarını sağlayın.';
  }
  return errors;
}

const fields: Record<string, CustomerField> = {
  firstname: 'firstName',
  lastname: 'lastName',
  identitynumber: 'identityNumber',
  email: 'email',
  phonenumber: 'phoneNumber',
  initialpassword: 'initialPassword',
};

const fallback: Record<CustomerField, string> = {
  firstName: 'Adı kontrol edin.',
  lastName: 'Soyadı kontrol edin.',
  identityNumber: 'Kimlik numarasını kontrol edin.',
  email: 'E-posta adresini kontrol edin.',
  phoneNumber: 'Telefon numarasını kontrol edin.',
  initialPassword: 'Şifre kurallarını sağlayın.',
};

// Same approach as transfer errors: field first, then the known English backend messages, else a Turkish fallback.
function message(field: CustomerField, text: string): string {
  if (/^(First|Last) name must be between/.test(text)) return nameError(field === 'firstName' ? 'Ad' : 'Soyad');
  if (text === 'Identity number must be exactly 11 digits.') return 'Kimlik numarası 11 haneli olmalı.';
  if (/already exists/.test(text)) return field === 'email' ? 'Bu e-posta ile kayıtlı bir kullanıcı var.' : 'Bu kimlik numarası ile kayıtlı bir müşteri var.';
  if (/^Email must be at most/.test(text)) return 'E-posta en fazla 256 karakter olabilir.';
  if (text.startsWith('Phone number must be in international format')) return 'Telefon uluslararası biçimde olmalı, ör. +905551234567.';
  return fallback[field];
}

export function customerFieldErrors(error: ApiError): CustomerFieldErrors {
  const out: CustomerFieldErrors = {};
  for (const [key, messages] of Object.entries(error.errors ?? {})) {
    const field = fields[key.toLowerCase()];
    if (field && messages[0]) out[field] = message(field, messages[0]);
  }
  return out;
}

// 409 carries no field in `errors`; the title tells whether only the email or either value clashed.
export function conflictErrors(error: ApiError): CustomerFieldErrors {
  const named = customerFieldErrors(error);
  if (Object.keys(named).length > 0) return named;
  if (/identity/i.test(error.title)) return { identityNumber: 'Bu kimlik numarası veya e-posta ile kayıtlı bir müşteri var.' };
  return { email: 'Bu e-posta ile kayıtlı bir kullanıcı var.' };
}
