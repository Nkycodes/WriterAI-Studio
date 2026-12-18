const TOKEN_KEY = 'writerai_jwt_token';

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api').trim().replace(/\/+$/, '');

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (RAW_API_BASE.endsWith('/api') && normalizedPath.startsWith('/api/')) {
    return `${RAW_API_BASE}${normalizedPath.slice(4)}`;
  }
  if (RAW_API_BASE.endsWith('/api') && normalizedPath === '/api') {
    return RAW_API_BASE;
  }
  return `${RAW_API_BASE}${normalizedPath}`;
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(buildApiUrl(path), {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      'Unable to reach authentication server. Please verify your network connection and backend availability.',
      0,
      'NETWORK_ERROR'
    );
  }

  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }

  if (!response.ok) {
    const errObj = data as { detail?: string | { message?: string; code?: string }; message?: string } | null;
    let message = `Request failed (${response.status})`;
    let code: string | undefined;
    if (errObj?.detail && typeof errObj.detail === 'object') {
      message = errObj.detail.message || message;
      code = errObj.detail.code;
    } else if (typeof errObj?.detail === 'string') {
      message = errObj.detail;
    } else if (errObj?.message) {
      message = errObj.message;
    }
    throw new ApiError(message, response.status, code);
  }

  return data as T;
}
