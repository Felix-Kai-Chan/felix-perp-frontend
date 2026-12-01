import { useCallback, useState, useEffect } from 'react';
import { ethers } from 'ethers';

import { loadTradeConfig } from '../config/trade';
import { fetchAccount } from '../services/tradeApi';

/** ERC20 approve 方法签名。 */
const ERC20_ABI = [
  'function approve(address spender, uint256 amount) external returns (bool)',
  'function allowance(address owner, address spender) external view returns (uint256)',
] as const;

/** FelixDealer deposit/withdraw 方法签名。 */
const DEALER_ABI = [
  'function deposit(uint256 amount) external',
  'function balances(address user) external view returns (uint256)',
] as const;

export type DepositStatus = 'idle' | 'approving' | 'depositing' | 'confirming' | 'success' | 'error';

export interface UseDepositReturn {
  dealerAddress: string | null;
  usdtAddress: string | null;
  usdtDecimals: number;
  status: DepositStatus;
  txHash: string | null;
  error: string | null;
  /** 当前链下可用保证金（USDT 人类单位），用于判断是否需要充值。 */
  availableUSDT: string;
  /** 执行充值：先 approve（如未授权）再 deposit。amount 为 USDT 人类单位字符串，如 "50"。 */
  deposit: (amountUSDT: string) => Promise<void>;
  reset: () => void;
}

/** 10 进制字符串 -> 1e18 整数字符串（USDT 6 位小数？此处按 1e18 口径，前端输入已为人类 USDT）。 */
function humanTo1e18(s: string): string {
  s = s.trim().replace(/,/g, '');
  if (s === '') return '0';
  const neg = s.startsWith('-');
  if (neg) s = s.slice(1);
  const [intPart = '', fracPart = ''] = s.split('.');
  const cleanInt = intPart.replace(/^0+/, '') || '0';
  const cleanFrac = (fracPart + '0'.repeat(18)).slice(0, 18);
  let result = cleanInt + cleanFrac;
  result = result.replace(/^0+/, '') || '0';
  return neg ? '-' + result : result;
}

function format1e18ToHuman(s: string | null | undefined, maxDecimals = 2): string {
  if (s == null || s === '') return '0';
  let v = String(s);
  const neg = v.startsWith('-');
  if (neg) v = v.slice(1);
  v = v.replace(/^0+/, '') || '0';
  if (v.length <= 18) {
    const fracPart = ('0'.repeat(18 - v.length) + v).slice(-18);
    const trimmed = fracPart.replace(/0+$/, '');
    return (neg ? '-' : '') + '0' + (trimmed ? '.' + trimmed.slice(0, maxDecimals) : '');
  }
  const intPart = v.slice(0, -18);
  const fracPart = v.slice(-18).replace(/0+$/, '');
  return (neg ? '-' : '') + intPart + (fracPart ? '.' + fracPart.slice(0, maxDecimals) : '');
}

/** 轮询间隔：等待 indexer 回灌链下余额。 */
const POLL_MS = 5000;
const MAX_POLL = 12; // 最多 60 秒

export function useDeposit(userAddr: string | null): UseDepositReturn {
  const [status, setStatus] = useState<DepositStatus>('idle');
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const config = loadTradeConfig();
  const dealerAddress = config?.verifyingContract ?? null; // FelixDealer
  const usdtAddress = config?.baseToken ?? null; // USDT (quote token)
  const usdtDecimals = 6; // USDT 标准 6 位，但前端交互按人类单位，合约只收 uint256 原始值

  const [availableUSDT, setAvailableUSDT] = useState('0');
  const [pollCount, setPollCount] = useState(0);

  // 轮询链下可用保证金，确认充值到账。
  useEffect(() => {
    if (status !== 'confirming' || !userAddr) return;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      try {
        const acct = await fetchAccount(userAddr);
        setAvailableUSDT(format1e18ToHuman(acct.available));
        if (BigInt(acct.available) > 0n) {
          setStatus('success');
          setPollCount(0);
          return;
        }
      } catch { /* ignore */ }
      if (pollCount >= MAX_POLL) {
        setStatus('error');
        setError('充值已发送，但余额未在 60 秒内到账，请稍后刷新页面或联系客服。');
        setPollCount(0);
        return;
      }
      setPollCount((c) => c + 1);
      timer = setTimeout(run, POLL_MS);
    };
    run();
    return () => { if (timer) clearTimeout(timer); };
  }, [status, pollCount]);

  const reset = () => {
    setStatus('idle'); setTxHash(null); setError(null); setPollCount(0);
  };

  const deposit = useCallback(async (amountUSDT: string) => {
    if (!window.ethereum) { setError('未检测到 MetaMask 等 EIP-1193 钱包'); return; }
    if (!dealerAddress || !usdtAddress) { setError('合约地址未配置，充值不可用'); return; }
    const amount1e18 = humanTo1e18(amountUSDT);
    if (BigInt(amount1e18) <= 0n) { setError('请输入大于 0 的充值金额'); return; }

    setError(null); setTxHash(null);
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const userAddr = await signer.getAddress();

      const usdt = new ethers.Contract(usdtAddress, ERC20_ABI, signer);
      const dealer = new ethers.Contract(dealerAddress, DEALER_ABI, signer);

      // 第一步：检查并执行 approve（如已授权足够额度可跳过）
      try {
        const allowance = await usdt.allowance(userAddr, dealerAddress);
        if (allowance < BigInt(amount1e18)) {
          setStatus('approving');
          const tx1 = await usdt.approve(dealerAddress, amount1e18);
          setTxHash(tx1.hash);
          await tx1.wait();
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        throw new Error(`USDT 授权失败：${msg}`);
      }

      // 第二步：deposit 到 FelixDealer
      setStatus('depositing');
      const tx2 = await dealer.deposit(amount1e18);
      setTxHash(tx2.hash);
      const receipt = await tx2.wait();
      if (!receipt || receipt.status !== 1) {
        throw new Error('deposit 交易上链失败');
      }

      // 第三步：等待 indexer 回灌链下余额
      setStatus('confirming');
      setPollCount(0);
      // 触发一次立即刷新
      try {
        const acct = await fetchAccount(userAddr);
        setAvailableUSDT(format1e18ToHuman(acct.available));
        if (BigInt(acct.available) > 0n) {
          setStatus('success');
        }
      } catch { /* 继续走轮询 */ }
    } catch (e) {
      setStatus('error');
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [dealerAddress, usdtAddress]);

  return { dealerAddress, usdtAddress, usdtDecimals, status, txHash, error, availableUSDT, deposit, reset };
}
