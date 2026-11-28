import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { BOT_IDS, BOT_IDENTITIES, BOT_ROLES, type BotConfig, type BotId } from '../../config/bots';
import { listBotConfigs, updateBotConfig } from '../../services/botApi';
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
  const [error, setError] = useState<string>('');
  const [busy, setBusy] = useState<string>('');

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
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const toggle = useCallback(
    async (bot: BotId, next: boolean) => {
      try {
        setBusy(bot);
        const updated = await updateBotConfig(bot, { enabled: next });
        setConfigs((prev) => ({ ...prev, [bot]: updated }));
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy('');
      }
    },
    [],
  );

  return (
    <div className={styles.page}>
      <PageHeader kicker="FELIX / BOTS" title={t('bots.title')} description={t('bots.subtitle')} />

      <section className={styles.notice}>
        <h3>{t('bots.apiReadyTitle')}</h3>
        <p>{t('bots.apiReadyBody')}</p>
        {error && <p style={{ color: '#e5484d' }}>{t('bots.saveFailed')}: {error}</p>}
      </section>

      <section className={styles.botGrid}>
        {BOT_IDS.map((bot) => {
          const identity = BOT_IDENTITIES[bot];
          const cfg = configs[bot];
          const enabled = cfg?.enabled ?? false;
          return (
            <Card key={bot} className={styles.botCard}>
              <div className={styles.botHeader}>
                <div className={styles.botIdentity}>
                  <span className={styles.botName}>{identity.name}</span>
                  <span className={styles.botSymbol}>{identity.symbol}</span>
                </div>
                <span className={styles.statusChip}>{enabled ? t('bots.statusLive') : t('bots.statusIdle')}</span>
              </div>
              <p className={styles.botRole}>{roleSummary(bot, lang)}</p>
              <dl className={styles.botMeta}>
                <div className={styles.metaRow}>
                  <dt>{t('bots.network')}</dt>
                  <dd>{identity.network} · Chain ID {identity.chainId}</dd>
                </div>
                <div className={styles.metaRow}>
                  <dt>{t('bots.colTrigger')}</dt>
                  <dd className={cfg?.buy_trigger_enabled || cfg?.sell_trigger_enabled ? undefined : styles.triggerOff}>
                    {triggerSummary(cfg) || t('bots.triggerOff')}
                  </dd>
                </div>
                <div className={styles.metaRow}>
                  <dt>{t('bots.colEnabled')}</dt>
                  <dd>
                    <button
                      type="button"
                      disabled={busy === bot}
                      onClick={() => toggle(bot, !enabled)}
                      style={{
                        cursor: 'pointer',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: 999,
                        padding: '4px 14px',
                        background: enabled ? '#16a34a' : 'transparent',
                        color: enabled ? '#fff' : 'inherit',
                        fontWeight: 600,
                      }}
                    >
                      {enabled ? t('bots.statusLive') : t('bots.statusIdle')}
                    </button>
                  </dd>
                </div>
              </dl>
              <div className={styles.botActions}>
                <Link to={`/bots/${bot}`} className={styles.viewDetail}>
                  {t('bots.editTrigger')} →
                </Link>
              </div>
            </Card>
          );
        })}
      </section>
    </div>
  );
}
