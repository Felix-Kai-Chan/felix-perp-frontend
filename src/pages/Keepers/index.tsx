import { useCallback, useEffect, useState } from 'react';

import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { KEEPER_BOT_IDS, KEEPER_BOT_IDENTITIES } from '../../config/bots';
import {
  getKeeperSummary,
  getKeeperLiquidated,
  formatWei1e18,
  type KeeperProfitSummary,
  type KeeperEvent,
} from '../../services/keeperApi';
import { useI18n } from '../../i18n';
import styles from './keepers.module.css';

const POLL_MS = 15000;

export default function KeepersPage() {
  const { lang } = useI18n();
  const [summary, setSummary] = useState<KeeperProfitSummary | null>(null);
  const [events, setEvents] = useState<KeeperEvent[]>([]);
  const [notice, setNotice] = useState<{ kind: 'transient' | 'persistent'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const classifyError = (reason: unknown): { kind: 'transient' | 'persistent'; text: string } => {
    const e = reason instanceof Error ? reason : new Error(String(reason));
    const m = e.message;
    const transient =
      m.includes('429') ||
      m.includes('503') ||
      m.includes('Too Many Requests') ||
      m.includes('compute units') ||
      m.includes('rate limit') ||
      m.includes('timeout') ||
      m.includes('ECONN');
    if (transient) {
      return { kind: 'transient', text: '链上节点繁忙，自动重试中…' };
    }
    return { kind: 'persistent', text: m };
  };

  const refresh = useCallback(async () => {
    try {
      const settled = await Promise.allSettled([
        getKeeperSummary(),
        getKeeperLiquidated({ limit: 20 }),
      ]);
      if (settled[0].status === 'fulfilled') {
        setSummary(settled[0].value);
      }
      if (settled[1].status === 'fulfilled') {
        setEvents(settled[1].value.events ?? []);
      }
      // 两个都成功 -> 清除提示；任一失败 -> 按类别给出提示（暂时性用蓝色，持久性用红色）
      const failed = settled.find((r) => r.status === 'rejected');
      if (!failed) {
        setNotice(null);
      } else {
        setNotice(classifyError(failed.reason));
      }
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (e) {
      setNotice(classifyError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const totalReward = summary ? formatWei1e18(summary.profit.total_reward) : '—';
  const escapeKeeperWallet = KEEPER_BOT_IDENTITIES['liquidation-1'].wallet;
  const totalCount = summary ? summary.profit.count : 0;

  // 三个 keeper 共用同一个 escapeKeeper 签名账户，链上收益只能按该地址聚合，无法按 bot 拆分。
  function profitForBot(): string {
    if (!summary) return '—';
    const v = summary.profit.by_keeper[escapeKeeperWallet];
    return v ? formatWei1e18(v) : '0';
  }

  return (
    <div className={styles.page}>
      <PageHeader
        kicker="FELIX / KEEPERS"
        title={lang === 'zh' ? '链上清算 Bot' : 'On-chain Keepers'}
        description={
          lang === 'zh'
            ? 'Keeper 通过调用合约 escapeLiquidate / settleFunding 在链上清算与结算，以下为链上只读统计。'
            : 'Keepers call escapeLiquidate / settleFunding on-chain; below is a read-only on-chain summary.'
        }
      />

      <section className={styles.notice}>
        <h3>{lang === 'zh' ? '数据来源与口径' : 'Data source & semantics'}</h3>
        <p>
          {lang === 'zh'
            ? '收益来自合约 Liquidated 事件中的 keeperReward，按交易发送者（tx.from，即 escapeKeeper 地址）聚合。3 个 keeper 当前共用同一个 escapeKeeper 签名账户，因此链上无法区分具体是哪个 bot 赚的，只能按该地址整体统计。FundingSettled.payment 为用户资金费转账，不是 keeper 收益，未计入。'
            : 'Profit comes from keeperReward in the Liquidated event, aggregated by tx sender (the escapeKeeper address). The 3 keepers currently share one escapeKeeper signer, so on-chain data cannot be attributed per bot — only the address total. FundingSettled.payment is user funding transfer, not keeper profit, and is excluded.'}
        </p>
        {lastUpdated && (
          <p style={{ marginTop: 6, opacity: 0.7 }}>
            {lang === 'zh' ? '最近刷新' : 'Updated'}: {lastUpdated} · {lang === 'zh' ? '每 15s 轮询' : 'polled every 15s'}
            {summary && (
              <> · blocks {summary.range.from_block}–{summary.range.to_block}</>
            )}
          </p>
        )}
      </section>

      {notice && (
        <section className={styles.notice} style={{ borderColor: notice.kind === 'persistent' ? '#e5484d' : '#2563eb' }}>
          <p style={{ color: notice.kind === 'persistent' ? '#e5484d' : '#2563eb' }}>
            {notice.text}
          </p>
        </section>
      )}
      {notice?.kind === 'persistent' && (
        <section className={styles.notice}>
          <p style={{ fontSize: 'var(--text-xs)', opacity: 0.85 }}>
            {lang === 'zh'
              ? '需要在 felix-perp-api 设置 KEEPER_PROFIT_ENABLE=1 与 KEEPER_START_BLOCK，并配置 RPC_URL / DEX_ADDR。'
              : 'Set KEEPER_PROFIT_ENABLE=1 and KEEPER_START_BLOCK (plus RPC_URL / DEX_ADDR) on felix-perp-api.'}
          </p>
        </section>
      )}

      <section className={styles.summaryRow}>
        <Card className={styles.summaryCard}>
          <span className={styles.summaryLabel}>{lang === 'zh' ? '累计 Keeper 收益' : 'Total keeper reward'}</span>
          <span className={styles.summaryValue}>{loading ? '…' : `${totalReward} USDT`}</span>
        </Card>
        <Card className={styles.summaryCard}>
          <span className={styles.summaryLabel}>{lang === 'zh' ? '清算次数' : 'Liquidations'}</span>
          <span className={styles.summaryValue}>{loading ? '…' : totalCount}</span>
        </Card>
        <Card className={styles.summaryCard}>
          <span className={styles.summaryLabel}>{lang === 'zh' ? 'escapeKeeper 地址' : 'escapeKeeper'}</span>
          <span className={styles.summaryValueMono}>{escapeKeeperWallet.slice(0, 8)}…{escapeKeeperWallet.slice(-6)}</span>
        </Card>
      </section>

      <section className={styles.botGrid}>
        {KEEPER_BOT_IDS.map((id) => {
          const kb = KEEPER_BOT_IDENTITIES[id];
          const shortWallet = `${kb.wallet.slice(0, 6)}…${kb.wallet.slice(-4)}`;
          return (
            <Card key={id} className={styles.botCard}>
              <div className={styles.botHeader}>
                <div className={styles.botIdentity}>
                  <span className={styles.botName}>{kb.name}</span>
                  <span className={styles.botSymbol}>{kb.symbol}</span>
                </div>
                <span className={styles.statusChip}>{lang === 'zh' ? '链上只读' : 'Read-only'}</span>
              </div>
              <p className={styles.botRole}>{lang === 'zh' ? kb.roleZh : kb.roleEn}</p>
              <dl className={styles.botMeta}>
                <div className={styles.metaRow}>
                  <dt>{lang === 'zh' ? '钱包' : 'Wallet'}</dt>
                  <dd className={styles.mono}>{shortWallet}</dd>
                </div>
                <div className={styles.metaRow}>
                  <dt>{lang === 'zh' ? '链上角色' : 'On-chain role'}</dt>
                  <dd>{lang === 'zh' ? kb.onchainRoleZh : kb.onchainRoleEn}</dd>
                </div>
                <div className={styles.metaRow}>
                  <dt>{lang === 'zh' ? '脚本' : 'Script'}</dt>
                  <dd className={styles.mono}>{kb.script}</dd>
                </div>
                <div className={styles.metaRow}>
                  <dt>{lang === 'zh' ? '盈利' : 'Profit'}</dt>
                  <dd className={styles.profitValue}>{loading ? '…' : `${profitForBot()} USDT`}</dd>
                </div>
              </dl>
              <div className={styles.botActions}>
                <a
                  href={`https://sepolia.etherscan.io/address/${kb.wallet}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.viewDetail}
                >
                  Etherscan &rarr;
                </a>
              </div>
            </Card>
          );
        })}
      </section>

      <section className={styles.tableSection}>
        <h3 className={styles.tableTitle}>{lang === 'zh' ? '最近清算流水' : 'Recent liquidations'}</h3>
        {events.length === 0 ? (
          <p className={styles.empty}>{loading ? '…' : lang === 'zh' ? '暂无清算记录' : 'No liquidations yet'}</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Block</th>
                  <th>{lang === 'zh' ? '被清算用户' : 'User'}</th>
                  <th>{lang === 'zh' ? '方向' : 'Side'}</th>
                  <th>keeperReward</th>
                  <th>Tx</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={`${ev.tx_hash}-${ev.block_number}`}>
                    <td className={styles.mono}>{ev.block_number}</td>
                    <td className={styles.mono}>{ev.user.slice(0, 6)}…{ev.user.slice(-4)}</td>
                    <td>{ev.is_long ? 'LONG' : 'SHORT'}</td>
                    <td className={styles.mono}>{formatWei1e18(ev.keeper_reward)}</td>
                    <td className={styles.mono}>
                      <a
                        href={`https://sepolia.etherscan.io/tx/${ev.tx_hash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.txLink}
                      >
                        {ev.tx_hash.slice(0, 8)}…
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
