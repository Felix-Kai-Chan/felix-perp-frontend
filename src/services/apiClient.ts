import { API_BASES } from '../config/api';
import {
  getActiveBaseIndex,
  getHealthyBases,
  markBaseDown,
  setActiveBase,
  clearDownBases,
} from './apiEndpoint';
import { getCurrentToken } from './authToken';

const DEFAULT_TIMEOUT_MS = 12_000;

/** RequestInit plus an optional per-request timeout (ms). */
export interface FetchOptions extends RequestInit {
  timeoutMs?: number;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = getCurrentToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function isNetworkError(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  const m = String(err).toLowerCase();
  return (
    m.includes('failed to fetch') ||
    m.includes('network error') ||
    m.includes('timeout') ||
    m.includes('net::')
  );
}

function armTimeout(controller: AbortController, ms: number, external?: AbortSignal): () => void {
  const timer = setTimeout(() => controller.abort(), ms);
  let cleanup: () => void = () => clearTimeout(timer);
  if (external && !external.aborted) {
    const onAbort = () => controller.abort();
    external.addEventListener('abort', onAbort, { once: true });
    const outer = cleanup;
    cleanup = () => {
      outer();
      external.removeEventListener('abort', onAbort);
    };
  }
  return cleanup;
}

/**
 * 带端点自动切换的底层 fetch。
 *
 * 从当前活跃端点开始依次尝试：
 *   - 网络错误/超时/>=5xx：标记该端点暂时不可用，切下一个；
 *   - 4xx 等客户端错误：不切换，直接返回 Response 供调用方判断；
 *   - 2xx：把该端点设为活跃端点并返回。
 * 所有端点都失败后抛出最后一个错误。
 */
export async function fetchWithFailover(path: string, init: FetchOptions = {}): Promise<Response> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, headers = {}, ...rest } = init;
  const order = getHealthyBases().length ? getHealthyBases() : [...Array(API_BASES.length).keys()];
  order.sort((a, b) => {
    const cur = getActiveBaseIndex();
    if (a === cur) return -1;
    if (b === cur) return 1;
    return a - b;
  });

  let lastErr: unknown;
  for (const idx of order) {
    const base = API_BASES[idx];
    const url = base ? `${base}${path}` : path;
    const controller = new AbortController();
    const clear = armTimeout(controller, timeoutMs, rest.signal as AbortSignal | undefined);
    try {
      const res = await fetch(url, {
        ...rest,
        headers: { ...authHeaders(), ...headers },
        signal: controller.signal,
      });
      clear();

      if (!res.ok) {
        if (res.status >= 500) {
          markBaseDown(idx);
          lastErr = new Error(`HTTP ${res.status}`);
          continue;
        }
        return res;
      }

      setActiveBase(idx);
      clearDownBases();
      return res;
    } catch (err) {
      clear();
      if (isNetworkError(err)) {
        markBaseDown(idx);
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr ?? new Error('all API endpoints unreachable');
}

export async function fetchJson<T>(path: string, init?: FetchOptions): Promise<T> {
  const res = await fetchWithFailover(path, init ?? {});
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const detail = body.trim();
    throw new Error(detail || `FELIX API ${path} failed with status ${res.status}`);
  }
  return (await res.json()) as T;
}
