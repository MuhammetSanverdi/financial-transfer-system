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

  constructor(status: number, problem: ProblemDetails = {}) {
    const title = problem.title ?? 'Beklenmeyen bir hata oluştu.';
    super(title);
    this.name = 'ApiError';
    this.status = status;
    this.title = title;
    this.code = problem.code;
    this.errors = problem.errors;
    this.data = problem.data;
    this.traceId = problem.traceId;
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
  return new ApiError(response.status, problem);
}
