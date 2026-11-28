import type { Candle, RealtimeTicker } from './marketApi';

export type TickerData = RealtimeTicker;

/**
 * FELIX 行情 WebSocket 客户端（与 CEX 市场端 1:1 协议）。
 *
 * 协议：
 *  - 订阅：{"method":"SUBSCRIBE","params":["kline_1m@BTC-PERP"]}
 *  - 取消：{"method":"UNSUBSCRIBE","params":["kline_1m@BTC-PERP"]}
 *  - 服务推送 K 线：{"type":"kline","symbol":"BTC-PERP","interval":"1m","data":{...Kline...}}
 *
 * 单例连接、引用计数订阅、断线指数退避重连并恢复订阅。
 * 数据仅用于图表展示，不写入任何交易链路。
 */
const WS_PATH = '/ws/market';

function toWsUrl(): string {
  const base = (import.meta.env.VITE_FELIX_API_BASE as string | undefined) ?? '';
  if (base) {
    const host = base.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${host}${WS_PATH}`;
  }
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}${WS_PATH}`;
}

export interface KlineMessage {
  type: 'kline';
  symbol: string;
  interval: string;
  data: {
    symbol: string;
    interval: string;
    open_time: string;
    close_time: string;
    open: string;
    high: string;
    low: string;
    close: string;
    volume: string;
    quote_volume: string;
    trade_count: number;
    is_closed: boolean;
  };
  timestamp: string;
}

function klineToCandle(m: KlineMessage): Candle {
  return {
    t: new Date(m.data.open_time).getTime(),
    o: m.data.open,
    h: m.data.high,
    l: m.data.low,
    c: m.data.close,
    v: m.data.volume,
  };
}

type ChannelHandlers = Set<(payload: any) => void>;

export class MarketWS {
  private url: string;
  private ws: WebSocket | null = null;
  private handlers = new Map<string, ChannelHandlers>(); // channel -> handler set
  private pending = new Set<string>(); // channels awaiting ack on reconnect
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelay = 1_000;
  private closing = false;

  constructor() {
    this.url = toWsUrl();
  }

  /** 订阅 K 线频道，如 "kline_1m@BTC-PERP"。 */
  subscribe(channel: string, handler: (candle: Candle) => void): void {
    let set = this.handlers.get(channel);
    if (!set) {
      set = new Set();
      this.handlers.set(channel, set);
      this.pending.add(channel);
    }
    set.add(handler);
    // A later subscription must reactivate the singleton after route changes or
    // React StrictMode temporarily unsubscribes the last handler.
    if (this.closing) {
      this.closing = false;
      this.reconnectDelay = 1_000;
    }
    this.ensureConnected();
    this.sendSubscribe(channel);
  }

  /** 取消订阅。 */
  unsubscribe(channel: string, handler?: (candle: Candle) => void): void {
    const set = this.handlers.get(channel);
    if (!set) {
      return;
    }
    if (handler) {
      set.delete(handler);
    } else {
      set.clear();
    }
    if (set.size === 0) {
      this.handlers.delete(channel);
      this.pending.delete(channel);
      this.sendUnsubscribe(channel);
    }
    if (this.handlers.size === 0) {
      this.close();
    }
  }

  /** 订阅 Ticker 推送，如 "ticker@BTCUSDT"。 */
  subscribeTicker(symbol: string, handler: (ticker: TickerData) => void): void {
    this.subscribe(`ticker@${symbol}`, handler as (payload: any) => void);
  }

  /** 取消 Ticker 推送。 */
  unsubscribeTicker(symbol: string, handler?: (ticker: TickerData) => void): void {
    this.unsubscribe(`ticker@${symbol}`, handler as (payload: any) => void);
  }

  close(): void {
    this.closing = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  private ensureConnected(): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      return;
    }
    if (this.ws?.readyState === WebSocket.CONNECTING) {
      return;
    }
    this.connect();
  }

  private connect(): void {
    if (this.closing) {
      return;
    }
    const socket = new WebSocket(this.url);
    this.ws = socket;
    socket.binaryType = 'arraybuffer';
    socket.onopen = () => {
      // Ignore events from a socket that has already been replaced.
      if (this.ws !== socket) {
        return;
      }
      this.reconnectDelay = 1_000;
      // 重连后重新订阅所有还在用的频道。
      for (const channel of this.handlers.keys()) {
        this.pending.add(channel);
        this.sendSubscribe(channel);
      }
    };
    socket.onmessage = (event) => {
      if (this.ws !== socket) {
        return;
      }
      let payload: any;
      try {
        payload = JSON.parse(typeof event.data === 'string' ? event.data : new TextDecoder().decode(event.data));
      } catch {
        return;
      }
      if (payload.type === 'kline' && payload.symbol && payload.interval && payload.data) {
        const channel = `kline_${payload.interval}@${payload.symbol}`;
        const candle = klineToCandle(payload);
        const set = this.handlers.get(channel);
        if (set) {
          for (const handler of set) {
            try {
              handler(candle);
            } catch {
              /* handler 抛异常不应中断其他订阅者 */
            }
          }
        }
      }
      if (payload.type === 'ticker' && payload.symbol && payload.data) {
        const channel = `ticker@${payload.symbol}`;
        const set = this.handlers.get(channel);
        if (set) {
          for (const handler of set) {
            try {
              handler(payload.data as TickerData);
            } catch {
              /* handler 抛异常不应中断其他订阅者 */
            }
          }
        }
      }
    };
    socket.onerror = () => {
      // onclose 会处理重连；这里不做额外处理。
    };
    socket.onclose = () => {
      if (this.ws !== socket) {
        return;
      }
      this.ws = null;
      if (this.closing || this.handlers.size === 0) {
        return;
      }
      this.reconnect();
    };
  }

  private reconnect(): void {
    if (this.closing || this.handlers.size === 0) {
      return;
    }
    if (this.reconnectTimer) {
      return;
    }
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectDelay);
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30_000);
  }

  private sendSubscribe(channel: string): void {
    this.sendJson({ method: 'SUBSCRIBE', params: [channel] });
  }

  private sendUnsubscribe(channel: string): void {
    this.sendJson({ method: 'UNSUBSCRIBE', params: [channel] });
  }

  private sendJson(payload: any): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }
}

export const marketWS = new MarketWS();
