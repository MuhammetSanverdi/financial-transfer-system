import { describe, expect, it } from 'vitest';
import { ApiError, errorText, networkError } from './errors';

describe('errorText', () => {
  it.each([
    [0, 'Sunucuya ulaşılamadı.'],
    [401, 'Oturumunuz sona erdi; yeniden giriş yapın.'],
    [403, 'Bu işlem için yetkiniz yok.'],
    [404, 'Kayıt bulunamadı.'],
    [409, 'Kayıt başka biri tarafından değiştirildi.'],
    [422, 'İşlem kurallara uymadığı için yapılamadı.'],
    [429, 'Çok sık istek gönderildi; biraz bekleyin.'],
    [500, 'Sunucuda bir sorun oluştu.'],
    [503, 'Sunucuda bir sorun oluştu.'],
    [400, 'Beklenmeyen bir hata oluştu.'],
  ])('ErrorText_Status%i_IsTurkish', (status, expected) => {
    expect(errorText(new ApiError(status, { title: 'An unexpected error occurred.' }))).toBe(expected);
  });

  it('ErrorText_NetworkError_IsTurkish', () => {
    expect(errorText(networkError())).toBe('Sunucuya ulaşılamadı.');
  });

  it('ErrorText_NotAnApiError_IsGeneric', () => {
    expect(errorText(new TypeError('boom'))).toBe('Beklenmeyen bir hata oluştu.');
  });
});
