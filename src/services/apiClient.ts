import { API_BASE } from '../config/api';
import { getCurrentToken } from './authToken';

/**
 * Minimal JSON client for the FELIX Perp API.
 * Attaches `Authorization: Bearer <token>` only when the stored token belongs to
 * the currently connected wallet, so switching accounts never leaks an old token.
 */
export async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  const token = getCurrentToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    const detail = body.trim();
    throw new Error(detail || `FELIX API ${path} failed with status ${response.status}`);
  }
  return (await response.json()) as T;
}
