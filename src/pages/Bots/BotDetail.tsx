import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { BOT_IDS, BOT_IDENTITIES, BOT_ROLES, type BotConfig, type BotConfigPatch, type BotId } from '../../config/bots';
import { getBotConfig, updateBotConfig } from '../../services/botApi';
import { useI18n } from '../../i18n';
import styles from './bots.module.css';

function decimalInteger(value: string): boolean {
  return value.trim() === '' || /^\d+$/.test(value.trim());
}

export default function BotDetailPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const { botId } = useParams<{ botId: string }>();
  const bot = (botId ?? '').toUpperCase() as BotId;
  const valid = BOT_IDS.includes(bot);

  useEffect(() => {
    if (!valid) navigate('/bots', { replace: true });
  }, [valid, navigate]);

  const identity = useMemo(() => BOT_IDENTITIES[bot], [bot]);
  const role = useMemo(() => BOT_ROLES[bot], [bot]);

  const [cfg, setCfg] = useState<BotConfig | null>(null);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setMsg(null);
      const c = await getBotConfig(bot);
      setCfg(c);
      setDirty(false);
    } catch (e) {
      setMsg({ kind: 'err', text: e instanceof Error ? e.message : String(e) });
    }
  }, [bot]);

  useEffect(() => {
    if (valid) load();
  }, [valid, load]);

  const set = useCallback((patch: Partial<BotConfig>) => {
    setCfg((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
  }, []);

  const strField = (side: 'buy' | 'sell', field: string, value: string) => {
    if (!decimalInteger(value)) return;
    const key = `${side}_${field}` as keyof BotConfig;
    set({ [key]: value.trim() } as Partial<BotConfig>);
  };

  const numField = (field: keyof BotConfig, value: string) => {
    if (!decimalInteger(value)) return;
    set({ [field]: value.trim() } as Partial<BotConfig>);
  };

  const save = useCallback(async () => {
    if (!cfg) return;
    try {
      setSaving(true);
      const patch: BotConfigPatch = {
        enabled: cfg.enabled,
        buy_trigger_enabled: cfg.buy_trigger_enabled,
        buy_trigger_price: cfg.buy_trigger_price,
        buy_trigger_direction: cfg.buy_trigger_direction,
        buy_trigger_order_type: cfg.buy_trigger_order_type,
        buy_limit_price: cfg.buy_limit_price,
        buy_order_qty: cfg.buy_order_qty,
        sell_trigger_enabled: cfg.sell_trigger_enabled,
        sell_trigger_price: cfg.sell_trigger_price,
        sell_trigger_direction: cfg.sell_trigger_direction,
        sell_trigger_order_type: cfg.sell_trigger_order_type,
        sell_limit_price: cfg.sell_limit_price,
        sell_order_qty: cfg.sell_order_qty,
        min_order_qty: cfg.min_order_qty,
        max_order_qty: cfg.max_order_qty,
        min_order_price: cfg.min_order_price,
        max_order_price: cfg.max_order_price,
      };
      const updated = await updateBotConfig(bot, patch);
      setCfg(updated);
      setDirty(false);
      setMsg({ kind: 'ok', text: t('bots.saved') });
    } catch (e) {
      setMsg({ kind: 'err', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  }, [cfg, bot, t]);

  if (!valid) return null;

  const sideBlock = (side: 'buy' | 'sell') => {
    if (!cfg) return null;
    const prefix = side === 'buy' ? 'buy' : 'sell';
    const enabled = (cfg[`${prefix}_trigger_enabled` as keyof BotConfig] as boolean) ?? false;
    return (
      <section className={styles.draftPanel} key={side}>
        <h3>
          {side === 'buy' ? t('bots.sideBuy') : t('bots.sideSell')}
          <span className={styles.enabledChip}>{enabled ? t('bots.triggerOn') : t('bots.triggerOff')}</span>
        </h3>
        <label className={styles.fieldLabel}>{t('bots.enabled')}</label>
        <div className={styles.toggleFixed}>
          <label className={styles.switch}>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => set({ [`${prefix}_trigger_enabled`]: e.target.checked } as Partial<BotConfig>)}
            />
            <span className={styles.knob} />
          </label>
        </div>
        <div className={styles.fieldRow}>
          <label className={styles.fieldLabel}>{t('bots.triggerPrice')}</label>
          <input
            type="text"
            value={(cfg[`${prefix}_trigger_price` as keyof BotConfig] as string) ?? ''}
            onChange={(e) => strField(side, 'trigger_price', e.target.value)}
            inputMode="decimal"
            className={styles.priceInput}
          />
        </div>
        <div className={styles.fieldRow}>
          <label className={styles.fieldLabel}>{t('bots.direction')}</label>
          <select
            value={(cfg[`${prefix}_trigger_direction` as keyof BotConfig] as string) ?? 'BELOW_OR_EQUAL'}
            onChange={(e) => set({ [`${prefix}_trigger_direction`]: e.target.value } as Partial<BotConfig>)}
            className={styles.select}
          >
            <option value="BELOW_OR_EQUAL">{t('bots.dirBelowOrEqual')}</option>
            <option value="ABOVE_OR_EQUAL">{t('bots.dirAboveOrEqual')}</option>
          </select>
        </div>
        <div className={styles.fieldRow}>
          <label className={styles.fieldLabel}>{t('bots.orderType')}</label>
          <select
            value={(cfg[`${prefix}_trigger_order_type` as keyof BotConfig] as string) ?? 'MARKET'}
            onChange={(e) => set({ [`${prefix}_trigger_order_type`]: e.target.value } as Partial<BotConfig>)}
            className={styles.select}
          >
            <option value="MARKET">{t('bots.typeMarket')}</option>
            <option value="LIMIT">{t('bots.typeLimit')}</option>
          </select>
        </div>
        <div className={styles.fieldRow}>
          <label className={styles.fieldLabel}>{t('bots.limitPrice')}</label>
          <input
            type="text"
            value={(cfg[`${prefix}_limit_price` as keyof BotConfig] as string) ?? ''}
            onChange={(e) => strField(side, 'limit_price', e.target.value)}
            inputMode="decimal"
            className={styles.priceInput}
          />
        </div>
        <div className={styles.fieldRow}>
          <label className={styles.fieldLabel}>{t('bots.orderQty')}</label>
          <input
            type="text"
            value={(cfg[`${prefix}_order_qty` as keyof BotConfig] as string) ?? ''}
            onChange={(e) => strField(side, 'order_qty', e.target.value)}
            inputMode="decimal"
            className={styles.priceInput}
          />
        </div>
      </section>
    );
  };

  return (
    <div className={styles.page}>
      <PageHeader
        kicker="FELIX / BOTS"
        title={t('bots.pageTitle').replace('{name}', identity.name)}
        description={t('bots.apiReadyBody')}
      />

      <section className={styles.notice}>
        <h3>{t('bots.apiReadyTitle')}</h3>
        {msg && (
          <p style={{ color: msg.kind === 'ok' ? '#16a34a' : '#e5484d' }}>{msg.text}</p>
        )}
      </section>

      <section className={styles.grid}>
        <Card className={styles.cardWide}>
          <h2>{t('bots.sectionIdentity')}</h2>
          <dl className={styles.identityList}>
            <div className={styles.identityRow}><dt>{t('bots.identityBotName')}</dt><dd>{identity.name}</dd></div>
            <div className={styles.identityRow}><dt>{t('bots.identityChain')}</dt><dd>{identity.network} · Chain ID {identity.chainId}</dd></div>
            <div className={styles.identityRow}><dt>{t('bots.identitySymbol')}</dt><dd>{identity.symbol}</dd></div>
            <div className={styles.identityRow}><dt>{t('bots.tableRole')}</dt><dd>{lang === 'zh' ? role.zh : role.en}</dd></div>
          </dl>
        </Card>

        <Card className={styles.cardWide}>
          <h2>{t('bots.sectionTrigger')}</h2>
          <p className={styles.hint}>{t('bots.apiReadyBody')}</p>
          <div className={styles.draftGrid}>{sideBlock('buy')}{sideBlock('sell')}</div>
        </Card>

        <Card className={styles.cardWide}>
          <h2>{t('bots.sectionTrigger')} · 阈值</h2>
          <div className={styles.draftGrid}>
            <section className={styles.draftPanel}>
              <div className={styles.fieldRow}><label className={styles.fieldLabel}>{t('bots.orderQty')} min</label>
                <input type="text" value={cfg?.min_order_qty ?? ''} onChange={(e) => numField('min_order_qty', e.target.value)} inputMode="decimal" className={styles.priceInput} /></div>
              <div className={styles.fieldRow}><label className={styles.fieldLabel}>{t('bots.orderQty')} max</label>
                <input type="text" value={cfg?.max_order_qty ?? ''} onChange={(e) => numField('max_order_qty', e.target.value)} inputMode="decimal" className={styles.priceInput} /></div>
            </section>
            <section className={styles.draftPanel}>
              <div className={styles.fieldRow}><label className={styles.fieldLabel}>{t('bots.triggerPrice')} min</label>
                <input type="text" value={cfg?.min_order_price ?? ''} onChange={(e) => numField('min_order_price', e.target.value)} inputMode="decimal" className={styles.priceInput} /></div>
              <div className={styles.fieldRow}><label className={styles.fieldLabel}>{t('bots.triggerPrice')} max</label>
                <input type="text" value={cfg?.max_order_price ?? ''} onChange={(e) => numField('max_order_price', e.target.value)} inputMode="decimal" className={styles.priceInput} /></div>
            </section>
          </div>
        </Card>

        <Card className={styles.cardWide}>
          <h2>{t('bots.colEnabled')}</h2>
          <div className={styles.toggleFixed}>
            <label className={styles.switch}>
              <input type="checkbox" checked={cfg?.enabled ?? false} onChange={(e) => set({ enabled: e.target.checked })} />
              <span className={styles.knob} />
            </label>
            <span className={styles.fieldHelp}>{t('bots.apiReadyBody')}</span>
          </div>
          <div className={styles.draftActions}>
            <button type="button" className={styles.saveButton} onClick={save} disabled={!dirty || saving}>
              {t('bots.saveDraft')}
            </button>
          </div>
        </Card>
      </section>
    </div>
  );
}
