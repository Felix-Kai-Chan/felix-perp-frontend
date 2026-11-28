import { API_BASE } from '../config/api';

/**
 * Minimal JSON client for the FELIX Perp API.
 *
 * Stage 1 ships the client contract only: nothing calls it yet, so no request
 * is made and the backend stays untouched. Later stages (markets, trade,
 * portfolio) reuse this helper instead of hand-rolling fetch calls.
 */
export async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { Accept: 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    const detail = body.trim();
    throw new Error(detail || `FELIX API ${path} failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}
