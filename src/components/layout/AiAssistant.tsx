import { useEffect, useMemo, useRef, useState } from 'react';
import { aiAssistantConfig } from '../../config/ai';
import { useVoice } from './useVoice';
import styles from './AiAssistant.module.css';

type ChatMessage = { id: string; role: 'user' | 'assistant'; text: string };
type Draft = { id: number; action: string; status: string; params: Record<string, unknown>; say?: string };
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
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [input, setInput] = useState('');
  const wsRef = useRef<WebSocket | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const wsUrl = useMemo(() => aiAssistantConfig.wsUrl, []);

  // 让 WS 回调始终拿到最新 state（否则播报开关、草稿保存都会用首次渲染的旧值）
  const latest = useRef({ messages, drafts });
  const handlerRef = useRef<(msg: ServerMessage) => void>(() => undefined);

  const { state: voiceState, speak, startListening, stopListening, toggleTTS } = useVoice({
    lang: 'zh-CN',
    interim: true,
  });

  useEffect(() => {
    latest.current = { messages, drafts };
  }, [messages, drafts]);

  const pushAssistant = (text: string) => {
    setMessages((prev) => {
      const next = [...prev, { id: nextId(), role: 'assistant', text } as ChatMessage];
      saveToStorage(next, latest.current.drafts);
      return next;
    });
    if (voiceState.enabled) speak(text);
  };

  const handleServerMessage: (msg: ServerMessage) => void = (msg) => {
    setBusy(false);
    const type = String(msg.type ?? '');
    if (type === 'message' || type === 'notice') {
      pushAssistant(String(msg.text ?? ''));
      return;
    }
    if (type === 'result') {
      pushAssistant(String(msg.say ?? JSON.stringify(msg.result ?? {})));
      return;
    }
    if (type === 'error') {
      pushAssistant(`错误：${String(msg.error ?? 'unknown')}`);
      return;
    }
    if (type === 'draft' && msg.draft) {
      const d = msg.draft as Draft;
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
      pushAssistant(type === 'executed' ? `草稿 #${d.id} 已执行（${d.status}）。` : `草稿 #${d.id} 已取消。`);
      return;
    }
    if (type === 'alert' && msg.alert) {
      const alert = msg.alert as { text?: string; kind?: string; value?: string };
      pushAssistant(alert.text || `提醒：${alert.kind ?? ''} ${alert.value ?? ''}`.trim());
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
      const ws = new WebSocket(wsUrl);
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
    ws.send(JSON.stringify({ type: 'chat', text }));
    setInput('');
    setBusy(true);
    // 兜底：若服务端完全没有回包，15s 后不再显示"处理中"
    window.setTimeout(() => setBusy(false), 15000);
  };

  const control = (draftId: number, kind: 'confirm' | 'cancel') => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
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
  const status = [
    connected ? '已连接' : '连接中…',
    busy ? '处理中…' : '',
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
              </div>
            ))}
            {pending.map((d) => (
              <div key={d.id} className={styles.draft}>
                <div className={styles.draftTitle}>
                  草稿 #{d.id} · {d.action}
                </div>
                <pre className={styles.draftBody}>{JSON.stringify(d.params, null, 2)}</pre>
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
