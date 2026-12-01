export type ProblemDetails = {
  status?: number;
  title?: string;
  code?: string;
  traceId?: string;
  errors?: Record<string, string[]>;
  data?: unknown;
};

export class ApiError extends Error {
  status: number;
  code?: string;
  title: string;
  errors?: Record<string, string[]>;
  data?: unknown;
  traceId?: string;
  replayed: boolean;

  constructor(status: number, problem: ProblemDetails = {}, replayed = false) {
    const title = problem.title ?? 'Beklenmeyen bir hata oluştu.';
    super(title);
    this.name = 'ApiError';
    this.status = status;
    this.title = title;
    this.code = problem.code;
    this.errors = problem.errors;
    this.data = problem.data;
    this.traceId = problem.traceId;
    this.replayed = replayed;
  }
}

export async function toApiError(response: Response): Promise<ApiError> {
  let problem: ProblemDetails = {};
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === 'object') problem = parsed as ProblemDetails;
  } catch {
    // Non-JSON body (proxy error page, empty 401): keep the status only.
  }
  return new ApiError(response.status, problem, response.headers.get('Idempotency-Replayed') === 'true');
}

// fetch rejects on network failure; status 0 marks "no response".
export function networkError(): ApiError {
  return new ApiError(0, { title: 'Sunucuya ulaşılamadı.', code: 'network' });
}

// The API's titles are English; screens show this Turkish text instead.
export function errorText(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Beklenmeyen bir hata oluştu.';
  const { status } = error;
  if (status === 0) return 'Sunucuya ulaşılamadı.';
  if (status === 401) return 'Oturumunuz sona erdi; yeniden giriş yapın.';
  if (status === 403) return 'Bu işlem için yetkiniz yok.';
  if (status === 404) return 'Kayıt bulunamadı.';
  if (status === 409) return 'Kayıt başka biri tarafından değiştirildi.';
  if (status === 422) return 'İşlem kurallara uymadığı için yapılamadı.';
  if (status === 429) return 'Çok sık istek gönderildi; biraz bekleyin.';
  if (status >= 500) return 'Sunucuda bir sorun oluştu.';
  return 'Beklenmeyen bir hata oluştu.';
}
