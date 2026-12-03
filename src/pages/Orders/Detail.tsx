import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { Badge } from '../../components/common/Badge';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { formatFixed8 } from '../../services/units';
import { getOrderDetail, type OrderDetail } from '../../services/ordersApi';

const EXPLORER = 'https://sepolia.etherscan.io';

const STATUS_TONE: Record<string, 'live' | 'wait' | 'readonly' | 'neutral' | 'planned'> = {
  FILLED: 'live',
  CONFIRMED: 'live',
  PARTIAL: 'readonly',
  SUBMITTED: 'readonly',
  OPEN: 'planned',
  PENDING: 'planned',
  CANCELLED: 'wait',
  FAILED: 'wait',
  UNKNOWN: 'neutral',
};

const ROLE_TONE: Record<string, 'live' | 'wait' | 'readonly' | 'neutral' | 'planned'> = {
  MAKER: 'live',
  BOTH: 'readonly',
  TAKER: 'neutral',
  UNFILLED: 'planned',
};

function shortHash(h: string): string {
  if (!h) return '—';
  return h.length > 18 ? `${h.slice(0, 10)}…${h.slice(-8)}` : h;
}

function fmtTime(secs: number): string {
  if (!secs || secs <= 0) return '—';
  try {
    return new Date(secs * 1000).toISOString();
  } catch {
    return String(secs);
  }
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
      <span style={{ minWidth: 150, opacity: 0.75, fontSize: 13 }}>{label}</span>
      <span style={{ fontSize: 13, wordBreak: 'break-all' }}>{children}</span>
    </div>
  );
}

export default function OrderDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr('');
    getOrderDetail(id)
      .then((d) => {
        if (alive) setDetail(d);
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
  }, [id]);

  const sideLabel = useMemo(() => (detail?.side === 'BUY' ? 'LONG (BUY)' : 'SHORT (SELL)'), [detail]);

  return (
    <div>
      <PageHeader
        kicker="Order Detail"
        title="订单详情"
        description="订单完整参数、关联的全部成交（Fill）及每笔成交的链上结算状态与交易哈希。"
        badges={<Badge tone="readonly">只读</Badge>}
        actions={<Link to="/orders" style={{ fontSize: 13 }}>← 返回订单列表</Link>}
      />

      {err && <p style={{ color: '#ff6b6b', margin: '10px 0' }}>加载失败：{err}</p>}
      {loading && !detail && <p style={{ opacity: 0.7 }}>加载中…</p>}

      {detail && (
        <>
          <h2 style={{ fontSize: 16, margin: '16px 0 8px' }}>订单参数</h2>
          <Card>
            <div style={{ display: 'grid', gap: 8 }}>
              <Row label="Order ID">{detail.order_id}</Row>
              <Row label="Wallet">{detail.wallet}</Row>
              <Row label="Role">
                <Badge tone={ROLE_TONE[detail.role] ?? 'neutral'}>{detail.role}</Badge>
              </Row>
              <Row label="Symbol">{detail.symbol}</Row>
              <Row label="Side">{sideLabel}</Row>
              <Row label="Price (USD)">{formatFixed8(detail.price, 2)}</Row>
              <Row label="Original Qty">{formatFixed8(detail.original_qty, 4)}</Row>
              <Row label="Filled Qty">{formatFixed8(detail.filled_qty, 4)}</Row>
              <Row label="Remaining Qty">{formatFixed8(detail.remaining_qty, 4)}</Row>
              <Row label="Status">
                <Badge tone={STATUS_TONE[detail.status] ?? 'neutral'}>{detail.status}</Badge>
              </Row>
              <Row label="Time In Force">{detail.tif}</Row>
              <Row label="Nonce">{detail.nonce || '—'}</Row>
              <Row label="Expiry">{fmtTime(detail.expiry)}</Row>
              <Row label="Fee Rate">{detail.fee_rate}</Row>
              <Row label="Is Long">{detail.is_long ? 'true' : 'false'}</Row>
              <Row label="Created At">{detail.created_at}</Row>
              <Row label="签名">已保存（出于安全考虑不在页面返回完整签名）</Row>
            </div>
          </Card>

          <h2 style={{ fontSize: 16, margin: '18px 0 8px' }}>
            关联成交（Fill）<span style={{ opacity: 0.6, fontWeight: 400 }}> · 共 {detail.fills.length} 笔</span>
          </h2>
          <Card flush>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', opacity: 0.75 }}>
                    <th style={{ padding: '8px 10px' }}>Fill</th>
                    <th style={{ padding: '8px 10px' }}>本单角色</th>
                    <th style={{ padding: '8px 10px' }}>Price</th>
                    <th style={{ padding: '8px 10px' }}>Qty</th>
                    <th style={{ padding: '8px 10px' }}>成交时间</th>
                    <th style={{ padding: '8px 10px' }}>结算状态</th>
                    <th style={{ padding: '8px 10px' }}>TxHash</th>
                    <th style={{ padding: '8px 10px' }}>Block</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.fills.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ padding: 16, opacity: 0.7 }}>该订单暂无成交（UNFILLED）。</td>
                    </tr>
                  )}
                  {detail.fills.map((f) => (
                    <tr key={f.fill_id} style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                      <td style={{ padding: '8px 10px' }}>{f.fill_id}</td>
                      <td style={{ padding: '8px 10px' }}>{f.role}</td>
                      <td style={{ padding: '8px 10px' }}>{formatFixed8(f.price, 2)}</td>
                      <td style={{ padding: '8px 10px' }}>{formatFixed8(f.qty, 4)}</td>
                      <td style={{ padding: '8px 10px', opacity: 0.8 }}>{f.created_at}</td>
                      <td style={{ padding: '8px 10px' }}>
                        <Badge tone={STATUS_TONE[f.settlement_status] ?? 'neutral'}>{f.settlement_status}</Badge>
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        {f.tx_hash ? (
                          <a href={`${EXPLORER}/tx/${f.tx_hash}`} target="_blank" rel="noreferrer" title={f.tx_hash}>
                            {shortHash(f.tx_hash)} ↗
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ padding: '8px 10px' }}>{f.block_number ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
