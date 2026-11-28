import { useCallback, useEffect, useRef, useState } from 'react';

import {
  cancelOrder,
  fetchDepth,
  fetchMargin,
  fetchPrice,
  listFills,
  listOrders,
  type DepthResponse,
  type FillView,
  type ListFillsParams,
  type ListOrdersParams,
  type MarginPosition,
  type MarginResponse,
  type OrderView,
  type PriceResponse,
} from '../services/tradeApi';

/** 深度轮询间隔：订单簿变动频繁，3s 刷新一次。 */
const DEPTH_POLL_MS = 3_000;
/** 保证金与持仓轮询间隔：不高频读取账户接口。 */
const MARGIN_POLL_MS = 15_000;
/** 订单与成交轮询间隔。 */
const ORDER_POLL_MS = 10_000;

function visible() {
  return document.visibilityState === 'visible';
}

/**
 * BTC-PERP 订单簿深度（GET /api/depth）。
 * 数据来自后端撮合器当前买卖盘，不做任何前端合成。
 */
export function useOrderBook(): {
  data: DepthResponse | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [data, setData] = useState<DepthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const inflightRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (inflightRef.current) return;
    const controller = new AbortController();
    inflightRef.current = controller;
    setLoading(true);
    try {
      const next = await fetchDepth(controller.signal);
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
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void load();

    const schedule = () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        if (visible()) void load();
      }, DEPTH_POLL_MS);
    };
    schedule();

    const onVisibility = () => {
      if (visible()) void load();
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
  }, [load]);

  const reload = useCallback(() => {
    void load();
  }, [load]);

  return { data, loading, error, reload };
}

/**
 * 可信 Mark Price（GET /api/price）。
 * 仅由链上 MarkPriceOracle 提供；Oracle 未配置或过期时后端返回 503，这里如实暴露错误。
 */
export function useMarkPrice(): {
  data: PriceResponse | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [data, setData] = useState<PriceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const inflightRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (inflightRef.current) return;
    const controller = new AbortController();
    inflightRef.current = controller;
    setLoading(true);
    try {
      const next = await fetchPrice(controller.signal);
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
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void load();

    timerRef.current = window.setInterval(() => {
      if (visible()) void load();
    }, MARGIN_POLL_MS);

    const onVisibility = () => {
      if (visible()) void load();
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
  }, [load]);

  const reload = useCallback(() => {
    void load();
  }, [load]);

  return { data, loading, error, reload };
}

/**
 * 账户保证金与持仓（GET /api/margin）。
 * 金额字段为 USDT 1e18 字符串，价格/数量为 1e8 浮点；前端只做展示转换，不做链上运算。
 */
export function useMargin(): {
  data: MarginResponse | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [data, setData] = useState<MarginResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const inflightRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (inflightRef.current) return;
    const controller = new AbortController();
    inflightRef.current = controller;
    setLoading(true);
    try {
      const next = await fetchMargin(controller.signal);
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
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void load();

    const schedule = () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        if (visible()) void load();
      }, MARGIN_POLL_MS);
    };
    schedule();

    const onVisibility = () => {
      if (visible()) void load();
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
  }, [load]);

  const reload = useCallback(() => {
    void load();
  }, [load]);

  return { data, loading, error, reload };
}

/**
 * 用户当前委托（GET /api/orders?user=...）。
 * 需要钱包连接后的地址，无地址时保持空闲。
 */
export function useOrders(user: string | null): {
  data: OrderView[];
  cursor: string | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [data, setData] = useState<OrderView[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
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
      const next = await listOrders({ user, limit: 50 }, controller.signal);
      if (!mountedRef.current || controller.signal.aborted) return;
      setData(next.orders);
      setCursor(next.next_cursor ?? null);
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
    setCursor(null);
    void load();

    const schedule = () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        if (visible() && user) void load();
      }, ORDER_POLL_MS);
    };
    schedule();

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

  return { data, cursor, loading, error, reload };
}

/**
 * 用户历史成交（GET /api/fills?user=...）。
 * 用于 Recent Trades 面板展示账户真实成交；非全市场成交流（后端不提供公共成交流接口）。
 */
export function useFills(user: string | null): {
  data: FillView[];
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [data, setData] = useState<FillView[]>([]);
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
      const next = await listFills({ user, limit: 50 }, controller.signal);
      if (!mountedRef.current || controller.signal.aborted) return;
      setData(next.fills);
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

    const schedule = () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        if (visible() && user) void load();
      }, ORDER_POLL_MS);
    };
    schedule();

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
 * 撤单（DELETE /api/orders?id=...&maker=...&sig=...&nonce=...&expiry=...）。
 * 签名数据由调用方提供；调用后由后端返回结果再更新状态，前端不预删除订单。
 */
export function useCancelOrder(): {
  cancel: (params: {
    id: string;
    maker: string;
    sig: string;
    nonce: string;
    expiry: string;
  }) => Promise<{ ok: boolean; cancelled: string }>;
  loading: boolean;
  error: string | null;
} {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inflightRef = useRef<AbortController | null>(null);

  const cancel = useCallback(
    async (params: {
      id: string;
      maker: string;
      sig: string;
      nonce: string;
      expiry: string;
    }) => {
      if (inflightRef.current) throw new Error('cancel already in flight');
      const controller = new AbortController();
      inflightRef.current = controller;
      setLoading(true);
      setError(null);
      try {
        const result = await cancelOrder(params, controller.signal);
        if (!controller.signal.aborted) {
          setLoading(false);
          inflightRef.current = null;
          return result;
        }
        throw new Error('request aborted');
      } catch (err) {
        if (!controller.signal.aborted) {
          setLoading(false);
          inflightRef.current = null;
          setError(err instanceof Error ? err.message : String(err));
        }
        throw err;
      }
    },
    [],
  );

  return { cancel, loading, error };
}

export type {
  DepthResponse,
  MarginPosition,
  MarginResponse,
  OrderView,
  FillView,
  ListOrdersParams,
  ListFillsParams,
};
