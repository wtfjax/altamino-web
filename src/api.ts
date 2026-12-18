import { canSignIn, direct } from './runtime';

let csrf = '';
export const setCsrf = (value: string) => { csrf = value; };
export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: number) { super(message); }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const startedWith = csrf;
  if (direct) {
    if (path === '/auth/login' && !canSignIn) throw new ApiError('Esta página permite apenas a leitura pública.', 403);
    const { invoke, disconnect } = await import('./direct');
    const { data, status } = await invoke(path, options.method || 'GET', options.body, startedWith, options.signal);
    if (status === 401 && startedWith && startedWith === csrf && path !== '/auth/login') {
      csrf = '';
      disconnect();
      window.dispatchEvent(new Event('aa-session-ended'));
    }
    if (status < 200 || status >= 300) throw new ApiError(data?.error || 'Não foi possível concluir a ação.', status, data?.code);
    if (path === '/auth/logout') { csrf = ''; disconnect(); }
    return data;
  }
  const response = await fetch(`/api${path}`, {
    method: options.method || 'GET', credentials: 'same-origin', cache: 'no-store',
    headers: { ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
    body: options.body === undefined ? undefined : JSON.stringify(options.body), signal: options.signal,
  });
  let data;
  try { data = await response.json(); } catch { throw new ApiError('O servidor web não respondeu corretamente.', response.status); }
  if (response.status === 401 && startedWith && startedWith === csrf && path !== '/auth/login') {
    csrf = '';
    window.dispatchEvent(new Event('aa-session-ended'));
  }
  if (!response.ok) throw new ApiError(data.error || 'Não foi possível concluir a ação.', response.status, data.code);
  return data;
}

export function safeUrl(value?: string | null): string | undefined {
  if (!value) return;
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* Mídia inválida não é renderizada. */ }
}
