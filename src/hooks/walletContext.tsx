import { createContext, useContext, type ReactNode } from 'react';

import { useWallet, type WalletState } from './useWallet';

/**
 * 全局钱包上下文：整个应用只创建一份 useWallet 实例，
 * 导航栏与各页面共享同一份连接状态，避免多实例导致"某处已连、某处未连"的不同步。
 */
const WalletCtx = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const wallet = useWallet();
  return <WalletCtx.Provider value={wallet}>{children}</WalletCtx.Provider>;
}

export function useSharedWallet(): WalletState {
  const ctx = useContext(WalletCtx);
  if (!ctx) throw new Error('useSharedWallet must be used within <WalletProvider>');
  return ctx;
}
