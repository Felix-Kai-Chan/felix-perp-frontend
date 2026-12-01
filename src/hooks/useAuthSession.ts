import { useEffect, useRef, useState } from 'react';

import { useSharedWallet } from './walletContext';
import { getAuthStatus, getNonce, login, loginMessage, toChecksumAddress } from '../services/authApi';
import { getToken, setToken } from '../services/authToken';

/**
 * 只读接口鉴权会话：当后端要求鉴权（/api/auth/status.required）且钱包已连接时，
 * 自动完成「取 nonce → 钱包 personal_sign → 换 token」流程，并持久化 token。
 * 鉴权关闭时不做任何事（不弹签名，保持原有体验）。
 */
export function useAuthSession(): void {
  const wallet = useSharedWallet();
  const [required, setRequired] = useState<boolean | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    let cancelled = false;
    getAuthStatus()
      .then((s) => {
        if (!cancelled) setRequired(s.required);
      })
      .catch(() => {
        if (!cancelled) setRequired(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (required !== true) return;
    if (wallet.status !== 'connected' || !wallet.address) return;
    if (getToken(wallet.address)) return;
    if (busy.current) return;
    busy.current = true;
    const address = wallet.address;
    void (async () => {
      try {
        const n = await getNonce();
        const msg = loginMessage(toChecksumAddress(address), n.chain_id, n.nonce, n.issued_at);
        const signature = await wallet.signMessage(msg);
        const res = await login(address, n.nonce, signature);
        setToken(res.token, address);
        // 让后续所有读取在带 token 的情况下重新拉取一次。
        window.location.reload();
      } catch (err) {
        console.warn('[auth] sign-in failed:', err);
      } finally {
        busy.current = false;
      }
    })();
  }, [required, wallet.status, wallet.address, wallet.signMessage]);
}
