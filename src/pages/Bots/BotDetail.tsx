import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { BOT_IDS, BOT_IDENTITIES, BOT_ROLES, type BotConfig, type BotConfigPatch, type BotId } from '../../config/bots';
import { getBotConfig, updateBotConfig } from '../../services/botApi';
import { useI18n } from '../../i18n';
import styles from './bots.module.css';

/** 宽松输入：允许 100、100.5、1. 等中间态，最多 8 位小数。 */
function isDecimalDraft(value: string): boolean {
  const v = value.trim();
  return v === '' || /^\d*\.?\d{0,8}$/.test(v);
}

/** 展示补齐：100 -> 100.00；失焦后调用。 */
function to2dp(value: string): string {
  const v = value.trim();
  if (v === '' || v === '.') return '';
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n.toFixed(2) : v;
}

/** 提交：普通小数转 1e8 整数字符串，后端存储口径。 */
function toE8(value: string): string {
  const v = (value ?? '').trim();
  if (v === '' || v === '.') return v;
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? Math.round(n * 1e8).toString() : v;
}

/** 读取后端：把 1e8 整数字符串转回小数显示（如 "10000000000" -> "100.00"）。 */
function fromE8(value: string): string {
  const v = (value ?? '').trim();
  if (v === '' || v === '.') return '';
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? (n / 1e8).toFixed(2) : v;
}

type QuoteCurrency = 'USD' | 'CNY' | 'EUR';

/** 折算成 USD 展示：CNY 按 6.66–6.68（取中点 6.67），EUR 按 0.91。 */
function toUsdDisplay(value: string, currency: QuoteCurrency): string {
  const n = Number.parseFloat(value);
  if (!Number.isFinite(n)) return '';
  if (currency === 'CNY') return (n / 6.67).toFixed(2);
  if (currency === 'EUR') return (n / 0.91).toFixed(2);
  return n.toFixed(2);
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
  const [quoteCurrency, setQuoteCurrency] = useState<QuoteCurrency>('USD');

  const load = useCallback(async () => {
    try {
      setMsg(null);
      const c = await getBotConfig(bot);
      // 后端价格/数量字段为 1e8 整数字符串，转成两位小数供前端输入框显示
      const normalized: BotConfig = {
        ...c,
        buy_trigger_price: fromE8(c.buy_trigger_price),
        buy_limit_price: fromE8(c.buy_limit_price),
        buy_order_qty: fromE8(c.buy_order_qty),
        sell_trigger_price: fromE8(c.sell_trigger_price),
        sell_limit_price: fromE8(c.sell_limit_price),
        sell_order_qty: fromE8(c.sell_order_qty),
        min_order_qty: fromE8(c.min_order_qty),
        max_order_qty: fromE8(c.max_order_qty),
        min_order_price: fromE8(c.min_order_price),
        max_order_price: fromE8(c.max_order_price),
      };
      setCfg(normalized);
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

  /** 输入中：只做宽松校验，存原始值，不改写显示。 */
  const strField = (side: 'buy' | 'sell', field: string, value: string) => {
    if (!isDecimalDraft(value)) return;
    const key = `${side}_${field}` as keyof BotConfig;
    set({ [key]: value.trim() } as Partial<BotConfig>);
  };

  /** 失焦：补齐两位小数。 */
  const blurStr = (side: 'buy' | 'sell', field: string, value: string) => {
    const key = `${side}_${field}` as keyof BotConfig;
    set({ [key]: to2dp(value) } as Partial<BotConfig>);
  };

  /** 通用阈值输入。 */
  const numField = (field: keyof BotConfig, value: string) => {
    if (!isDecimalDraft(value)) return;
    set({ [field]: value.trim() } as Partial<BotConfig>);
  };
  const blurNum = (field: keyof BotConfig, value: string) => {
    set({ [field]: to2dp(value) } as Partial<BotConfig>);
  };

  const save = useCallback(async () => {
    if (!cfg) return;
    try {
      setSaving(true);
      const patch: BotConfigPatch = {
        enabled: cfg.enabled,
        buy_trigger_enabled: cfg.buy_trigger_enabled,
        buy_trigger_price: toE8(cfg.buy_trigger_price),
        buy_trigger_direction: cfg.buy_trigger_direction,
        buy_trigger_order_type: cfg.buy_trigger_order_type,
        buy_limit_price: toE8(cfg.buy_limit_price),
        buy_order_qty: toE8(cfg.buy_order_qty),
        sell_trigger_enabled: cfg.sell_trigger_enabled,
        sell_trigger_price: toE8(cfg.sell_trigger_price),
        sell_trigger_direction: cfg.sell_trigger_direction,
        sell_trigger_order_type: cfg.sell_trigger_order_type,
        sell_limit_price: toE8(cfg.sell_limit_price),
        sell_order_qty: toE8(cfg.sell_order_qty),
        min_order_qty: toE8(cfg.min_order_qty),
        max_order_qty: toE8(cfg.max_order_qty),
        min_order_price: toE8(cfg.min_order_price),
        max_order_price: toE8(cfg.max_order_price),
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

  const priceField = (side: 'buy' | 'sell') => {
    if (!cfg) return null;
    const raw = (cfg[`${side}_trigger_price` as keyof BotConfig] as string) ?? '';
    const usd = toUsdDisplay(raw, quoteCurrency);
    return (
      <div className={styles.fieldRow}>
        <label className={styles.fieldLabel}>{t('bots.triggerPrice')}</label>
        <input
          type="text"
          value={raw}
          onChange={(e) => strField(side, 'trigger_price', e.target.value)}
          onBlur={(e) => blurStr(side, 'trigger_price', e.target.value)}
          inputMode="decimal"
          placeholder={t('bots.amountPlaceholder')}
          className={styles.priceInput}
        />
        <p className={styles.fieldHelp}>{t('bots.triggerPriceHint')}</p>
        {raw !== '' && (
          <p className={styles.fieldHelp}>
            {quoteCurrency} {raw} ≈ ${usd} USD
          </p>
        )}
      </div>
    );
  };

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
        {priceField(side)}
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
            onBlur={(e) => blurStr(side, 'limit_price', e.target.value)}
            inputMode="decimal"
            placeholder={t('bots.amountPlaceholder')}
            className={styles.priceInput}
          />
        </div>
        <div className={styles.fieldRow}>
          <label className={styles.fieldLabel}>{t('bots.orderQty')}</label>
          <input
            type="text"
            value={(cfg[`${prefix}_order_qty` as keyof BotConfig] as string) ?? ''}
            onChange={(e) => strField(side, 'order_qty', e.target.value)}
            onBlur={(e) => blurStr(side, 'order_qty', e.target.value)}
            inputMode="decimal"
            placeholder={t('bots.amountPlaceholder')}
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
        <h3>策略配置中心</h3>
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

          <div className={styles.currencyBar}>
            <label className={styles.fieldLabel}>{t('bots.currencySelector')}</label>
            <select
              value={quoteCurrency}
              onChange={(e) => setQuoteCurrency(e.target.value as QuoteCurrency)}
              className={styles.select}
            >
              <option value="USD">{t('bots.currencyUsd')}</option>
              <option value="CNY">{t('bots.currencyCny')}</option>
              <option value="EUR">{t('bots.currencyEur')}</option>
            </select>
            <p className={styles.fieldHelp}>{t('bots.exchangeRateHint')}</p>
            <p className={styles.innerPhaseNotice}>{t('bots.innerPhaseNotice')}</p>
          </div>

          <div className={styles.draftGrid}>{sideBlock('buy')}{sideBlock('sell')}</div>
        </Card>

        <Card className={styles.cardWide}>
          <h2>{t('bots.sectionTrigger')} · 阈值</h2>
          <div className={styles.draftGrid}>
            <section className={styles.draftPanel}>
              <div className={styles.fieldRow}><label className={styles.fieldLabel}>{t('bots.orderQty')} min</label>
                <input type="text" value={cfg?.min_order_qty ?? ''} onChange={(e) => numField('min_order_qty', e.target.value)} onBlur={(e) => blurNum('min_order_qty', e.target.value)} inputMode="decimal" placeholder={t('bots.amountPlaceholder')} className={styles.priceInput} /></div>
              <div className={styles.fieldRow}><label className={styles.fieldLabel}>{t('bots.orderQty')} max</label>
                <input type="text" value={cfg?.max_order_qty ?? ''} onChange={(e) => numField('max_order_qty', e.target.value)} onBlur={(e) => blurNum('max_order_qty', e.target.value)} inputMode="decimal" placeholder={t('bots.amountPlaceholder')} className={styles.priceInput} /></div>
            </section>
            <section className={styles.draftPanel}>
              <div className={styles.fieldRow}><label className={styles.fieldLabel}>{t('bots.triggerPrice')} min</label>
                <input type="text" value={cfg?.min_order_price ?? ''} onChange={(e) => numField('min_order_price', e.target.value)} onBlur={(e) => blurNum('min_order_price', e.target.value)} inputMode="decimal" placeholder={t('bots.amountPlaceholder')} className={styles.priceInput} /></div>
              <div className={styles.fieldRow}><label className={styles.fieldLabel}>{t('bots.triggerPrice')} max</label>
                <input type="text" value={cfg?.max_order_price ?? ''} onChange={(e) => numField('max_order_price', e.target.value)} onBlur={(e) => blurNum('max_order_price', e.target.value)} inputMode="decimal" placeholder={t('bots.amountPlaceholder')} className={styles.priceInput} /></div>
            </section>
          </div>
        </Card>

        <Card className={styles.cardWide}>
          <h2>启用状态</h2>
          <div className={styles.toggleFixed}>
            <label className={styles.switch}>
              <input type="checkbox" checked={cfg?.enabled ?? false} onChange={(e) => set({ enabled: e.target.checked })} />
              <span className={styles.knob} />
            </label>
            <span className={styles.fieldHelp}>{t('bots.apiReadyBody')}</span>
          </div>
          <div className={styles.draftActions}>
            <button type="button" className={styles.saveButton} onClick={save} disabled={!dirty || saving}>
              保存配置
            </button>
          </div>
        </Card>
      </section>
    </div>
  );
}
