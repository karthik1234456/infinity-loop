export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta: Record<string, unknown>;
  errors?: Record<string, string[]>;
}

export class ApiError extends Error {
  status: number;
  errors: Record<string, string[]>;

  constructor(message: string, status = 0, errors: Record<string, string[]> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export interface WakeState {
  waking: boolean;
  attempt: number;
  maxAttempts: number;
}

type WakeListener = (state: WakeState) => void;
const wakeListeners = new Set<WakeListener>();

export function subscribeWakeState(listener: WakeListener): () => void {
  wakeListeners.add(listener);
  return () => wakeListeners.delete(listener);
}

function notifyWakeState(state: WakeState) {
  for (const listener of wakeListeners) {
    listener(state);
  }
}

const TOKEN_KEY = 'consortiumiq_token';
const USER_KEY = 'consortiumiq_user';
const ORG_KEY = 'consortiumiq_org';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredSession(token: string, user: unknown, org: unknown): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  localStorage.setItem(ORG_KEY, JSON.stringify(org ?? null));
}

export function clearStoredSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(ORG_KEY);
}

export function getStoredUserJson<T>(): T | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function getStoredOrgJson<T>(): T | null {
  const raw = localStorage.getItem(ORG_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export const API_BASE_URL: string = (
  (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '/api/v1'
).replace(/\/+$/, '');

const REQUEST_TIMEOUT_MS = 30_000;
const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [1000, 2000, 4000];

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuthRedirect?: boolean } = {},
): Promise<{ data: T; message: string; meta: Record<string, unknown> }> {
  const { skipAuthRedirect, ...fetchOpts } = options;
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...((fetchOpts.headers as Record<string, string>) ?? {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response | null = null;
  let lastNetworkError: unknown = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      response = await fetchWithTimeout(`${API_BASE_URL}${path}`, {
        ...fetchOpts,
        headers,
      });

      if (!isRetryableStatus(response.status) || attempt === MAX_RETRIES) {
        if (attempt > 0) {
          notifyWakeState({ waking: false, attempt: 0, maxAttempts: MAX_RETRIES });
        }
        break;
      }
    } catch (err) {
      lastNetworkError = err;
      if (attempt === MAX_RETRIES) {
        notifyWakeState({ waking: false, attempt: 0, maxAttempts: MAX_RETRIES });
        throw new ApiError(
          'Unable to reach the consortium server after retries. Please try again.',
          0,
        );
      }
    }

    notifyWakeState({
      waking: true,
      attempt: attempt + 1,
      maxAttempts: MAX_RETRIES,
    });
    await sleep(RETRY_DELAYS_MS[attempt] ?? 2000);
  }

  if (!response) {
    notifyWakeState({ waking: false, attempt: 0, maxAttempts: MAX_RETRIES });
    throw new ApiError(
      lastNetworkError instanceof Error
        ? lastNetworkError.message
        : 'Network request failed.',
      0,
    );
  }

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (
    response.status === 401 &&
    !skipAuthRedirect &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/register')
  ) {
    clearStoredSession();
    throw new ApiError(payload?.message || 'Session expired. Reconnecting…', 401);
  }

  if (!response.ok || !payload?.success) {
    const fieldMsgs = payload?.errors
      ? Object.values(payload.errors).flat().join(' ')
      : '';
    const msg = fieldMsgs
      ? `${payload?.message || 'Validation failed.'} ${fieldMsgs}`
      : payload?.message || `Request failed (${response.status})`;
    throw new ApiError(msg, response.status, payload?.errors ?? {});
  }

  return {
    data: payload.data,
    message: payload.message,
    meta: payload.meta ?? {},
  };
}

export async function rawProbeRequest(path: string): Promise<{
  status: number;
  body: unknown;
}> {
  const token = getStoredToken();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetchWithTimeout(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers,
  });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, body };
}
