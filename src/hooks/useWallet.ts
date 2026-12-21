import { useCallback, useEffect, useRef, useState } from 'react';

import { CHAIN_ID } from '../config/trade';
import { clearToken } from '../services/authToken';

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
  isMetaMask?: boolean;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

export type WalletStatus = 'unavailable' | 'disconnected' | 'connecting' | 'connected' | 'wrongChain';

export interface TypedDataPayload {
  domain: Record<string, unknown>;
  types: Record<string, Array<{ name: string; type: string }>>;
  primaryType: string;
  message: Record<string, unknown>;
}

export interface WalletState {
  status: WalletStatus;
  address: string | null;
  chainId: number | null;
  error: string | null;
  hasProvider: boolean;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  switchAccount: () => Promise<void>;
  signTypedData: (payload: TypedDataPayload) => Promise<string>;
  signMessage: (message: string) => Promise<string>;
}

function getProvider(): Eip1193Provider | null {
  if (typeof window === 'undefined') return null;
  return window.ethereum ?? null;
}

function toChainId(raw: unknown): number | null {
  if (typeof raw !== 'string' || !raw) return null;
  const parsed = Number.parseInt(raw, raw.startsWith('0x') ? 16 : 10);
  return Number.isFinite(parsed) ? parsed : null;
}

const DISMISS_KEY = 'felix.wallet.dismissed';
function isDismissed(): boolean {
  try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
}
function setDismissed(v: boolean): void {
  try { if (v) localStorage.setItem(DISMISS_KEY, '1'); else localStorage.removeItem(DISMISS_KEY); } catch { /* ignore */ }
}

/**
 * EIP-1193 钱包连接（MetaMask / 兼容注入钱包）。
 *
 * - 只做连接、账户与链状态读取、eth_signTypedData_v4 签名；
 * - 不持有、不请求任何私钥，也不发送任何交易；
 * - 未注入钱包时 status 为 unavailable，下单面板展示不可用状态。
 */
export function useWallet(): WalletState {
  const [status, setStatus] = useState<WalletStatus>('disconnected');
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasProvider, setHasProvider] = useState(false);

  const mountedRef = useRef(true);
  const addressRef = useRef<string | null>(null);
  const chainIdRef = useRef<number | null>(null);

  const applyAccount = useCallback((next: string | null) => {
    addressRef.current = next;
    setAddress(next);
    if (!next) {
      setStatus('disconnected');
      return;
    }
    setStatus(chainIdRef.current === CHAIN_ID ? 'connected' : 'wrongChain');
  }, []);

  const applyChain = useCallback((next: number | null) => {
    chainIdRef.current = next;
    setChainId(next);
    if (!addressRef.current) {
      setStatus('disconnected');
    } else {
      setStatus(next === CHAIN_ID ? 'connected' : 'wrongChain');
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const provider = getProvider();
    if (!provider) {
      setHasProvider(false);
      setStatus('unavailable');
      return () => {
        mountedRef.current = false;
      };
    }
    setHasProvider(true);

    const onAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0];
      if (!Array.isArray(accounts) || accounts.length === 0) {
        setDismissed(true);
        applyAccount(null);
        return;
      }
      setDismissed(false);
      applyAccount(String(accounts[0]));
    };

    const onChainChanged = (...args: unknown[]) => {
      applyChain(toChainId(args[0]));
    };

    provider.on?.('accountsChanged', onAccountsChanged);
    provider.on?.('chainChanged', onChainChanged);

    // 只做静默读取：不触发钱包弹窗。用户显式断开后（dismissed）不再自动恢复，
    // 否则“登出”在刷新后又被 eth_accounts 自动连回，体验很怪。
    if (!isDismissed()) {
      void provider
        .request({ method: 'eth_accounts' })
        .then((raw) => {
          if (!mountedRef.current) return;
          const accounts = Array.isArray(raw) ? raw : [];
          if (accounts.length > 0) {
            applyAccount(String(accounts[0]));
          }
        })
        .catch(() => undefined);
    }

    void provider
      .request({ method: 'eth_chainId' })
      .then((raw) => {
        if (!mountedRef.current) return;
        applyChain(toChainId(raw));
      })
      .catch(() => undefined);

    return () => {
      mountedRef.current = false;
      provider.removeListener?.('accountsChanged', onAccountsChanged);
      provider.removeListener?.('chainChanged', onChainChanged);
    };
  }, [applyAccount, applyChain]);

  const connect = useCallback(async () => {
    const provider = getProvider();
    if (!provider) {
      setStatus('unavailable');
      setError('wallet provider not installed');
      return;
    }
    setDismissed(false);
    setStatus('connecting');
    setError(null);
    try {
      const raw = await provider.request({ method: 'eth_requestAccounts' });
      const accounts = Array.isArray(raw) ? raw : [];
      if (accounts.length === 0) {
        setStatus('disconnected');
        return;
      }
      const chainRaw = await provider.request({ method: 'eth_chainId' });
      applyChain(toChainId(chainRaw));
      applyAccount(String(accounts[0]));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus('disconnected');
    }
  }, [applyAccount, applyChain]);

  const disconnect = useCallback(async (): Promise<void> => {
    const provider = getProvider();
    // 尽量撤销 MetaMask 对当前 dapp 的 eth_accounts 权限（兼容新版 MetaMask；旧版不支持则忽略）。
    try {
      if (provider) {
        const perms = await provider.request({ method: 'wallet_getPermissions' }).catch(() => null);
        const hasAccounts = Array.isArray(perms) && perms.some(
          (p: any) => p && p.capabilities && typeof p.capabilities === 'object' && 'eth_accounts' in p.capabilities
        );
        if (hasAccounts) {
          await provider.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] }).catch(() => undefined);
        }
      }
    } catch {
      // 权限撤销失败不阻断本地清空
    }

    // 清本地状态（并记住用户已显式断开，刷新后不再自动连回）
    setDismissed(true);
    addressRef.current = null;
    chainIdRef.current = null;
    setAddress(null);
    setChainId(null);
    clearToken();
    setStatus('disconnected');
    setError(null);
  }, []);

  const signTypedData = useCallback(async (payload: TypedDataPayload): Promise<string> => {
    const provider = getProvider();
    if (!provider) {
      throw new Error('wallet provider not installed');
    }
    const signer = addressRef.current;
    if (!signer) {
      throw new Error('wallet not connected');
    }
    // MetaMask 用“当前激活账户”签名，若与登录账户不一致会导致后端 maker mismatch。
    // 签名前先校验激活账户，避免签完才被 Go 拒绝。
    try {
      const accounts = await provider.request({ method: 'eth_accounts' }) as string[];
      const active = Array.isArray(accounts) ? accounts[0] : undefined;
      if (active && active.toLowerCase() !== signer.toLowerCase()) {
        throw new Error(`当前钱包激活账户 ${active} 与登录账户 ${signer} 不一致，请在钱包中切换到登录账户后重试。`);
      }
    } catch (e) {
      if (e instanceof Error && e.message.includes('不一致')) throw e;
      // eth_accounts 查询失败不阻断签名，交给后续流程
    }
    const signature = await provider.request({
      method: 'eth_signTypedData_v4',
      params: [signer, JSON.stringify(payload)],
    });
    if (typeof signature !== 'string' || !signature) {
      throw new Error('wallet returned an empty signature');
    }
    return signature;
  }, []);

  const signMessage = useCallback(async (message: string): Promise<string> => {
    const provider = getProvider();
    if (!provider) {
      throw new Error('wallet provider not installed');
    }
    const signer = addressRef.current;
    if (!signer) {
      throw new Error('wallet not connected');
    }
    const hexMessage = `0x${Array.from(new TextEncoder().encode(message), (b) => b.toString(16).padStart(2, '0')).join('')}`;
    const signature = await provider.request({ method: 'personal_sign', params: [hexMessage, signer] });
    if (typeof signature !== 'string' || !signature) {
      throw new Error('wallet returned an empty signature');
    }
    return signature;
  }, []);

  const switchAccount = useCallback(async (): Promise<void> => {
    const provider = getProvider();
    if (!provider) {
      setStatus('unavailable');
      setError('wallet provider not installed');
      return;
    }
    setError(null);
    setDismissed(false);
    try {
      // 强制打开 MetaMask 账户选择器（即使已连接也可换号）。
      await provider.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] });
      const raw = await provider.request({ method: 'eth_accounts' });
      const accounts = Array.isArray(raw) ? raw : [];
      if (accounts.length === 0) {
        addressRef.current = null;
        setAddress(null);
        setStatus('disconnected');
        return;
      }
      const chainRaw = await provider.request({ method: 'eth_chainId' });
      applyChain(toChainId(chainRaw));
      applyAccount(String(accounts[0]));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/denied|reject|cancel/i.test(msg)) setError(msg);
    }
  }, [applyAccount, applyChain]);

  return { status, address, chainId, error, hasProvider, connect, disconnect, switchAccount, signTypedData, signMessage };
}
