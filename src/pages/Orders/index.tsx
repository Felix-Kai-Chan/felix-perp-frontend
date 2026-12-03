import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { formatFixed8 } from '../../services/units';
import {
  listAllOrders,
  type AllOrder,
  type AllOrdersFilter,
  type OrderRole,
} from '../../services/ordersApi';

const PAGE_LIMIT = 50;

const STATUS_TONE: Record<string, 'live' | 'wait' | 'readonly' | 'neutral' | 'planned'> = {
  FILLED: 'live',
  PARTIAL: 'readonly',
  OPEN: 'planned',
  CANCELLED: 'wait',
};

const ROLE_TONE: Record<string, 'live' | 'wait' | 'readonly' | 'neutral' | 'planned'> = {
  MAKER: 'live',
  BOTH: 'readonly',
  TAKER: 'neutral',
  UNFILLED: 'planned',
};

function shortAddr(a: string): string {
  if (!a) return '—';
  return a.length > 14 ? `${a.slice(0, 8)}…${a.slice(-6)}` : a;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '6px 8px',
  fontSize: 13,
  borderRadius: 6,
  border: '1px solid rgba(255,255,255,0.2)',
  background: 'rgba(0,0,0,0.25)',
  color: 'inherit',
};

const labelStyle: React.CSSProperties = { fontSize: 12, opacity: 0.75, display: 'block', marginBottom: 4 };

interface FormState {
  orderId: string;
  wallet: string;
  role: string;
  side: string;
  status: string;
  start: string;
  end: string;
}

const EMPTY_FORM: FormState = { orderId: '', wallet: '', role: '', side: '', status: '', start: '', end: '' };

export default function OrdersPage() {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [applied, setApplied] = useState<AllOrdersFilter>({});
  const [cursorStack, setCursorStack] = useState<string[]>(['']);
  const [orders, setOrders] = useState<AllOrder[]>([]);
  const [next, setNext] = useState('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const cursor = cursorStack[cursorStack.length - 1];

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr('');
    listAllOrders(applied, cursor, PAGE_LIMIT)
      .then((r) => {
        if (!alive) return;
        setOrders(r.orders);
        setNext(r.nextCursor);
      })
      .catch((e) => {
        if (alive) setErr(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [applied, cursor]);

  const apply = useCallback(() => {
    const f: AllOrdersFilter = {};
    if (form.orderId.trim()) f.orderId = form.orderId.trim();
    if (form.wallet.trim()) f.wallet = form.wallet.trim();
    if (form.role) f.role = form.role as OrderRole;
    if (form.side) f.side = form.side as 'BUY' | 'SELL';
    if (form.status) f.statuses = [form.status];
    if (form.start) f.startTime = new Date(form.start).toISOString();
    if (form.end) f.endTime = new Date(form.end).toISOString();
    setApplied(f);
    setCursorStack(['']);
  }, [form]);

  const reset = useCallback(() => {
    setForm(EMPTY_FORM);
    setApplied({});
    setCursorStack(['']);
  }, []);

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((s) => ({ ...s, [k]: e.target.value }));

  const pageNo = cursorStack.length;
  const hasPrev = cursorStack.length > 1;
  const [navBusy, setNavBusy] = useState(false);

  const gotoFirst = useCallback(() => {
    setCursorStack(['']);
  }, []);

  // 尾页：游标分页为前向，逐页取 next_cursor 直到最后一页，得到完整游标栈。
  const gotoLast = useCallback(async () => {
    setNavBusy(true);
    setErr('');
    try {
      let stack: string[] = [''];
      let cur = '';
      for (let i = 0; i < 5000; i += 1) {
        const r = await listAllOrders(applied, cur, PAGE_LIMIT);
        if (!r.nextCursor) break;
        stack = [...stack, r.nextCursor];
        cur = r.nextCursor;
      }
      setCursorStack(stack);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setNavBusy(false);
    }
  }, [applied]);

  const summary = useMemo(
    () => (loading ? '加载中…' : `本页 ${orders.length} 条${next ? '（可继续翻页）' : '（已到最后一页）'}`),
    [loading, orders.length, next],
  );

  return (
    <div>
      <PageHeader
        kicker="Orders"
        title="订单明细"
        description="全部钱包的订单总览：支持搜索、Maker/Taker/BOTH/UNFILLED 分类、价格/方向/状态与时间范围筛选、游标分页；点击任意订单查看参数、关联成交与结算状态。"
        badges={<Badge tone="readonly">只读</Badge>}
      />

      <Card>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 10,
            alignItems: 'end',
          }}
        >
          <div>
            <label style={labelStyle}>Order ID</label>
            <input style={inputStyle} value={form.orderId} onChange={set('orderId')} placeholder="client_order_id 模糊匹配" />
          </div>
          <div>
            <label style={labelStyle}>Wallet</label>
            <input style={inputStyle} value={form.wallet} onChange={set('wallet')} placeholder="0x 钱包地址" />
          </div>
          <div>
            <label style={labelStyle}>Role</label>
            <select style={inputStyle} value={form.role} onChange={set('role')}>
              <option value="">全部</option>
              <option value="MAKER">MAKER</option>
              <option value="TAKER">TAKER</option>
              <option value="BOTH">BOTH</option>
              <option value="UNFILLED">UNFILLED</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>Side</label>
            <select style={inputStyle} value={form.side} onChange={set('side')}>
              <option value="">全部</option>
              <option value="BUY">BUY / LONG</option>
              <option value="SELL">SELL / SHORT</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>Status</label>
            <select style={inputStyle} value={form.status} onChange={set('status')}>
              <option value="">全部</option>
              <option value="OPEN">OPEN</option>
              <option value="PARTIAL">PARTIAL</option>
              <option value="FILLED">FILLED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>Symbol</label>
            <select style={inputStyle} value="" disabled>
              <option value="">BTC-PERP</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>创建起始</label>
            <input type="datetime-local" style={inputStyle} value={form.start} onChange={set('start')} />
          </div>
          <div>
            <label style={labelStyle}>创建结束</label>
            <input type="datetime-local" style={inputStyle} value={form.end} onChange={set('end')} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button size="sm" onClick={apply}>查询</Button>
            <Button size="sm" variant="ghost" onClick={reset}>重置</Button>
          </div>
        </div>
      </Card>

      {err && <p style={{ color: '#ff6b6b', margin: '10px 0' }}>加载失败：{err}</p>}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '14px 0 8px' }}>
        <span style={{ fontSize: 13, opacity: 0.8 }}>{summary}</span>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Button size="sm" variant="ghost" onClick={gotoFirst} disabled={!hasPrev || loading || navBusy}>
            首页
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setCursorStack((s) => (s.length > 1 ? s.slice(0, -1) : s))} disabled={!hasPrev || loading || navBusy}>
            上一页
          </Button>
          <span style={{ fontSize: 13, opacity: 0.8 }}>第 {pageNo} 页</span>
          <Button size="sm" variant="ghost" onClick={() => setCursorStack((s) => (next ? [...s, next] : s))} disabled={!next || loading || navBusy}>
            下一页
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void gotoLast()} disabled={!next || loading || navBusy}>
            {navBusy ? '…' : '尾页'}
          </Button>
        </span>
      </div>

      <Card flush>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', opacity: 0.75 }}>
                <th style={{ padding: '8px 10px' }}>Order ID</th>
                <th style={{ padding: '8px 10px' }}>Wallet</th>
                <th style={{ padding: '8px 10px' }}>Role</th>
                <th style={{ padding: '8px 10px' }}>Symbol</th>
                <th style={{ padding: '8px 10px' }}>Side</th>
                <th style={{ padding: '8px 10px' }}>Price</th>
                <th style={{ padding: '8px 10px' }}>Original</th>
                <th style={{ padding: '8px 10px' }}>Filled</th>
                <th style={{ padding: '8px 10px' }}>Remaining</th>
                <th style={{ padding: '8px 10px' }}>Status</th>
                <th style={{ padding: '8px 10px' }}>TIF</th>
                <th style={{ padding: '8px 10px' }}>Created</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 && !loading && (
                <tr>
                  <td colSpan={12} style={{ padding: 16, opacity: 0.7 }}>没有符合条件的订单。</td>
                </tr>
              )}
              {orders.map((o) => (
                <tr key={o.order_id} style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                  <td style={{ padding: '8px 10px', maxWidth: 260 }}>
                    <Link to={`/orders/${encodeURIComponent(o.order_id)}`} title={o.order_id} style={{ wordBreak: 'break-all' }}>
                      {o.order_id.length > 26 ? `${o.order_id.slice(0, 26)}…` : o.order_id}
                    </Link>
                  </td>
                  <td style={{ padding: '8px 10px' }} title={o.wallet}>{shortAddr(o.wallet)}</td>
                  <td style={{ padding: '8px 10px' }}>
                    <Badge tone={ROLE_TONE[o.role] ?? 'neutral'}>{o.role}</Badge>
                  </td>
                  <td style={{ padding: '8px 10px' }}>{o.symbol}</td>
                  <td style={{ padding: '8px 10px' }}>{o.side === 'BUY' ? 'LONG' : 'SHORT'}</td>
                  <td style={{ padding: '8px 10px' }}>{formatFixed8(o.price, 2)}</td>
                  <td style={{ padding: '8px 10px' }}>{formatFixed8(o.original_qty, 4)}</td>
                  <td style={{ padding: '8px 10px' }}>{formatFixed8(o.filled_qty, 4)}</td>
                  <td style={{ padding: '8px 10px' }}>{formatFixed8(o.remaining_qty, 4)}</td>
                  <td style={{ padding: '8px 10px' }}>
                    <Badge tone={STATUS_TONE[o.status] ?? 'neutral'}>{o.status}</Badge>
                  </td>
                  <td style={{ padding: '8px 10px' }}>{o.tif}</td>
                  <td style={{ padding: '8px 10px', opacity: 0.8 }}>{o.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
