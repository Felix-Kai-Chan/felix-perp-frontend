import { useCallback, useEffect, useMemo, useState } from 'react';

import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { formatFixed8 } from '../../services/units';
import {
  getRelayerInfo,
  listSettlements,
  type RelayerInfo,
  type SettlementJob,
} from '../../services/relayerApi';

const STATUS_TONE: Record<string, 'live' | 'wait' | 'readonly' | 'neutral' | 'planned'> = {
  CONFIRMED: 'live',
  SUBMITTED: 'readonly',
  PENDING: 'planned',
  FAILED: 'wait',
};

function shortHash(h: string): string {
  if (!h) return '—';
  return h.length > 18 ? `${h.slice(0, 10)}…${h.slice(-8)}` : h;
}

function CopyBtn({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  const onCopy = useCallback(() => {
    void navigator.clipboard?.writeText(value).then(() => {
      setDone(true);
      setTimeout(() => setDone(false), 1200);
    });
  }, [value]);
  return (
    <button
      type="button"
      onClick={onCopy}
      style={{ marginLeft: 8, fontSize: 12, cursor: 'pointer', background: 'transparent', border: '1px solid rgba(255,255,255,0.25)', color: 'inherit', borderRadius: 6, padding: '1px 6px' }}
    >
      {done ? '✓' : '复制'}
    </button>
  );
}

export default function RelayerPage() {
  const [info, setInfo] = useState<RelayerInfo | null>(null);
  const [jobs, setJobs] = useState<SettlementJob[]>([]);
  const [err, setErr] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [cursorStack, setCursorStack] = useState<string[]>(['']);
  const [nextCursor, setNextCursor] = useState('');

  const cursor = cursorStack[cursorStack.length - 1];

  const refresh = useCallback(async () => {
    try {
      const [ri, sj] = await Promise.all([getRelayerInfo(), listSettlements(50, cursor)]);
      setInfo(ri);
      setJobs(sj.settlements);
      setNextCursor(sj.nextCursor);
      setErr('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [cursor]);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 5000);
    return () => clearInterval(id);
  }, [refresh]);

  const [navBusy, setNavBusy] = useState(false);
  const gotoFirst = useCallback(() => setCursorStack(['']), []);
  const gotoLast = useCallback(async () => {
    setNavBusy(true);
    try {
      let stack: string[] = [''];
      let cur = '';
      for (let i = 0; i < 5000; i += 1) {
        const r = await listSettlements(50, cur);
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
  }, []);

  const explorer = info?.explorer ?? 'https://sepolia.etherscan.io';
  const contracts = useMemo(() => {
    const c = info?.contracts;
    return [
      { label: 'DEX（合约）', addr: c?.dex ?? '' },
      { label: 'MarkPriceOracle', addr: c?.mark_oracle ?? '' },
      { label: 'USDT（Mock）', addr: c?.usdt ?? '' },
      { label: 'Relayer（出块账户）', addr: c?.relayer ?? '' },
    ];
  }, [info]);

  const stats = info?.stats;
  const statCards = [
    { label: 'Confirmed', value: stats?.confirmed ?? 0 },
    { label: 'Submitted', value: stats?.submitted ?? 0 },
    { label: 'Pending', value: stats?.pending ?? 0 },
    { label: 'Failed', value: stats?.failed ?? 0 },
    { label: 'Total', value: stats?.total ?? 0 },
  ];

  return (
    <div>
      <PageHeader
        kicker={`Chain ${info?.chain_id ?? '—'}`}
        title="Relayer 结算监控"
        description="实时查看每笔成交的链上结算交易哈希，一键跳转 Sepolia Etherscan 核对；并展示当前链上合约地址。每 5 秒自动刷新。"
        badges={<Badge tone="live">Sepolia</Badge>}
      />

      {err && (
        <p style={{ color: '#ff6b6b', margin: '8px 0' }}>加载失败：{err}（请确认 API :8081 在线）</p>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, margin: '16px 0' }}>
        {statCards.map((s) => (
          <Card key={s.label}>
            <div style={{ fontSize: 12, opacity: 0.7 }}>{s.label}</div>
            <div style={{ fontSize: 22, fontWeight: 600 }}>{s.value}</div>
          </Card>
        ))}
      </div>

      <h2 style={{ fontSize: 16, margin: '18px 0 8px' }}>链上合约地址</h2>
      <Card>
        <div style={{ display: 'grid', gap: 8 }}>
          {contracts.map((c) => (
            <div key={c.label} style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <span style={{ minWidth: 170, opacity: 0.8 }}>{c.label}</span>
              <code style={{ fontSize: 13, wordBreak: 'break-all' }}>{c.addr || '—'}</code>
              {c.addr && <CopyBtn value={c.addr} />}
              {c.addr && (
                <a href={`${explorer}/address/${c.addr}`} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
                  查看 ↗
                </a>
              )}
            </div>
          ))}
        </div>
      </Card>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '18px 0 8px', flexWrap: 'wrap', gap: 8 }}>
        <h2 style={{ fontSize: 16, margin: 0 }}>最近结算（最新在前）</h2>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Button size="sm" variant="ghost" onClick={gotoFirst} disabled={cursorStack.length <= 1 || loading || navBusy}>
            首页
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setCursorStack((s) => (s.length > 1 ? s.slice(0, -1) : s))} disabled={cursorStack.length <= 1 || loading || navBusy}>
            上一页
          </Button>
          <span style={{ fontSize: 13, opacity: 0.8 }}>第 {cursorStack.length} 页 · 本页 {jobs.length} 条</span>
          <Button size="sm" variant="ghost" onClick={() => setCursorStack((s) => (nextCursor ? [...s, nextCursor] : s))} disabled={!nextCursor || loading || navBusy}>
            下一页
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void gotoLast()} disabled={!nextCursor || loading || navBusy}>
            {navBusy ? '…' : '尾页'}
          </Button>
        </span>
      </div>
      <Card flush>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', opacity: 0.75 }}>
                <th style={{ padding: '8px 10px' }}>Fill</th>
                <th style={{ padding: '8px 10px' }}>状态</th>
                <th style={{ padding: '8px 10px' }}>Tx Hash</th>
                <th style={{ padding: '8px 10px' }}>Block</th>
                <th style={{ padding: '8px 10px' }}>价格</th>
                <th style={{ padding: '8px 10px' }}>数量</th>
                <th style={{ padding: '8px 10px' }}>更新时间</th>
              </tr>
            </thead>
            <tbody>
              {jobs.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} style={{ padding: 16, opacity: 0.7 }}>暂无结算记录（先去刷单或等待结算）。</td>
                </tr>
              )}
              {jobs.map((j) => (
                <tr key={j.fill_id} style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                  <td style={{ padding: '8px 10px' }}>{j.fill_id}</td>
                  <td style={{ padding: '8px 10px' }}>
                    <Badge tone={STATUS_TONE[j.status] ?? 'neutral'}>{j.status}</Badge>
                    {j.last_error ? <div style={{ fontSize: 11, color: '#ffb454', marginTop: 2 }}>{j.last_error}</div> : null}
                  </td>
                  <td style={{ padding: '8px 10px' }}>
                    {j.tx_hash ? (
                      <span>
                        <a href={`${explorer}/tx/${j.tx_hash}`} target="_blank" rel="noreferrer" title={j.tx_hash}>
                          {shortHash(j.tx_hash)} ↗
                        </a>
                        <CopyBtn value={j.tx_hash} />
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td style={{ padding: '8px 10px' }}>{j.block_number ?? '—'}</td>
                  <td style={{ padding: '8px 10px' }}>{formatFixed8(j.price)}</td>
                  <td style={{ padding: '8px 10px' }}>{formatFixed8(j.qty, 4)}</td>
                  <td style={{ padding: '8px 10px', opacity: 0.75 }}>{j.updated_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
