import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { BOT_IDS, BOT_IDENTITIES, BOT_ROLES, KEEPER_BOT_IDS, KEEPER_BOT_IDENTITIES, type BotConfig, type BotId } from '../../config/bots';
import { getBotStatus, listBotConfigs, startBot, stopBot, type BotRuntimeStatus } from '../../services/botApi';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { useI18n } from '../../i18n';
import styles from './bots.module.css';

function roleSummary(bot: BotId, lang: string): string {
  const { zh, en } = BOT_ROLES[bot];
  return lang === 'zh' ? zh : en;
}

function triggerSummary(cfg: BotConfig | undefined): string {
  if (!cfg) return '—';
  const parts: string[] = [];
  if (cfg.buy_trigger_enabled) parts.push(`BUY ${cfg.buy_trigger_price || '?'}`);
  if (cfg.sell_trigger_enabled) parts.push(`SELL ${cfg.sell_trigger_price || '?'}`);
  return parts.length ? parts.join(' · ') : '';
}

export default function BotsPage() {
  const { t, lang } = useI18n();
  const [configs, setConfigs] = useState<Record<string, BotConfig>>({});
  const [runtime, setRuntime] = useState<Record<string, BotRuntimeStatus>>({});
  const [error, setError] = useState<string>('');
  const [busy, setBusy] = useState<string>('');

  const refreshStatuses = useCallback(async () => {
    const results = await Promise.all(BOT_IDS.map((b) => getBotStatus(b).catch(() => null)));
    const map: Record<string, BotRuntimeStatus> = {};
    for (const st of results) {
      if (st) map[st.bot_id] = st;
    }
    setRuntime(map);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setError('');
      const list = await listBotConfigs();
      const map: Record<string, BotConfig> = {};
      for (const c of list) map[c.bot_id] = c;
      setConfigs(map);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    await refreshStatuses();
  }, [refreshStatuses]);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      refreshStatuses();
    }, 5000);
    return () => clearInterval(timer);
  }, [refresh, refreshStatuses]);

  const control = useCallback(
    async (bot: BotId, next: boolean) => {
      try {
        setBusy(bot);
        setError('');
        if (next) {
          await startBot(bot);
        } else {
          await stopBot(bot);
        }
        const list = await listBotConfigs();
        const map: Record<string, BotConfig> = {};
        for (const c of list) map[c.bot_id] = c;
        setConfigs(map);
        await refreshStatuses();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy('');
      }
    },
    [refreshStatuses],
  );

  return (
    <div className={styles.page}>
      <PageHeader kicker="FELIX / BOTS" title={t('bots.title')} description={t('bots.subtitle')} />

      <section className={styles.notice}>
        <h3>策略配置中心</h3>
        <p>{t('bots.apiReadyBody')}</p>
        {error && <p style={{ color: '#e5484d' }}>{t('bots.saveFailed')}: {error}</p>}
      </section>

      <section className={styles.botGrid}>
        {BOT_IDS.map((bot) => {
          const identity = BOT_IDENTITIES[bot];
          const cfg = configs[bot];
          const enabled = cfg?.enabled ?? false;
          const running = runtime[bot]?.running ?? false;
          return (
            <Card key={bot} className={styles.botCard}>
              <div className={styles.botHeader}>
                <div className={styles.botIdentity}>
                  <span className={styles.botName}>{identity.name}</span>
                  <span className={styles.botSymbol}>{identity.symbol}</span>
                </div>
                <span className={styles.statusChip}>{running ? t('bots.statusLive') : t('bots.statusIdle')}</span>
              </div>
              <p className={styles.botRole}>{roleSummary(bot, lang)}</p>
              <dl className={styles.botMeta}>
                <div className={styles.metaRow}>
                  <dt>{t('bots.network')}</dt>
                  <dd>{identity.network} · Chain ID {identity.chainId}</dd>
                </div>
                <div className={styles.metaRow}>
                  <dt>触发状态</dt>
                  <dd className={cfg?.buy_trigger_enabled || cfg?.sell_trigger_enabled ? undefined : styles.triggerOff}>
                    {triggerSummary(cfg) || t('bots.triggerOff')}
                  </dd>
                </div>
                <div className={styles.metaRow}>
                  <dt>运行状态</dt>
                  <dd>
                    <button
                      type="button"
                      disabled={busy === bot}
                      onClick={() => control(bot, !running)}
                      style={{
                        cursor: 'pointer',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: 999,
                        padding: '4px 14px',
                        background: running ? '#16a34a' : 'transparent',
                        color: running ? '#fff' : 'inherit',
                        fontWeight: 600,
                      }}
                    >
                      {running ? '停止进程' : '启动进程'}
                    </button>
                    {running && runtime[bot]?.pid ? (
                      <span style={{ marginLeft: 8, opacity: 0.7 }}>PID {runtime[bot]?.pid}</span>
                    ) : null}
                  </dd>
                </div>
                <div className={styles.metaRow}>
                  <dt>配置启用</dt>
                  <dd>{enabled ? '开' : '关'}</dd>
                </div>
              </dl>
              <div className={styles.botActions}>
                <Link to={`/bots/${bot}`} className={styles.viewDetail}>
                  配置策略 -&gt;
                </Link>
              </div>
            </Card>
          );
        })}
      </section>

      {/* ---- 链上维护 Bot（独立于 W/X/Y-Z，不依赖 /api/bots）---- */}
      <section className={styles.notice}>
        <h3>链上维护 Bot（Keeper / SettleFunding）</h3>
        <p>
          3 个独立 Bot 用于 Sepolia 链上清算与资金费率结算，私钥与启动脚本仅存在于本地，前端仅做静态身份与链上角色展示；启停由操作人员在脚本层执行。
        </p>
      </section>

      <section className={styles.botGrid}>
        {KEEPER_BOT_IDS.map((id) => {
          const kb = KEEPER_BOT_IDENTITIES[id];
          const shortWallet = kb.wallet.slice(0, 6) + '…' + kb.wallet.slice(-4);
          return (
            <Card key={id} className={styles.botCard}>
              <div className={styles.botHeader}>
                <div className={styles.botIdentity}>
                  <span className={styles.botName}>{kb.name}</span>
                  <span className={styles.botSymbol}>{kb.symbol}</span>
                </div>
                <span className={styles.statusChip}>{lang === 'zh' ? '静态展示' : 'Static view'}</span>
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
              </dl>
              <div className={styles.botActions}>
                <a href={`https://sepolia.etherscan.io/address/${kb.wallet}`} target="_blank" rel="noopener noreferrer" className={styles.viewDetail}>
                  在 Etherscan 查看 &rarr;
                </a>
              </div>
            </Card>
          );
        })}
      </section>

    </div>
  );
}
