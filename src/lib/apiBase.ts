// In the browser (Vite dev/build served by server.ts), '/api/...' resolves on the same origin.
// On static hosts without server.ts (e.g. Netlify) or Capacitor Android builds,
// set VITE_API_BASE_URL to your deployed backend URL (e.g. Cloud Run).
const rawBase = (
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_BASE_URL) ||
  ''
)
  .trim()
  .replace(/\/+$/, '');
const isPlaceholderBase = !rawBase || rawBase.includes('your-app-xxxxx.run.app');
export const API_BASE_URL: string = isPlaceholderBase ? '' : rawBase;

let cachedGeminiTrue: boolean = false;
let inFlightGeminiCheck: Promise<boolean> | null = null;
let lastFalseCheckAt = 0;

export async function checkGeminiConfigured(baseUrl: string = API_BASE_URL): Promise<boolean> {
  if (cachedGeminiTrue) return true;
  if (inFlightGeminiCheck) return inFlightGeminiCheck;
  if (lastFalseCheckAt && Date.now() - lastFalseCheckAt < 3_000) {
    return false;
  }

  inFlightGeminiCheck = fetch(`${baseUrl}/api/health`, { cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const configured = Boolean(data && data.geminiConfigured === true);
      if (configured) {
        cachedGeminiTrue = true;
      } else {
        lastFalseCheckAt = Date.now();
      }
      return configured;
    })
    .catch(() => {
      lastFalseCheckAt = Date.now();
      return false;
    })
    .finally(() => {
      inFlightGeminiCheck = null;
    });

  return inFlightGeminiCheck;
}

export const checkAiConfigured = checkGeminiConfigured;

export interface ApiJsonResult<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
  isStaticHostError?: boolean;
}

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504 || status === 408;
}

/**
 * Fetches JSON from an API route with timeout, single automatic retry for transient
 * network/cold-start errors, and clear detection when a static host returns HTML instead of JSON.
 */
export async function fetchApiJson<T = any>(
  path: string,
  init: RequestInit = {},
  options?: { timeoutMs?: number; retries?: number; baseUrl?: string }
): Promise<ApiJsonResult<T>> {
  const baseUrl = (options?.baseUrl ?? API_BASE_URL).replace(/\/+$/, '');
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const timeoutMs = options?.timeoutMs ?? 12_000;
  const maxRetries = options?.retries ?? 1;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const headers = new Headers(init.headers || {});
      if (!headers.has('Accept')) headers.set('Accept', 'application/json');
      const res = await fetch(url, {
        ...init,
        headers,
        cache: 'no-store',
        signal: controller?.signal ?? init.signal,
      });
      if (timer) clearTimeout(timer);

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        const isHtml = contentType.includes('text/html');
        if (attempt < maxRetries && isRetryableStatus(res.status)) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        return {
          ok: false,
          status: res.status,
          data: null,
          isStaticHostError: isHtml,
          error: isHtml
            ? 'This site link does not have a live backend server attached. Open the full app URL or configure VITE_API_BASE_URL.'
            : 'Unable to reach the sign-in service. Please try again.',
        };
      }

      const data = (await res.json()) as T;
      if (!res.ok) {
        if (attempt < maxRetries && isRetryableStatus(res.status)) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        const errMsg =
          (data as any)?.error || `Request failed (HTTP ${res.status}). Please try again.`;
        return { ok: false, status: res.status, data, error: errMsg };
      }

      return { ok: true, status: res.status, data };
    } catch {
      if (timer) clearTimeout(timer);
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      return {
        ok: false,
        status: 0,
        data: null,
        error: 'Could not reach the sign-in service. Check your connection and tap Retry.',
      };
    }
  }

  return {
    ok: false,
    status: 0,
    data: null,
    error: 'Could not reach the sign-in service. Please try again.',
  };
}
