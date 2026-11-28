export class ApiCallError extends Error {
  status: number;
  payload: Record<string, unknown>;
  constructor(message: string, status = 0, payload: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiCallError';
    this.status = status;
    this.payload = payload;
  }
}

export type ApiParams = Record<string, unknown> | FormData;

function isForm(params: ApiParams): params is FormData {
  return typeof FormData !== 'undefined' && params instanceof FormData;
}

/** Calls the single Node API endpoint with the same action names as api.php. */
export async function api<T = Record<string, unknown>>(
  action: string,
  params: ApiParams = {},
  options: { signal?: AbortSignal; method?: string } = {},
): Promise<T> {
  const init: RequestInit = {
    method: options.method ?? 'POST',
    credentials: 'same-origin',
    signal: options.signal,
  };
  if (isForm(params)) {
    if (!params.has('action')) params.append('action', action);
    init.body = params;
  } else {
    init.headers = { 'content-type': 'application/json' };
    init.body = JSON.stringify({ ...params, action });
  }
  let response: Response;
  try {
    response = await fetch(`/api?action=${encodeURIComponent(action)}`, init);
  } catch (error) {
    throw new ApiCallError(error instanceof Error ? error.message : 'Network error.', 0);
  }
  const data = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || data.success === false) {
    throw new ApiCallError(
      String(data.error ?? `Request failed (HTTP ${response.status}).`),
      response.status,
      data,
    );
  }
  return data as T;
}

/** GET-style actions read their parameters from the query string. */
export async function apiGet<T = Record<string, unknown>>(
  action: string,
  params: Record<string, string | number | boolean> = {},
  options: { signal?: AbortSignal } = {},
): Promise<T> {
  const search = new URLSearchParams({ action, ...Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, String(value)]),
  ) });
  const response = await fetch(`/api?${search.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    signal: options.signal,
  });
  const data = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || data.success === false) {
    throw new ApiCallError(String(data.error ?? `Request failed (HTTP ${response.status}).`), response.status, data);
  }
  return data as T;
}

/** Uploads use FormData because the API accepts the exact legacy field names. */
export function apiForm<T = Record<string, unknown>>(
  action: string,
  form: FormData,
  options: { signal?: AbortSignal } = {},
): Promise<T> {
  return api<T>(action, form, options);
}

/** Builds a legacy-compatible GET URL for downloads and media exports. */
export function apiUrl(action: string, params: Record<string, string | number> = {}): string {
  const search = new URLSearchParams({ action, ...Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, String(value)]),
  ) });
  return `/api?${search.toString()}`;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
