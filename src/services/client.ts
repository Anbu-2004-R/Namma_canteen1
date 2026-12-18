import { auth } from '../lib/firebase';

/**
 * Standard API error envelope from Blueprint Section 10 / 25:
 * { code, message, details }
 */
export interface ApiErrorEnvelope {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface DataClientConfig {
  mode: 'rest' | 'demo-local' | 'supabase';
  baseUrl?: string;
}

export const defaultClientConfig: DataClientConfig = {
  mode: 'rest',
  baseUrl: '/api/v1',
};

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(code: string, message: string, status: number, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/** Opaque session token kept strictly in JS memory — never persisted to localStorage/sessionStorage. */
let inMemorySessionToken: string | null = null;

export function setSessionToken(token: string | null): void {
  inMemorySessionToken = token && token.trim().length > 0 ? token.trim() : null;
}

export function getInMemorySessionToken(): string | null {
  return inMemorySessionToken;
}

/** Resolves the active Bearer credential (in-memory opaque session or on-demand Firebase ID token). */
export async function getActiveAuthToken(): Promise<string | null> {
  if (inMemorySessionToken) return inMemorySessionToken;
  if (auth.currentUser) {
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }
  return null;
}

/** Generates a client-side idempotency key for checkout and wallet writes (FR-40, FR-H16). */
export function createIdempotencyKey(prefix = 'nc'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string;
  tokenOverride?: string | null;
  skipAuth?: boolean;
  signal?: AbortSignal;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { method = 'GET', body, idempotencyKey, tokenOverride, skipAuth = false, signal } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  if (!skipAuth) {
    const token = tokenOverride !== undefined ? tokenOverride : await getActiveAuthToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const base = defaultClientConfig.baseUrl ?? '/api/v1';
  const url = path.startsWith('http') || path.startsWith('/api/') ? path : `${base}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 'Unable to reach the canteen server. Check your connection.', 0);
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const env = (parsed && typeof parsed === 'object' ? parsed : {}) as Partial<ApiErrorEnvelope>;
    throw new ApiError(
      env.code || 'INTERNAL_ERROR',
      env.message || `Request failed (${response.status}).`,
      response.status,
      env.details,
    );
  }

  return parsed as T;
}
