import { useEffect, useMemo, useRef, useState } from 'react';
import { aiAssistantConfig } from '../../config/ai';
import styles from './AiAssistant.module.css';

type ChatMessage = { id: string; role: 'user' | 'assistant'; text: string };
type Draft = { id: number; action: string; status: string; params: Record<string, unknown>; say?: string };

let seq = 0;
const nextId = () => `m${Date.now()}_${seq++}`;

export function AiAssistant() {
  const [open, setOpen] = useState(false);
  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: nextId(),
      role: 'assistant',
      text: '我是 Felix AI 助理。可以让我查价、查持仓，或生成下单/撤单草稿；草稿需要你点「确认执行」才会生效。',
    },
  ]);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [input, setInput] = useState('');
  const wsRef = useRef<WebSocket | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const wsUrl = useMemo(() => aiAssistantConfig.wsUrl, []);

  const pushAssistant = (text: string) => {
    setMessages((prev) => [...prev, { id: nextId(), role: 'assistant', text }]);
  };

  const handleServerMessage = (msg: Record<string, unknown>) => {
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
      setDrafts((prev) => ({ ...prev, [d.id]: d }));
      pushAssistant(d.say || `已生成草稿 #${d.id}，请确认或取消。`);
      return;
    }
    if ((type === 'executed' || type === 'cancelled') && msg.draft) {
      const d = msg.draft as Draft;
      setDrafts((prev) => ({ ...prev, [d.id]: d }));
      pushAssistant(type === 'executed' ? `草稿 #${d.id} 已执行（${d.status}）。` : `草稿 #${d.id} 已取消。`);
      return;
    }
    pushAssistant(JSON.stringify(msg));
  };

  useEffect(() => {
    if (!open) return;
    if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) return;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;
    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onerror = () => setConnected(false);
    ws.onmessage = (ev) => {
      try {
        handleServerMessage(JSON.parse(String(ev.data)) as Record<string, unknown>);
      } catch {
        pushAssistant('收到无法解析的服务端消息。');
      }
    };
    return () => {
      ws.onopen = null;
      ws.onclose = null;
      ws.onerror = null;
      ws.onmessage = null;
      ws.close();
      wsRef.current = null;
      setConnected(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, wsUrl]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, drafts, open]);

  const send = () => {
    const text = input.trim();
    if (!text) return;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      pushAssistant('连接尚未就绪，请稍候重试。');
      return;
    }
    setMessages((prev) => [...prev, { id: nextId(), role: 'user', text }]);
    ws.send(JSON.stringify({ type: 'chat', text }));
    setInput('');
  };

  const control = (draftId: number, kind: 'confirm' | 'cancel') => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: kind, draft_id: draftId }));
  };

  const pending = Object.values(drafts).filter((d) => d.status === 'pending_confirm');

  return (
    <>
      <button
        className={[styles.fab, open ? styles.fabOpen : ''].join(' ').trim()}
        onClick={() => setOpen((v) => !v)}
        aria-label="打开 AI 交易助理"
        title="AI 交易助理"
      >
        AI
      </button>

      {open && (
        <aside className={styles.panel} role="dialog" aria-label="AI 交易助理">
          <header className={styles.header}>
            <div>
              <div className={styles.title}>AI 交易助理</div>
              <div className={styles.subtitle}>{connected ? '已连接' : '连接中…'}</div>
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
            <input
              className={styles.input}
              value={input}
              placeholder="例如：查价 / 下单 buy ETH 0.5 3200 0x…"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button className={styles.send} onClick={send}>
              发送
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
