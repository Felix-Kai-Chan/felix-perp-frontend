import { useCallback, useEffect, useRef, useState } from 'react';

import {
  fetchAccount,
  fetchDeposits,
  fetchLedger,
  type AccountResponse,
  type DepositEntry,
  type LedgerEntry,
} from '../services/tradeApi';

/** 账户资金桶轮询间隔。 */
const ACCOUNT_POLL_MS = 15_000;
/** 资金流水轮询间隔。 */
const LEDGER_POLL_MS = 30_000;

function visible() {
  return document.visibilityState === 'visible';
}

/**
 * 账户资金桶（GET /api/account?user=...）。
 * 金额字段均为 USDT 1e18 整数字符串；前端只展示、不做链上运算。
 * 无地址时保持空闲（不请求）。
 */
export function useAccount(user: string | null): {
  data: AccountResponse | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [data, setData] = useState<AccountResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const inflightRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (!user || inflightRef.current) return;
    const controller = new AbortController();
    inflightRef.current = controller;
    setLoading(true);
    try {
      const next = await fetchAccount(user, controller.signal);
      if (!mountedRef.current || controller.signal.aborted) return;
      setData(next);
      setError(null);
    } catch (err) {
      if (!mountedRef.current || controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current && !controller.signal.aborted) setLoading(false);
      if (inflightRef.current === controller) inflightRef.current = null;
    }
  }, [user]);

  useEffect(() => {
    mountedRef.current = true;
    setData(null);
    void load();

    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      if (visible() && user) void load();
    }, ACCOUNT_POLL_MS);

    const onVisibility = () => {
      if (visible() && user) void load();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', onVisibility);
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      inflightRef.current?.abort();
      inflightRef.current = null;
    };
  }, [load, user]);

  const reload = useCallback(() => {
    if (user) void load();
  }, [load, user]);

  return { data, loading, error, reload };
}

/**
 * 资金流水（GET /api/ledger?user=...&limit=）。
 * 记录充值/冻结/成交转入/释放，按 id 倒序（最新在前）。
 */
export function useLedger(user: string | null): {
  data: LedgerEntry[];
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [data, setData] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const inflightRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (!user || inflightRef.current) return;
    const controller = new AbortController();
    inflightRef.current = controller;
    setLoading(true);
    try {
      const next = await fetchLedger(user, 50, controller.signal);
      if (!mountedRef.current || controller.signal.aborted) return;
      setData(next.entries);
      setError(null);
    } catch (err) {
      if (!mountedRef.current || controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current && !controller.signal.aborted) setLoading(false);
      if (inflightRef.current === controller) inflightRef.current = null;
    }
  }, [user]);

  useEffect(() => {
    mountedRef.current = true;
    setData([]);
    void load();

    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      if (visible() && user) void load();
    }, LEDGER_POLL_MS);

    const onVisibility = () => {
      if (visible() && user) void load();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', onVisibility);
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      inflightRef.current?.abort();
      inflightRef.current = null;
    };
  }, [load, user]);

  const reload = useCallback(() => {
    if (user) void load();
  }, [load, user]);

  return { data, loading, error, reload };
}

/**
 * 链上充值记录（GET /api/deposits?user=...&limit=）。
 * 审计视图：含 tx hash / 区块号 / 金额（1e18）/ 时间。
 */
export function useDeposits(user: string | null): {
  data: DepositEntry[];
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [data, setData] = useState<DepositEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const inflightRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (!user || inflightRef.current) return;
    const controller = new AbortController();
    inflightRef.current = controller;
    setLoading(true);
    try {
      const next = await fetchDeposits(user, 50, controller.signal);
      if (!mountedRef.current || controller.signal.aborted) return;
      setData(next.deposits);
      setError(null);
    } catch (err) {
      if (!mountedRef.current || controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current && !controller.signal.aborted) setLoading(false);
      if (inflightRef.current === controller) inflightRef.current = null;
    }
  }, [user]);

  useEffect(() => {
    mountedRef.current = true;
    setData([]);
    void load();

    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      if (visible() && user) void load();
    }, 60_000);

    const onVisibility = () => {
      if (visible() && user) void load();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', onVisibility);
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      inflightRef.current?.abort();
      inflightRef.current = null;
    };
  }, [load, user]);

  const reload = useCallback(() => {
    if (user) void load();
  }, [load, user]);

  return { data, loading, error, reload };
}
