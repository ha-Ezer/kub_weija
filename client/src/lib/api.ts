import { getRefreshToken, getToken, setAccessTokens } from './session';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

function formatErrorMessage(data: unknown, fallback: string): string {
  if (typeof data === 'object' && data !== null && 'message' in data) {
    const m = (data as { message: unknown }).message;
    if (Array.isArray(m)) return m.map(String).join('; ');
    if (typeof m === 'string') return m;
  }
  return fallback;
}

async function tryRefreshAccessToken(): Promise<boolean> {
  const refresh = getRefreshToken();
  if (!refresh) return false;
  const res = await fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: refresh }),
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json().catch(() => ({})) : {};
  if (!res.ok) return false;
  const access = typeof data.accessToken === 'string' ? data.accessToken : '';
  const nextRefresh = typeof data.refreshToken === 'string' ? data.refreshToken : refresh;
  if (!access) return false;
  setAccessTokens(access, nextRefresh);
  return true;
}

export async function apiJson<T>(path: string, init: RequestInit = {}, allowRefresh = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body != null) {
    headers.set('Content-Type', 'application/json');
  }
  const t = getToken();
  if (t) headers.set('Authorization', `Bearer ${t}`);

  const res = await fetch(`/api${path}`, { ...init, headers });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json().catch(() => ({})) : {};

  if (!res.ok) {
    if (res.status === 401 && allowRefresh) {
      const refreshed = await tryRefreshAccessToken();
      if (refreshed) return apiJson<T>(path, init, false);
    }
    const msg = formatErrorMessage(data, res.statusText);
    throw new ApiError(msg || 'Request failed', res.status);
  }
  return data as T;
}

export async function downloadWithAuth(path: string, fallbackName: string): Promise<void> {
  const headers = new Headers();
  const t = getToken();
  if (t) headers.set('Authorization', `Bearer ${t}`);
  const res = await fetch(`/api${path}`, { headers });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || 'Download failed');
  }
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition');
  let name = fallbackName;
  const m = cd?.match(/filename="([^"]+)"/);
  if (m) name = m[1];
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
