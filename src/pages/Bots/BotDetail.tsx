import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { BOT_IDS, BOT_IDENTITIES, BOT_ROLES, type BotConfig, type BotConfigPatch, type BotId } from '../../config/bots';
import { getBotConfig, updateBotConfig, listBotOrders, listBotFills, type OrderView, type FillView } from '../../services/botApi';
import { useI18n } from '../../i18n';
import { useMarkPrice } from '../../hooks/useMarkPrice';
import styles from './bots.module.css';

/** 允许输入普通小数（如 100 或 100.5），最多 8 位小数。 */
function isDecimalInput(value: string): boolean {
  const v = value.trim();
  return v === '' || /^\d+(\.\d{1,8})?$/.test(v);
}

/** 展示用：把输入补成两位小数（100 -> 100.00）。 */
function to2dp(value: string): string {
  const v = value.trim();
  if (v === '') return '';
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n.toFixed(2) : v;
}

/** 提交用：把普通小数转成 1e8 整数字符串（100.50 -> "10050000000"）。 */
function toE8(value: string): string {
  const v = value.trim();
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

/** 偏移百分比输入（如 +0.5 / -1.2）。 */
function isOffsetInput(value: string): boolean {
  const v = value.trim();
  return v === '' || /^-?\d+(\.\d{1,2})?$/.test(v);
}

/** 折算成 USD 展示：CNY 按 6.66–6.68（取中点 6.67），EUR 按 0.91。 */
function toUsdDisplay(value: string, currency: 'USD' | 'CNY' | 'EUR'): string {
  const n = Number.parseFloat(value);
  if (!Number.isFinite(n)) return '';
  if (currency === 'CNY') return (n / 6.67).toFixed(2);
  if (currency === 'EUR') return (n / 0.91).toFixed(2);
  return n.toFixed(2);
}

type QuoteCurrency = 'USD' | 'CNY' | 'EUR';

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
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [fills, setFills] = useState<FillView[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [fillsLoading, setFillsLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string>('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [quoteCurrency, setQuoteCurrency] = useState<QuoteCurrency>('USD');

  /** 实时跟随价格开关 + 偏移百分比（每个方向独立）。 */
  const [followBuy, setFollowBuy] = useState(false);
  const [followSell, setFollowSell] = useState(false);
  const [offsetBuy, setOffsetBuy] = useState('0');
  const [offsetSell, setOffsetSell] = useState('0');

  /** 实时 Mark Price（来自 /api/price，链上 Oracle）。 */
  const markPrice = useMarkPrice();
  const markNum = Number.parseFloat(markPrice.price ?? '0');
  const markValid = markPrice.status === 'live' && Number.isFinite(markNum) && markNum > 0;

  const load = useCallback(async () => {
    try {
      setMsg(null);
      const c = await getBotConfig(bot);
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

      // 加载该 Bot 钱包地址的历史订单与成交（只读，不触发任何链上操作）。
      const wallet = identity.wallet;
      setOrdersLoading(true);
      setFillsLoading(true);
      try {
        const [oRes, fRes] = await Promise.all([
          listBotOrders(wallet, undefined, '', 50),
          listBotFills(wallet, undefined, '', 50),
        ]);
        setOrders(oRes.orders);
        setFills(fRes.fills);
      } catch (e) {
        setHistoryError(e instanceof Error ? e.message : String(e));
      } finally {
        setOrdersLoading(false);
        setFillsLoading(false);
      }
    } catch (e) {
      setMsg({ kind: 'err', text: e instanceof Error ? e.message : String(e) });
    }
  }, [bot, identity]);

  useEffect(() => {
    if (valid) load();
  }, [valid, load]);

  const set = useCallback((patch: Partial<BotConfig>) => {
    setCfg((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
  }, []);

  const strField = (side: 'buy' | 'sell', field: string, value: string) => {
    if (!isDecimalInput(value)) return;
    const key = `${side}_${field}` as keyof BotConfig;
    set({ [key]: value.trim() } as Partial<BotConfig>);
  };

  const blurStr = (side: 'buy' | 'sell', field: string, value: string) => {
    const key = `${side}_${field}` as keyof BotConfig;
    set({ [key]: to2dp(value) } as Partial<BotConfig>);
  };

  const numField = (field: keyof BotConfig, value: string) => {
    if (!isDecimalInput(value)) return;
    set({ [field]: value.trim() } as Partial<BotConfig>);
  };
  const blurNum = (field: keyof BotConfig, value: string) => {
    set({ [field]: to2dp(value) } as Partial<BotConfig>);
  };

  /** 基于实时价 + 偏移百分比，计算建议触发价（两位小数）。 */
  const suggestedTrigger = (side: 'buy' | 'sell'): string => {
    if (!markValid) return '';
    const offset = side === 'buy' ? Number.parseFloat(offsetBuy) : Number.parseFloat(offsetSell);
    if (!Number.isFinite(offset)) return '';
    const suggested = markNum * (1 + offset / 100);
    return suggested.toFixed(2);
  };

  const applySuggested = (side: 'buy' | 'sell') => {
    const s = suggestedTrigger(side);
    if (s === '') return;
    strField(side, 'trigger_price', s);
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

  // 价格/数量来自后端 1e8 整数（price/1e8=USDT, qty/1e8=BTC）；解析失败时原样展示。
  const fmtPrice = (v: string): string => {
    if (!v) return '—';
    const n = Number(v) / 1e8;
    return Number.isFinite(n) ? n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v;
  };
  const fmtQty = (v: string): string => {
    if (!v) return '—';
    const n = Number(v) / 1e8;
    return Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: 8 }) : v;
  };
  const shortId = (v: string): string => (v && v.length > 16 ? `${v.slice(0, 8)}…${v.slice(-4)}` : (v || '—'));
  const fmtTime = (v: string): string => (v ? v.replace('T', ' ').slice(0, 19) : '—');
  const cell: React.CSSProperties = { padding: '7px 10px', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap' };
  const th: React.CSSProperties = { ...cell, color: 'var(--color-text-secondary)', fontWeight: 600, textAlign: 'left' };

  const priceField = (side: 'buy' | 'sell') => {
    if (!cfg) return null;
    const raw = (cfg[`${side}_trigger_price` as keyof BotConfig] as string) ?? '';
    const usd = toUsdDisplay(raw, quoteCurrency);
    const follow = side === 'buy' ? followBuy : followSell;
    const offset = side === 'buy' ? offsetBuy : offsetSell;
    const setFollow = side === 'buy' ? setFollowBuy : setFollowSell;
    const setOffset = side === 'buy' ? setOffsetBuy : setOffsetSell;
    const suggested = suggestedTrigger(side);
    const followDisabled = !markValid;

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
          disabled={follow}
        />
        <p className={styles.fieldHelp}>{t('bots.triggerPriceHint')}</p>
        {raw !== '' && (
          <p className={styles.fieldHelp}>
            {quoteCurrency} {raw} ≈ ${usd} USD
          </p>
        )}

        {/* 实时跟随价格区块 */}
        <div className={styles.followRow}>
          <label className={styles.fieldLabel}>{t('bots.followMarkPrice')}</label>
          <div className={styles.toggleFixed}>
            <label className={styles.switch}>
              <input
                type="checkbox"
                checked={follow}
                onChange={(e) => setFollow(e.target.checked)}
                disabled={followDisabled}
              />
              <span className={styles.knob} />
            </label>
          </div>
          <span className={styles.fieldHelp}>
            {markValid ? `$${markNum.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : t('bots.markPriceUnavailable')}
          </span>
          <input
            type="text"
            value={offset}
            onChange={(e) => {
              if (!isOffsetInput(e.target.value)) return;
              setOffset(e.target.value);
            }}
            placeholder="+0.5%"
            className={styles.offsetInput}
            disabled={!follow || followDisabled}
          />
          <span className={styles.fieldHelp}>{t('bots.offsetPct')}</span>
          <button
            type="button"
            className={styles.saveButton}
            onClick={() => applySuggested(side)}
            disabled={!follow || followDisabled || suggested === ''}
          >
            {t('bots.applySuggested')}
          </button>
          {suggested !== '' && (
            <span className={styles.fieldHelp}>{`${t('bots.suggestedPrice')} $${suggested}`}</span>
          )}
        </div>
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
              保存配置
            </button>
          </div>
        </Card>

        <Card className={styles.cardWide}>
          <h2>交易记录</h2>
          <p className={styles.hint}>
            按该 Bot 钱包地址 <span className="num">{shortId(identity.wallet)}</span> 查询历史订单与成交（只读，不触发链上操作）。
          </p>
          {historyError && <p style={{ color: 'var(--color-danger)' }}>加载失败：{historyError}</p>}

          <h3 style={{ marginTop: 16 }}>
            订单 <span className="num" style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>({ordersLoading ? '加载中…' : orders.length})</span>
          </h3>
          {orders.length === 0 && !ordersLoading ? (
            <p className={styles.hint}>暂无订单</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr>
                    <th style={th}>订单号</th>
                    <th style={th}>方向</th>
                    <th style={th}>价格 (USDT)</th>
                    <th style={th}>原始 (BTC)</th>
                    <th style={th}>成交 (BTC)</th>
                    <th style={th}>剩余 (BTC)</th>
                    <th style={th}>状态</th>
                    <th style={th}>时间</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.order_id}>
                      <td style={cell} className="num" title={o.order_id}>{shortId(o.order_id)}</td>
                      <td style={cell}>{o.side}</td>
                      <td style={cell} className="num">{fmtPrice(o.price)}</td>
                      <td style={cell} className="num">{fmtQty(o.original_qty)}</td>
                      <td style={cell} className="num">{fmtQty(o.filled_qty)}</td>
                      <td style={cell} className="num">{fmtQty(o.remaining_qty)}</td>
                      <td style={cell}>{o.status}</td>
                      <td style={cell} className="num">{fmtTime(o.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3 style={{ marginTop: 20 }}>
            成交 <span className="num" style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>({fillsLoading ? '加载中…' : fills.length})</span>
          </h3>
          {fills.length === 0 && !fillsLoading ? (
            <p className={styles.hint}>暂无成交</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr>
                    <th style={th}>成交编号</th>
                    <th style={th}>买单号</th>
                    <th style={th}>卖单号</th>
                    <th style={th}>价格 (USDT)</th>
                    <th style={th}>数量 (BTC)</th>
                    <th style={th}>结算</th>
                    <th style={th}>时间</th>
                  </tr>
                </thead>
                <tbody>
                  {fills.map((f) => (
                    <tr key={f.fill_id}>
                      <td style={cell} className="num">{f.fill_id}</td>
                      <td style={cell} className="num" title={f.maker_order_id}>{shortId(f.maker_order_id)}</td>
                      <td style={cell} className="num" title={f.taker_order_id}>{shortId(f.taker_order_id)}</td>
                      <td style={cell} className="num">{fmtPrice(f.price)}</td>
                      <td style={cell} className="num">{fmtQty(f.qty)}</td>
                      <td style={{ ...cell, color: f.settled_at ? 'var(--color-success)' : 'var(--color-warning)' }}>
                        {f.settled_at ? '已结算' : '未结算'}
                      </td>
                      <td style={cell} className="num">{fmtTime(f.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
