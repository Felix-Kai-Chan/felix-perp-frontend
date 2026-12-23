import { useEffect, useMemo, useRef, useState } from 'react';
import { aiAssistantConfig } from '../../config/ai';
import { loadTradeConfig, tradeConfigFromBackend, type TradeConfig } from '../../config/trade';
import { fetchTradeConfig } from '../../services/tradeApi';
import { createOrderMessage, makeCancelTypedData, makeOrderTypedData, newOrderId, orderExpiry, parseFixed8, randomNonce } from '../../services/eip712';
import { getCurrentToken } from '../../services/authToken';
import { useVoice } from './useVoice';
import styles from './AiAssistant.module.css';
import { useSharedWallet } from '../../hooks/walletContext';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** ack 是占位气泡：第一段正文到达时会被顶掉 */
  ack?: boolean;
  streaming?: boolean;
  action?: string;
  result?: unknown;
  receipt?: Receipt;
};

/** 订单/写操作执行回执（确认后的结果卡片）。 */
interface Receipt {
  draftId: number;
  action: string;
  ok: boolean;
  mode?: string;
  status?: string;
  orderId?: string;
  clientOrderId?: string;
  txHash?: string;
  botId?: string;
  side?: string;
  qty?: string;
  price?: string;
  base?: string;
  error?: string;
}
type Draft = { id: number; action: string; status: string; params: Record<string, unknown>; say?: string; idem_key?: string; precheck?: Precheck | null };

interface Precheck {
  mark_price?: string | null;
  notional_usdt?: string;
  required_margin_usdt?: string;
  available_usdt?: string | null;
  est_liq_price?: string | null;
  current_liq_price?: string | null;
  post_avg_price?: string;
  post_qty?: string;
  leverage?: number;
  mmr_pct?: number;
  can_open?: boolean | null;
  price_in_range?: boolean;
  price_min_usdt?: string;
  price_max_usdt?: string;
}
type ServerMessage = Record<string, unknown>;

const MSG_KEY = 'felix-ai:messages';
const DRAFT_KEY = 'felix-ai:drafts';

let seq = 0;
const nextId = () => `m${Date.now()}_${seq++}`;

function loadSaved(): { messages: ChatMessage[]; drafts: Record<number, Draft> } {
  if (typeof window === 'undefined') return { messages: [], drafts: {} };
  try {
    const raw = sessionStorage.getItem(MSG_KEY);
    const d = sessionStorage.getItem(DRAFT_KEY);
    return {
      messages: raw ? (JSON.parse(raw) as ChatMessage[]) : [],
      drafts: d ? (JSON.parse(d) as Record<number, Draft>) : {},
    };
  } catch {
    return { messages: [], drafts: {} };
  }
}

function saveToStorage(messages: ChatMessage[], drafts: Record<number, Draft>) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(MSG_KEY, JSON.stringify(messages));
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(drafts));
  } catch {
    // ignore quota errors
  }
}

function AssistantOrb({ active }: { active: boolean }) {
  return (
    <svg
      className={[styles.orb, active ? styles.orbActive : ''].join(' ').trim()}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="orbCore" cx="50%" cy="42%" r="60%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="35%" stopColor="#a5b4fc" stopOpacity="0.85" />
          <stop offset="65%" stopColor="#6366f1" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#312e81" stopOpacity="0.6" />
        </radialGradient>
        <linearGradient id="orbRing" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="45%" stopColor="#818cf8" />
          <stop offset="100%" stopColor="#f472b6" />
        </linearGradient>
        <filter id="orbGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle cx="32" cy="32" r="21" fill="url(#orbCore)" filter="url(#orbGlow)" />
      <circle
        cx="32"
        cy="32"
        r="27"
        fill="none"
        stroke="url(#orbRing)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="52 118"
        className={styles.orbRing}
      />
      <circle
        cx="32"
        cy="32"
        r="27"
        fill="none"
        stroke="url(#orbRing)"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeDasharray="30 140"
        className={styles.orbRingInner}
      />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      {on ? (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.5 6a9 9 0 0 1 0 12" />
        </>
      ) : (
        <>
          <line x1="16" y1="9" x2="22" y2="15" />
          <line x1="22" y1="9" x2="16" y2="15" />
        </>
      )}
    </svg>
  );
}

export function AiAssistant() {
  const [open, setOpen] = useState(false);
  const [connected, setConnected] = useState(false);
  const [account, setAccount] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [alerts, setAlerts] = useState<{ id: string; text: string; kind: string }[]>([]);
  const [input, setInput] = useState('');
  const wsRef = useRef<WebSocket | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const wsUrl = useMemo(() => aiAssistantConfig.wsUrl, []);
  // 钱包里已连接的地址：demo 模式（后端不要求鉴权）下随消息一起发给 AI，
  // 用于"查我的余额"这类无需 token 的只读查询。
  const wallet = useSharedWallet();
  // 下单签名域：优先环境变量，缺省时为空（live 下单会提示配置缺失）。
  const envConfig = useMemo(() => loadTradeConfig(), []);
  const [apiConfig, setApiConfig] = useState<TradeConfig | null>(null);
  const [apiConfigLoading, setApiConfigLoading] = useState(!envConfig);
  useEffect(() => {
    if (envConfig) return;
    let alive = true;
    fetchTradeConfig()
      .then((raw) => { if (alive) setApiConfig(tradeConfigFromBackend(raw)); })
      .catch(() => { if (alive) setApiConfigLoading(false); })
      .finally(() => { if (alive) setApiConfigLoading(false); });
    return () => { alive = false; };
  }, [envConfig]);
  const tradeConfig = envConfig ?? apiConfig;

  // ---------- 人类可读数字 ----------
  const fmtMoney = (v: string | number | null | undefined, decimals = 2) => {
    if (v == null || v === "") return "—";
    const n = Number(String(v).replace(/,/g, ""));
    if (!Number.isFinite(n)) return String(v);
    return n.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  };

  const fmtE18 = (v: string | number | null | undefined) => {
    if (v == null || v === "") return "—";
    const s = String(v);
    if (s.length <= 18) return fmtMoney(s, 2);
    const intPart = s.slice(0, s.length - 18) || "0";
    const fracPart = s.slice(s.length - 18).padEnd(18, "0").slice(0, 2);
    return `${Number(intPart).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}.${fracPart}`;
  };

  // 后端 action 名是技术内部名，对用户展示时映射成中文，避免泄漏实现细节。
  const actionLabel = (action: string) => {
    const labels: Record<string, string> = {
      get_price: '实时价格',
      get_account: '账户余额',
      get_positions: '持仓明细',
      get_liquidation_price: '强平价格',
      get_funding_rate: '资金费率',
      health_check: '账户体检',
      place_order: '下单草稿',
      cancel_order: '撤单草稿',
    };
    return labels[action] || action;
  };

  // 只读结果表格（取代 JSON 代码框）
  const renderResultRows = (action: string, r: Record<string, unknown> | null) => {
    if (!r || typeof r !== "object") return [["值", String(r)]];
    if (action === "get_account") {
      const name = String(r.unit || "USDT").split("_")[0] || "USDT";
      return [
        ["余额", fmtE18(r.balance as string | number) + " " + name],
        ["可用", fmtE18(r.available as string | number) + " " + name],
        ["订单占用", fmtE18(r.order_reserved as string | number)],
        ["持仓占用", fmtE18(r.position_reserved as string | number)],
        ["预留", fmtE18(r.reserved as string | number)],
        ["已实现盈亏", fmtE18(r.realized_pnl as string | number)],
      ];
    }
    if (action === "get_positions") {
      return [["持仓数", String(r.count ?? 0)], ["标记价", fmtMoney(r.mark_price as string | number) + " USDT"]];
    }
    if (action === "get_liquidation_price") {
      const rows = (r.positions as unknown[]) || [];
      if (rows.length === 0) return [["状态", "当前无持仓"]];
      return rows.map((row: any) => [
        (row.side ?? "未知") + " 强平",
        `${row.qty} @ ${fmtMoney(row.liquidation_price as string | number)}`,
      ]);
    }
    if (action === "health_check") {
      const rows = (r.positions as unknown[]) || [];
      const acctOk = r.account_available_now !== false;
      const out: [string, string][] = [
        ["账户余额", acctOk ? fmtE18(r.balance as string | number) + " USDT" : "暂时不可用"],
        ["账户可用", acctOk ? fmtE18(r.available as string | number) + " USDT" : "暂时不可用"],
      ];
      if (r.positions_available_now === false) {
        out.push(["持仓数据", "暂时不可用，请稍后重试"]);
        return out;
      }
      out.push(["持仓数", String(r.position_count ?? 0)]);
      out.push(["总浮动盈亏", fmtMoney(r.total_unrealized_pnl as string | number) + " USDT"]);
      for (const p of rows as any[]) {
        const side = p.side === "long" ? "多仓" : p.side === "short" ? "空仓" : String(p.side ?? "未知");
        const liq = p.liquidation_price != null ? fmtMoney(p.liquidation_price as string | number) : "—";
        const dist = p.distance_to_liq_pct != null ? `（距强平 ${fmtMoney(p.distance_to_liq_pct as string | number)}%）` : "";
        const upnl = p.unrealized_pnl != null ? fmtMoney(p.unrealized_pnl as string | number) : "—";
        out.push([side, `${fmtMoney(p.qty as string | number, 4)} @ ${fmtMoney(p.avg_price as string | number)}`]);
        out.push(["浮动盈亏", `${upnl} USDT`]);
        out.push(["强平价", `${liq}${dist}${p.can_liquidate ? " ⚠️ 可被强平" : ""}`]);
      }
      return out;
    }
    return Object.entries(r)
      .filter(([k]) => k !== "result")
      .map(([k, v]) => [k, String(v)]);
  };

  // 订单/配置执行回执卡片
  const renderReceiptRows = (r: Receipt) => {
    const rows: [string, string][] = [];
    if (r.botId) rows.push(['Bot', r.botId]);
    if (r.base) rows.push(['合约', r.base]);
    if (r.side) rows.push(['方向', r.side === 'buy' ? '买入' : '卖出']);
    if (r.qty) rows.push(['数量', fmtMoney(r.qty, 4)]);
    if (r.price) rows.push(['价格', fmtMoney(r.price, 2) + ' USDT']);
    if (r.status) rows.push(['状态', r.status]);
    if (r.orderId) rows.push(['订单号', r.orderId]);
    if (r.clientOrderId) rows.push(['客户端单号', r.clientOrderId]);
    if (r.txHash) rows.push(['交易哈希', r.txHash]);
    if (r.mode) rows.push(['模式', r.mode === 'live' ? '链上实发' : '模拟']);
    if (r.error) rows.push(['错误', r.error]);
    return rows;
  };

  // 下单草稿表格
  const renderDraftRows = (d: Draft) => {
    const p = d.params as Record<string, unknown> | undefined;
    if (!p) return [];
    if (d.action === "place_order") {
      const rows: [string, string][] = [
        ["方向", p.side === "buy" ? "买入" : "卖出"],
        ["币种", String(p.base ?? "")],
        ["数量", fmtMoney(p.qty as string | number, 4)],
        ["价格", fmtMoney(p.price as string | number, 2) + " USDT"],
        ["账户", String(p.user ?? "")],
      ];
      const pre = d.precheck;
      if (pre) {
        const lev = pre.leverage ?? 10;
        const mmr = pre.mmr_pct ?? 0.5;
        rows.push(
          ["名义价值", fmtMoney(pre.notional_usdt, 2) + " USDT"],
          [`预估保证金（${lev}×）`, fmtMoney(pre.required_margin_usdt, 2) + " USDT"],
        );
        if (pre.post_qty != null || pre.post_avg_price != null) {
          const postQty = pre.post_qty != null ? fmtMoney(pre.post_qty, 4) : "—";
          const postAvg = pre.post_avg_price != null ? fmtMoney(pre.post_avg_price, 2) : "—";
          rows.push(["下单后仓位", `${postQty} @ 均价 ${postAvg} USDT`]);
        }
        rows.push([
          `预计强平价（${lev}×·MMR ${mmr}%）`,
          pre.est_liq_price ? fmtMoney(pre.est_liq_price, 2) + " USDT" : "—",
        ]);
        const curLiq = pre.current_liq_price != null ? Number(pre.current_liq_price) : null;
        const estLiq = pre.est_liq_price != null ? Number(pre.est_liq_price) : null;
        if (curLiq != null && estLiq != null
          && Number.isFinite(curLiq) && Number.isFinite(estLiq)
          && Math.abs(curLiq - estLiq) >= 0.01) {
          rows.push([
            "强平变化",
            `${fmtMoney(curLiq, 2)} → ${fmtMoney(estLiq, 2)} USDT`,
          ]);
        }
        if (pre.available_usdt != null) {
          rows.push(["账户可用", fmtMoney(pre.available_usdt, 2) + " USDT"]);
        }
        if (pre.can_open === false) {
          rows.push(["保证金检查", "⚠️ 不足，下单前请追加资金"]);
        }
        if (pre.price_in_range === false) {
          const lo = pre.price_min_usdt ?? "100";
          const hi = pre.price_max_usdt ?? "150000";
          rows.push(["价格区间检查", `⚠️ 超出允许区间（${lo} ~ ${hi} USDT），请确认数量和价格是否填反`]);
        }
      }
      return rows;
    }
    if (d.action === "update_bot_config") {
      const rows: [string, string][] = [["Bot", String(p.bot_id ?? "")]];
      const zh: Record<string, string> = {
        enabled: '总开关',
        buy_trigger_enabled: '买入触发开关',
        buy_trigger_price: '买入触发价',
        buy_trigger_direction: '买入方向',
        buy_trigger_order_type: '买入订单类型',
        buy_limit_price: '买入限价',
        buy_order_qty: '买入数量',
        sell_trigger_enabled: '卖出触发开关',
        sell_trigger_price: '卖出触发价',
        sell_trigger_direction: '卖出方向',
        sell_trigger_order_type: '卖出订单类型',
        sell_limit_price: '卖出限价',
        sell_order_qty: '卖出数量',
        min_order_qty: '最小订单数量',
        max_order_qty: '最大订单数量',
        min_order_price: '最小订单价格',
        max_order_price: '最大订单价格',
      };
      const fmtVal = (k: string, v: unknown): string => {
        if (k === 'enabled' || k.endsWith('_enabled')) return String(v).toLowerCase() === 'true' ? '开' : '关';
        if (k.endsWith('_direction')) return v === 'ABOVE_OR_EQUAL' ? '高于等于' : '低于等于';
        if (k.endsWith('_order_type')) return v === 'LIMIT' ? '限价' : '市价';
        return String(v);
      };
      for (const [k, v] of Object.entries(p)) {
        if (k === 'bot_id') continue;
        rows.push([zh[k] ?? k, fmtVal(k, v)]);
      }
      return rows;
    }
    return Object.entries(p).map(([k, v]) => [k, String(v)]);
  };

  // 后端的写模式：dry_run 只生成草稿，live 才真正提交 /api/orders。
  // 确认按钮据此决定是否要求先连接钱包。
  const [writeMode, setWriteMode] = useState<'dry_run' | 'live'>('dry_run');
  // 后端是否要求登录：Bot 配置等非下单草稿只有在此为 true 时才需要 token。
  const [authRequired, setAuthRequired] = useState(false);

  // 让 WS 回调始终拿到最新 state（否则播报开关、草稿保存都会用首次渲染的旧值）
  const latest = useRef({ messages, drafts });
  const handlerRef = useRef<(msg: ServerMessage) => void>(() => undefined);
  const lastAuthErrorRef = useRef<string | null>(null);

  const { state: voiceState, speak, enqueueSpeech, flushSpeech, startListening, stopListening, toggleTTS } = useVoice({
    lang: 'zh-CN',
    interim: true,
  });

  useEffect(() => {
    latest.current = { messages, drafts };
  }, [messages, drafts]);

  // 读一次后端 /healthz，确认写模式（dry_run / live）
  useEffect(() => {
    const base = wsUrl.replace(/^ws(s?):/i, 'http$1:').replace(/\/ws\/chat\/?$/, '');
    let cancelled = false;
    fetch(`${base}/healthz`, { headers: { Accept: 'application/json' } })
      .then(async (res) => {
        if (!res.ok) return;
        const body = (await res.json()) as { ai_write_mode?: string; auth_required?: boolean };
        if (cancelled) return;
        if (body.ai_write_mode === 'live') setWriteMode('live');
        setAuthRequired(Boolean(body.auth_required));
      })
      .catch(() => { /* 后端不可达时保持 dry_run，不影响对话 */ });
    return () => { cancelled = true; };
  }, [wsUrl]);

  const commit = (next: ChatMessage[]) => {
    saveToStorage(next, latest.current.drafts);
    return next;
  };

  const pushAssistant = (text: string) => {
    setMessages((prev) => commit([...prev, { id: nextId(), role: 'assistant', text } as ChatMessage]));
    if (voiceState.enabled) speak(text);
  };

  // 流式增量：按服务端 id 复用同一条气泡，而不是每条 delta 新建气泡
  const upsertStream = (serverId: string, chunk: string) => {
    if (!chunk) return;
    const key = `srv-${serverId}`;
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === key);
      if (idx < 0) {
        return commit([...prev, { id: key, role: 'assistant', text: chunk, streaming: true }]);
      }
      const current = prev[idx];
      const next = [...prev];
      next[idx] = {
        ...current,
        text: current.ack ? chunk : current.text + chunk,
        ack: false,
        streaming: true,
      };
      return commit(next);
    });
  };

  const finishStream = (msg: ServerMessage) => {
    const key = `srv-${String(msg.id ?? '')}`;
    const finalSay = typeof msg.say === 'string' ? msg.say : '';
    const action = typeof msg.action === 'string' ? msg.action : undefined;
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === key);
      if (idx < 0) {
        return commit([
          ...prev,
          { id: key, role: 'assistant', text: finalSay, streaming: false, action, result: msg.result },
        ]);
      }
      const current = prev[idx];
      const next = [...prev];
      next[idx] = {
        ...current,
        // 本地已累积到的正文优先；模型没吐出东西时用服务端定稿兜底
        text: current.text || finalSay,
        ack: false,
        streaming: false,
        action: action ?? current.action,
        result: msg.result ?? current.result,
      };
      return commit(next);
    });
    // 流式结束：念完整句子（不念逐字 delta，避免语音支离破碎）
    if (finalSay) enqueueSpeech(finalSay);
  };

  const handleServerMessage: (msg: ServerMessage) => void = (msg) => {
    const type = String(msg.type ?? '');
    setBusy(false);

    if (type === 'authed') {
      setAccount(String(msg.address ?? '') || null);
      return;
    }
    if (type === 'ack') {
      const key = `srv-${String(msg.id ?? '')}`;
      const text = String(msg.text ?? '');
      setMessages((prev) => {
        if (prev.some((m) => m.id === key)) return prev;
        return commit([...prev, { id: key, role: 'assistant', text, ack: true, streaming: true }]);
      });
      enqueueSpeech(text);
      return;
    }
    if (type === 'delta') {
      upsertStream(String(msg.id ?? ''), String(msg.text ?? ''));
      return;
    }
    if (type === 'done') {
      finishStream(msg);
      return;
    }
    if (type === 'message' || type === 'notice') {
      pushAssistant(String(msg.text ?? ''));
      return;
    }
    if (type === 'result') {
      pushAssistant(String(msg.say ?? JSON.stringify(msg.result ?? {})));
      return;
    }
    if (type === 'error') {
      const text = String(msg.error ?? 'unknown');
      const code = String(msg.code ?? '');
      // 鉴权失败会随重连反复出现，只在文案变化时提示一次
      if (code.indexOf('auth') === 0) {
        if (lastAuthErrorRef.current === text) return;
        lastAuthErrorRef.current = text;
        setAccount(null);
      }
      pushAssistant(`错误：${text}`);
      return;
    }
    if (type === 'draft' && msg.draft) {
      const d = { ...(msg.draft as Draft), precheck: msg.precheck as Precheck | undefined };
      setDrafts((prev) => {
        const next = { ...prev, [d.id]: d };
        saveToStorage(latest.current.messages, next);
        return next;
      });
      pushAssistant(d.say || `已生成草稿 #${d.id}，请确认或取消。`);
      return;
    }
    if ((type === 'executed' || type === 'cancelled') && msg.draft) {
      const d = msg.draft as Draft;
      setDrafts((prev) => {
        const next = { ...prev, [d.id]: d };
        saveToStorage(latest.current.messages, next);
        return next;
      });
      if (type === 'executed') {
        const res = (msg as ServerMessage & { result?: Record<string, unknown> }).result ?? {};
        const go = (res.result as Record<string, unknown>) ?? {};
        const order = (res.order as Record<string, unknown>) ?? {};
        const p = (d.params ?? {}) as Record<string, unknown>;
        const receipt: Receipt = {
          draftId: d.id,
          action: d.action,
          ok: res.ok !== false,
          mode: res.mode as string | undefined,
          status: (go.status as string) || d.status,
          orderId: go.order_id as string | undefined,
          clientOrderId: (go.client_order_id as string) || (order.client_order_id as string),
          txHash: (go.tx_hash || go.txHash || go.transaction_hash) as string | undefined,
          side: p.side as string | undefined,
          qty: p.qty as string | undefined,
          price: p.price as string | undefined,
          base: p.base as string | undefined,
          botId: p.bot_id as string | undefined,
          error: res.error as string | undefined,
        };
        setMessages((prev) => commit([...prev, {
          id: nextId(), role: 'assistant', text: '', receipt,
        }]));
        if (voiceState.enabled) {
          speak(receipt.ok ? `草稿 ${d.id} 已提交` : `草稿 ${d.id} 提交失败`);
        }
      } else {
        pushAssistant(`草稿 #${d.id} 已取消。`);
      }
      return;
    }
    if (type === 'alert' && msg.alert) {
      const alert = msg.alert as { text?: string; kind?: string; value?: string };
      const text = (alert.text || `提醒：${alert.kind ?? ''} ${alert.value ?? ''}`.trim()).trim();
      if (!text) return;
      // 主动播报以"气泡"形式置顶展示，同时语音播报，避免混进普通对话流里被刷走。
      setAlerts((prev) => [...prev.slice(-4), { id: nextId(), text, kind: String(alert.kind ?? 'info') }]);
      enqueueSpeech(text);
      return;
    }
    pushAssistant(JSON.stringify(msg));
  };

  // 每次渲染都把最新回调交给 ref，供常驻 WS 使用
  useEffect(() => {
    handlerRef.current = handleServerMessage;
  });

  useEffect(() => {
    const saved = loadSaved();
    if (saved.messages.length > 0) setMessages(saved.messages);
    if (Object.keys(saved.drafts).length > 0) setDrafts(saved.drafts);
  }, []);

  // WS 常驻 + 断线自动重连（指数退避，最长 15s）
  useEffect(() => {
    let disposed = false;
    let timer: number | undefined;
    let attempts = 0;

    const connect = () => {
      // 每次重连都重新取 token：用户可能在断线期间登录/登出了
      const token = getCurrentToken();
      const url = token
        ? `${wsUrl}${wsUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`
        : wsUrl;
      const ws = new WebSocket(url);
      wsRef.current = ws;
      ws.onopen = () => {
        attempts = 0;
        setConnected(true);
      };
      ws.onmessage = (ev) => {
        try {
          handlerRef.current(JSON.parse(String(ev.data)) as ServerMessage);
        } catch {
          handlerRef.current({ type: 'error', error: '无法解析服务端消息' });
        }
      };
      ws.onerror = () => setConnected(false);
      ws.onclose = () => {
        setConnected(false);
        wsRef.current = null;
        if (disposed) return;
        attempts += 1;
        const delay = Math.min(1000 * 2 ** Math.min(attempts, 4), 15000);
        timer = window.setTimeout(connect, delay);
      };
    };

    connect();
    return () => {
      disposed = true;
      flushSpeech();
      if (timer) window.clearTimeout(timer);
      const ws = wsRef.current;
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        ws.close();
      }
      wsRef.current = null;
      setConnected(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsUrl]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, drafts, open]);

  const sendText = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      pushAssistant('连接尚未就绪，请稍候重试。');
      return;
    }
    const msg: ChatMessage = { id: nextId(), role: 'user', text };
    setMessages((prev) => {
      const next = [...prev, msg];
      saveToStorage(next, latest.current.drafts);
      return next;
    });
    ws.send(JSON.stringify({
      type: 'chat',
      text,
      stream: true,
      user: wallet.address ?? undefined,
    }));
    setInput('');
    setBusy(true);
    // 兜底：若服务端完全没有回包，15s 后不再显示"处理中"
    window.setTimeout(() => setBusy(false), 15000);
  };

  /** live 模式下，下单草稿必须由钱包 EIP-712 签名后才提交（AI 永不持私钥）。 */
  const signPlaceOrder = async (draft: Draft): Promise<Record<string, unknown> | null> => {
    if (wallet.status !== 'connected' || !wallet.address) {
      pushAssistant('请先连接钱包，再确认下单。');
      return null;
    }
    if (!tradeConfig) {
      if (!tradeConfig && !apiConfigLoading) {
        pushAssistant('交易合约配置缺失，无法真实下单（缺少 DEX/代币地址）。');
        return null;
      }
      if (!tradeConfig) return null;
    }
    try {
      const p = draft.params as Record<string, unknown>;
      const price = parseFixed8(String(p.price ?? ''));
      const qty = parseFixed8(String(p.qty ?? ''));
      const isLong = String(p.side ?? '').toLowerCase() === 'buy';
      const nonce = randomNonce();
      const expiry = orderExpiry();
      const message = createOrderMessage(tradeConfig, wallet.address, isLong, price, qty, 'GTC', nonce, expiry);
      pushAssistant('请在钱包中确认并签名这笔订单…');
      const signature = await wallet.signTypedData(makeOrderTypedData(tradeConfig, message));
      return {
        signature,
        nonce: message.nonce,
        expiry: Number(message.expiry),
        client_order_id: draft.idem_key || newOrderId(),
        maker: message.maker,
        taker: message.taker,
        base_token: message.baseToken,
        quote_token: message.quoteToken,
        is_long: message.isLong,
        symbol: 'BTC-PERP',
        price: message.price,
        qty: message.qty,
        fee_rate: message.feeRate,
        tif: 'GTC',
      };
    } catch (e) {
      pushAssistant(`签名失败：${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  };

  /** live 模式下，撤单草稿也需钱包 EIP-712 签名（CancelOrder 载荷）。 */
  const signCancelOrder = async (draft: Draft): Promise<Record<string, unknown> | null> => {
    if (wallet.status !== 'connected' || !wallet.address) {
      pushAssistant('请先连接钱包，再确认撤单。');
      return null;
    }
    if (!tradeConfig && !apiConfigLoading) {
      pushAssistant('交易合约配置缺失，无法撤单（缺少 DEX/代币地址）。');
      return null;
    }
    if (!tradeConfig) return null;
    try {
      const p = draft.params as Record<string, unknown>;
      const orderId = String(p.order_id ?? '').trim();
      if (!orderId) {
        pushAssistant('撤单缺少订单号。');
        return null;
      }
      const nonce = randomNonce();
      const expiry = orderExpiry();
      pushAssistant('请在钱包中确认并签名撤单…');
      const signature = await wallet.signTypedData(makeCancelTypedData(tradeConfig, wallet.address, orderId, nonce, String(expiry)));
      return {
        signature,
        order_id: orderId,
        maker: wallet.address,
        nonce,
        expiry: Number(expiry),
      };
    } catch (e) {
      pushAssistant(`签名失败：${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  };

  const control = async (draftId: number, kind: 'confirm' | 'cancel') => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    // 草稿阶段完全不碰钱包；只有按下"确认"且后端为 live 模式时才要求确认。
    // 只有下单类草稿需要钱包 EIP-712 签名；Bot 配置等只需用户确认闸门。
    if (kind === 'confirm' && writeMode === 'live') {
      const draft = drafts[draftId];
      // 只有下单需要钱包 EIP-712 签名；Bot 配置等只需确认闸门。
      if (draft && draft.action === 'place_order') {
        const signed = await signPlaceOrder(draft);
        if (!signed) return;
        ws.send(JSON.stringify({ type: 'confirm', draft_id: draftId, ...signed }));
        setBusy(true);
        return;
      }
      if (draft && draft.action === 'cancel_order') {
        const signed = await signCancelOrder(draft);
        if (!signed) return;
        ws.send(JSON.stringify({ type: 'confirm', draft_id: draftId, ...signed }));
        setBusy(true);
        return;
      }
      // 非下单草稿：仅当后端要求登录（auth_required=true）时才需要 token；
      // 否则直接进确认闸门，避免鉴权关闭时被"请先连接钱包"永久卡住。
      if (authRequired && !getCurrentToken()) {
        pushAssistant('请先连接钱包并登录，再确认执行这笔草稿。');
        return;
      }
    }
    ws.send(JSON.stringify({ type: kind, draft_id: draftId }));
    setBusy(true);
  };

  const handleMic = () => {
    if (voiceState.listening) {
      stopListening();
      return;
    }
    startListening((transcript) => {
      setInput(transcript);
    });
  };

  const pending = Object.values(drafts).filter((d) => d.status === 'pending_confirm');
  const streaming = messages.some((m) => m.streaming);
  const status = [
    connected ? '已连接' : '连接中…',
    account ? `账户 ${account.slice(0, 6)}…${account.slice(-4)}` : '',
    busy ? '处理中…' : '',
    streaming ? '正在生成…' : '',
    voiceState.listening ? '正在听…' : '',
    voiceState.speaking ? '播报中' : '',
    voiceState.error ? `语音：${voiceState.error}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <button
        className={[styles.fab, open ? styles.fabOpen : ''].join(' ').trim()}
        onClick={() => setOpen((v) => !v)}
        aria-label="打开 AI 交易助理"
        title="AI 交易助理"
      >
        <AssistantOrb active={open} />
      </button>

      {open && (
        <aside className={styles.panel} role="dialog" aria-label="AI 交易助理">
          <header className={styles.header}>
            <div>
              <div className={styles.title}>AI 交易助理</div>
              <div className={styles.subtitle}>{status}</div>
            </div>
            <div className={styles.alertStrip}>
              {alerts.map((a) => (
                <span key={a.id} className={styles.alert}>{a.text}</span>
              ))}
            </div>
            <button className={styles.close} onClick={() => setOpen(false)} aria-label="关闭">
              ×
            </button>
          </header>

          <div className={styles.list} ref={listRef}>
            {messages.map((m) => (
              <div
                key={m.id}
                className={[styles.bubble, m.role === 'user' ? styles.user : styles.assistant].join(' ')}
              >
                {m.text}
                {m.streaming && m.role === 'assistant' ? <span className={styles.caret}>▍</span> : null}
                {m.receipt ? (
                  <div className={[styles.receipt, m.receipt.ok ? styles.receiptOk : styles.receiptFail].join(' ')}>
                    <div className={styles.receiptHead}>
                      <span className={styles.receiptIcon} aria-hidden>{m.receipt.ok ? '✓' : '✕'}</span>
                      <span className={styles.receiptTitle}>
                        {m.receipt.action === 'place_order'
                          ? '订单'
                          : m.receipt.action === 'update_bot_config'
                            ? 'Bot 配置'
                            : m.receipt.action === 'cancel_order'
                              ? '撤单'
                              : '草稿'}
                        {m.receipt.ok ? '已提交' : '提交失败'}
                      </span>
                      <span className={styles.receiptDraft}>#{m.receipt.draftId}</span>
                    </div>
                    <table className={styles.factsTable}>
                      <tbody>
                        {renderReceiptRows(m.receipt).map(([k, v], i) => (
                          <tr key={i}>
                            <td>{k}</td>
                            <td>{v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                {m.result != null && m.action && m.action !== 'get_price' ? (
                  <div className={styles.facts}>
                    <div className={styles.draftTitle}>{actionLabel(m.action)}</div>
                    <table className={styles.factsTable}>
                      <tbody>
                        {renderResultRows(m.action, m.result as Record<string, unknown>).map(([k, v], i) => (
                          <tr key={i}>
                            <td>{k}</td>
                            <td>{v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ))}
            {pending.map((d) => (
              <div key={d.id} className={styles.draft}>
                <div className={styles.draftTitle}>
                  草稿 #{d.id} · {d.action === 'place_order' ? '下单' : d.action === 'cancel_order' ? '撤单' : d.action === 'update_bot_config' ? 'Bot 配置' : d.action}
                </div>
                <table className={styles.factsTable}>
                  <tbody>
                    {renderDraftRows(d).map(([k, v], i) => (
                      <tr key={i}>
                        <td>{k}</td>
                        <td>{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className={styles.draftActions}>
                  <button className={styles.confirm} onClick={() => control(d.id, 'confirm')}>
                    确认执行
                  </button>
                  <button className={styles.cancel} onClick={() => control(d.id, 'cancel')}>
                    取消
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className={styles.inputRow}>
            <button
              className={[styles.iconBtn, voiceState.listening ? styles.iconBtnActive : ''].join(' ').trim()}
              onClick={handleMic}
              title={voiceState.error || (voiceState.listening ? '停止听写' : '语音输入（识别结果填入输入框）')}
              aria-label="语音输入"
              aria-pressed={voiceState.listening}
            >
              <MicIcon />
            </button>
            <input
              className={styles.input}
              value={input}
              placeholder="例如：帮我查一下 BTC 实时价格 / 下单 buy BTC 0.01 47000 0x…"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendText(input);
                }
              }}
            />
            <button
              className={[styles.iconBtn, voiceState.enabled ? styles.iconBtnActive : ''].join(' ').trim()}
              onClick={toggleTTS}
              title={voiceState.enabled ? '关闭语音播报' : '开启语音播报'}
              aria-label="语音播报"
              aria-pressed={voiceState.enabled}
            >
              <SpeakerIcon on={voiceState.enabled} />
            </button>
            <button className={styles.send} onClick={() => sendText(input)}>
              发送
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
