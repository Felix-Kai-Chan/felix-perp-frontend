/**
 * 登录会话存取（localStorage）。token 与"签发它的钱包地址"绑定，避免切换账户后
 * 复用旧账户 token 造成串号。与 apiClient / authApi 解耦。
 */
interface StoredAuth { address: string; token: string; }

const AUTH_KEY = 'felix.auth.session';
const LEGACY_KEY = 'felix.auth.token';

let currentWallet: string | null = null;

export function setCurrentWalletAddress(address: string | null): void {
  currentWallet = address ? address.toLowerCase() : null;
}

function read(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuth>;
    if (!parsed || typeof parsed.token !== 'string' || typeof parsed.address !== 'string') return null;
    return { address: parsed.address, token: parsed.token };
  } catch {
    return null;
  }
}

export function getTokenAddress(): string | null {
  return read()?.address ?? null;
}

export function getToken(address?: string | null): string | null {
  const auth = read();
  if (!auth) return null;
  if (address && auth.address.toLowerCase() !== address.toLowerCase()) return null;
  return auth.token;
}

export function getCurrentToken(): string | null {
  return getToken(currentWallet);
}

export function setToken(token: string, address?: string): void {
  const addr = address ?? currentWallet ?? '';
  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify({ address: addr, token }));
    localStorage.removeItem(LEGACY_KEY);
  } catch { /* ignore */ }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem(LEGACY_KEY);
  } catch { /* ignore */ }
}
