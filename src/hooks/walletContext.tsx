import { createContext, useContext, useEffect, type ReactNode } from 'react';

import { useWallet, type WalletState } from './useWallet';
import { setCurrentWalletAddress } from '../services/authToken';

/** 全局钱包上下文：只创建一份 useWallet，导航/各页面共享，避免多实例不同步。 */
const WalletCtx = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const wallet = useWallet();
  // 同步当前地址给 apiClient：token 仅在与当前钱包一致时才发送，切换账户不串号。
  useEffect(() => {
    setCurrentWalletAddress(wallet.address);
  }, [wallet.address]);
  return <WalletCtx.Provider value={wallet}>{children}</WalletCtx.Provider>;
}

export function useSharedWallet(): WalletState {
  const ctx = useContext(WalletCtx);
  if (!ctx) throw new Error('useSharedWallet must be used within <WalletProvider>');
  return ctx;
}
