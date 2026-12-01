import { useCallback, useEffect, useMemo, useState } from 'react';

import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { BOT_IDS, BOT_IDENTITIES, TRIGGER_DIRECTIONS, TRIGGER_ORDER_TYPES, type BotConfig, type BotId } from '../../config/bots';
import { listBotConfigs, updateBotConfig } from '../../services/botApi';
import { useAccount } from '../../hooks/usePortfolio';
import { useMargin } from '../../hooks/useTradeData';
import { useI18n } from '../../i18n';
import styles from './BotAccount.module.css';

function usd18(value: string | null | undefined, decimals = 2): string {
  if (!value) return '0';
  let raw: bigint;
  try { raw = BigInt(value); } catch { return value; }
  const negative = raw < 0n;
  const abs = negative ? -raw : raw;
  const unit = 10n ** 18n;
  const whole = abs / unit;
  const fraction = ((abs % unit) * 10n ** BigInt(decimals)) / unit;
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fracStr = fraction.toString().padStart(decimals, '0');
  return `${negative ? '-' : ''}${grouped}.${fracStr}`;
}

function shortAddr(addr: string): string {
  return addr.slice(0, 6) + '…' + addr.slice(-4);
}

/** 把人类可读数字（如 "50000"、"0.01"）转为 1e18 整数字符串。小数最多保留 18 位。 */
function humanTo1e18(s: string): string {
  s = s.trim().replace(/,/g, '');
  if (s === '') return '';
  const neg = s.startsWith('-');
  if (neg) s = s.slice(1);
  const [intPart = '', fracPart = ''] = s.split('.');
  const cleanInt = intPart.replace(/^0+/, '') || '0';
  const cleanFrac = (fracPart + '0'.repeat(18)).slice(0, 18);
  let result = cleanInt + cleanFrac;
  result = result.replace(/^0+/, '') || '0';
  return neg ? '-' + result : result;
}

/** 把 1e18 整数字符串格式化为人类可读数字，最多保留 maxDecimals 位小数。 */
function format1e18ToHuman(s: string | null | undefined, maxDecimals = 8): string {
  if (s == null || s === '') return '0';
  let v = String(s);
  const neg = v.startsWith('-');
  if (neg) v = v.slice(1);
  v = v.replace(/^0+/, '') || '0';
  if (v.length <= 18) {
    const fracPart = ('0'.repeat(18 - v.length) + v).slice(-18);
    const trimmed = fracPart.replace(/0+$/, '');
    return (neg ? '-' : '') + '0' + (trimmed ? '.' + trimmed.slice(0, maxDecimals) : '');
  }
  const intPart = v.slice(0, -18);
  const fracPart = v.slice(-18).replace(/0+$/, '');
  return (neg ? '-' : '') + intPart + (fracPart ? '.' + fracPart.slice(0, maxDecimals) : '');
}

/** 草稿：全部字段存人类可读字符串，开关类型存 boolean，便于编辑表单。保存时再换算成 1e18。 */
interface Draft {
  enabled: boolean
  min_order_price: string; max_order_price: string
  min_order_qty: string; max_order_qty: string
  buy_trigger_enabled: boolean; buy_trigger_price: string; buy_trigger_direction: string; buy_trigger_order_type: string; buy_limit_price: string; buy_order_qty: string
  sell_trigger_enabled: boolean; sell_trigger_price: string; sell_trigger_direction: string; sell_trigger_order_type: string; sell_limit_price: string; sell_order_qty: string
}

const EMPTY_DRAFT: Draft = {
  enabled: false,
  min_order_price: '', max_order_price: '', min_order_qty: '', max_order_qty: '',
  buy_trigger_enabled: false, buy_trigger_price: '', buy_trigger_direction: 'BELOW_OR_EQUAL', buy_trigger_order_type: 'MARKET', buy_limit_price: '', buy_order_qty: '',
  sell_trigger_enabled: false, sell_trigger_price: '', sell_trigger_direction: 'ABOVE_OR_EQUAL', sell_trigger_order_type: 'MARKET', sell_limit_price: '', sell_order_qty: '',
};

function draftFromConfig(cfg: BotConfig): Draft {
  const toHuman = (v: string | null | undefined): string => v ? format1e18ToHuman(v) : '';
  return {
    enabled: !!cfg.enabled,
    min_order_price: toHuman(cfg.min_order_price), max_order_price: toHuman(cfg.max_order_price),
    min_order_qty: toHuman(cfg.min_order_qty), max_order_qty: toHuman(cfg.max_order_qty),
    buy_trigger_enabled: !!cfg.buy_trigger_enabled, buy_trigger_price: toHuman(cfg.buy_trigger_price), buy_trigger_direction: cfg.buy_trigger_direction || 'BELOW_OR_EQUAL', buy_trigger_order_type: cfg.buy_trigger_order_type || 'MARKET', buy_limit_price: toHuman(cfg.buy_limit_price), buy_order_qty: toHuman(cfg.buy_order_qty),
    sell_trigger_enabled: !!cfg.sell_trigger_enabled, sell_trigger_price: toHuman(cfg.sell_trigger_price), sell_trigger_direction: cfg.sell_trigger_direction || 'ABOVE_OR_EQUAL', sell_trigger_order_type: cfg.sell_trigger_order_type || 'MARKET', sell_limit_price: toHuman(cfg.sell_limit_price), sell_order_qty: toHuman(cfg.sell_order_qty),
  };
}

/** 前端校验（与后端 BotConfig.Validate 语义对齐，仅做用户侧拦截）。 */
function validateDraft(d: Draft, t: (k: string) => string): string | null {
  const as1e18 = (v: string): string => humanTo1e18(v);
  const chk = (v: string, label: string): string | null => {
    if (v.trim() === '') return null;
    if (!/^\d+(\.\d+)?$/.test(v.trim())) return `${label}: ${t('botAccount.mustBePositiveNum')}`;
    if (BigInt(as1e18(v)) <= 0n) return `${label}: ${t('botAccount.mustBePositiveNum')}`;
    return null;
  };
  const e = chk(d.min_order_price, t('botAccount.minPrice')); if (e) return e;
  const e2 = chk(d.max_order_price, t('botAccount.maxPrice')); if (e2) return e2;
  const e3 = chk(d.min_order_qty, t('botAccount.minQty')); if (e3) return e3;
  const e4 = chk(d.max_order_qty, t('botAccount.maxQty')); if (e4) return e4;
  if (d.min_order_price && d.max_order_price && BigInt(as1e18(d.max_order_price)) < BigInt(as1e18(d.min_order_price))) return t('botAccount.mustBeGe') + '（' + t('botAccount.maxPrice') + '）';
  if (d.min_order_qty && d.max_order_qty && BigInt(as1e18(d.max_order_qty)) < BigInt(as1e18(d.min_order_qty))) return t('botAccount.mustBeGe') + '（' + t('botAccount.maxQty') + '）';

  for (const side of ['buy', 'sell'] as const) {
    const en = side === 'buy' ? d.buy_trigger_enabled : d.sell_trigger_enabled;
    const price = side === 'buy' ? d.buy_trigger_price : d.sell_trigger_price;
    const dir = side === 'buy' ? d.buy_trigger_direction : d.sell_trigger_direction;
    const ot = side === 'buy' ? d.buy_trigger_order_type : d.sell_trigger_order_type;
    const lp = side === 'buy' ? d.buy_limit_price : d.sell_limit_price;
    const oq = side === 'buy' ? d.buy_order_qty : d.sell_order_qty;
    const sideLabel = side === 'buy' ? t('botAccount.buyTrigger') : t('botAccount.sellTrigger');
    if (!en) continue;
    if (!/^\d+(\.\d+)?$/.test(price.trim())) return `${sideLabel} ${t('botAccount.triggerPrice')}: ${t('botAccount.mustBePositiveNum')}`;
    if (BigInt(as1e18(price)) <= 0n) return `${sideLabel} ${t('botAccount.triggerPrice')}: ${t('botAccount.mustBePositiveNum')}`;
    if (dir !== TRIGGER_DIRECTIONS.BELOW_OR_EQUAL && dir !== TRIGGER_DIRECTIONS.ABOVE_OR_EQUAL) return `${sideLabel} ${t('botAccount.direction')}: 无效`;
    if (ot !== TRIGGER_ORDER_TYPES.MARKET && ot !== TRIGGER_ORDER_TYPES.LIMIT) return `${sideLabel} ${t('botAccount.orderType')}: 无效`;
    if (!/^\d+(\.\d+)?$/.test(lp.trim())) return `${sideLabel} ${t('botAccount.limitPrice')}: ${t('botAccount.mustBePositiveNum')}`;
    if (BigInt(as1e18(lp)) <= 0n) return `${sideLabel} ${t('botAccount.limitPrice')}: ${t('botAccount.mustBePositiveNum')}`;
    if (!/^\d+(\.\d+)?$/.test(oq.trim())) return `${sideLabel} ${t('botAccount.orderQty')}: ${t('botAccount.mustBePositiveNum')}`;
    if (BigInt(as1e18(oq)) <= 0n) return `${sideLabel} ${t('botAccount.orderQty')}: ${t('botAccount.mustBePositiveNum')}`;
  }
  return null;
}

export default function BotAccountPage() {
  const { t } = useI18n();

  const [configs, setConfigs] = useState<Record<string, BotConfig>>({});
  const [configError, setConfigError] = useState<string>('');

  const acctW = useAccount(BOT_IDENTITIES.W.wallet);
  const acctX = useAccount(BOT_IDENTITIES.X.wallet);
  const acctY = useAccount(BOT_IDENTITIES.Y.wallet);
  const acctZ = useAccount(BOT_IDENTITIES.Z.wallet);
  const acctByBot: Record<string, ReturnType<typeof useAccount>> = {
    W: acctW, X: acctX, Y: acctY, Z: acctZ,
  };
  const margin = useMargin();

  useEffect(() => {
    let mounted = true;
    listBotConfigs().then((list) => {
      if (!mounted) return;
      const map: Record<string, BotConfig> = {};
      for (const c of list) map[c.bot_id] = c;
      setConfigs(map);
    }).catch((e) => {
      setConfigError(e instanceof Error ? e.message : String(e));
    });
    return () => { mounted = false; };
  }, []);

  // 编辑态：{ [bot]: Draft | undefined }，undefined 表示关闭编辑面板
  const [editors, setEditors] = useState<Record<string, Draft | undefined>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string>('');

  const positionsByBot = useMemo(() => {
    const out: Record<string, any[]> = {};
    for (const id of BOT_IDS) {
      const wallet = BOT_IDENTITIES[id].wallet.toLowerCase();
      out[id] = (margin.data?.positions.filter((p) => p.user_addr.toLowerCase() === wallet) ?? []);
    }
    return out;
  }, [margin.data]);

  const openEditor = (id: BotId, cfg: BotConfig) => {
    setSaveErr('');
    setEditors((s) => ({ ...s, [id]: draftFromConfig(cfg) }));
  };
  const closeEditor = (id: BotId) => {
    setEditors((s) => ({ ...s, [id]: undefined }));
  };
  const setDraftField = (id: BotId, field: keyof Draft, value: string | boolean) => {
    setEditors((s) => {
      const cur = s[id] ?? EMPTY_DRAFT;
      return { ...s, [id]: { ...cur, [field]: value } };
    });
  };

  const saveEditor = useCallback(async (id: BotId) => {
    const cur = editors[id];
    const cfg = configs[id];
    if (!cur || !cfg || saving === id) return;
    const err = validateDraft(cur, t);
    if (err) {
      setSaveErr(err);
      return;
    }
    setSaving(id);
    setSaveErr('');
    const to1e18 = (v: string): string => v ? humanTo1e18(v) : '';
    const full: BotConfig = {
      bot_id: id,
      enabled: cur.enabled,
      min_order_price: to1e18(cur.min_order_price), max_order_price: to1e18(cur.max_order_price),
      min_order_qty: to1e18(cur.min_order_qty), max_order_qty: to1e18(cur.max_order_qty),
      buy_trigger_enabled: cur.buy_trigger_enabled, buy_trigger_price: to1e18(cur.buy_trigger_price), buy_trigger_direction: cur.buy_trigger_direction, buy_trigger_order_type: cur.buy_trigger_order_type, buy_limit_price: to1e18(cur.buy_limit_price), buy_order_qty: to1e18(cur.buy_order_qty),
      sell_trigger_enabled: cur.sell_trigger_enabled, sell_trigger_price: to1e18(cur.sell_trigger_price), sell_trigger_direction: cur.sell_trigger_direction, sell_trigger_order_type: cur.sell_trigger_order_type, sell_limit_price: to1e18(cur.sell_limit_price), sell_order_qty: to1e18(cur.sell_order_qty),
    } as BotConfig;
    try {
      const updated = await updateBotConfig(id, full);
      setConfigs((prev) => ({ ...prev, [id]: updated }));
      setEditors((s) => ({ ...s, [id]: undefined }));
      setSaveErr('');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setSaveErr(msg);
    } finally {
      setSaving(null);
    }
  }, [configs, editors, saving, t]);

  const botRows = useMemo(() => {
    return BOT_IDS.map((id) => {
      const identity = BOT_IDENTITIES[id];
      const acct = acctByBot[id];
      const cfg = configs[id];
      const positions = positionsByBot[id];
      const balance = acct.data?.balance ?? '0';
      const available = acct.data?.available ?? '0';
      const reserved = acct.data?.reserved ?? '0';
      const realizedPnl = acct.data?.realized_pnl ?? '0';
      const posPnl = positions.reduce((a, p) => a + BigInt(p.unrealized_pnl || '0'), 0n);
      return { id, identity, acct, cfg, positions, balance, available, reserved, realizedPnl, posPnl };
    });
  }, [acctByBot, configs, positionsByBot]);

  const loading = Object.values(acctByBot).some((a) => a.loading) || margin.loading;

  const range = (mn: string | null | undefined, mx: string | null | undefined): string => {
    const a = mn ?? ''; const b = mx ?? '';
    if (!a && !b) return '—';
    if (!a) return format1e18ToHuman(b);
    if (!b) return format1e18ToHuman(a);
    return format1e18ToHuman(a) + ' ~ ' + format1e18ToHuman(b);
  };

  const triggerSummary = (d: Draft, side: 'buy' | 'sell'): string => {
    const en = side === 'buy' ? d.buy_trigger_enabled : d.sell_trigger_enabled;
    if (!en) return t('botAccount.off');
    const price = side === 'buy' ? d.buy_trigger_price : d.sell_trigger_price;
    const dir = side === 'buy' ? d.buy_trigger_direction : d.sell_trigger_direction;
    const ot = side === 'buy' ? d.buy_trigger_order_type : d.sell_trigger_order_type;
    return `${t(side === 'buy' ? 'botAccount.buyTrigger' : 'botAccount.sellTrigger')}: ${price} ${dir} ${ot}`;
  };

  return (
    <div className={styles.root}>
      <PageHeader
        kicker={t('botAccount.kicker')}
        title={t('botAccount.title')}
        description={t('botAccount.desc')}
        badges={
          loading ? <Badge tone="readonly">{t('botAccount.loading')}</Badge> : <Badge tone="live">{t('botAccount.live')}</Badge>
        }
      />

      {configError && <p className={styles.err}>读取 bot 配置失败：{configError}</p>}
      {saveErr && <p className={styles.err}>{saveErr}</p>}

      <div className={styles.grid}>
        {botRows.map((row) => {
          const { id, identity, cfg, acct } = row;
          const rawDraft = editors[id];
          const draft = rawDraft ?? EMPTY_DRAFT;
          const isEditing = !!rawDraft;
          const cfgForView = cfg ?? { bot_id: id, enabled: false } as BotConfig;
          return (
            <Card key={id} className={styles.card}>
              <div className={styles.cardHead}>
                <div>
                  <div className={styles.botName}>{identity.name}</div>
                  <div className={styles.wallet}>
                    {shortAddr(identity.wallet)}
                    <button type="button" className={styles.copyBtn} onClick={() => void navigator.clipboard?.writeText(identity.wallet)} title="复制地址">复制</button>
                  </div>
                  <Badge tone={cfgForView.enabled ? 'live' : 'wait'}>
                    {cfgForView.enabled ? t('botAccount.enabled') : t('botAccount.disabled')}
                  </Badge>
                </div>
                <div className={styles.meta}>
                  <div><span className={styles.statLabel}>{t('botAccount.status')}</span><span className={styles.stat}>{acct.error ? '错误' : acct.data ? '在线' : '—'}</span></div>
                  <div><span className={styles.statLabel}>{t('botAccount.chain')}</span><span className={styles.stat}>{identity.network}</span></div>
                </div>
              </div>

              <div className={styles.meta}>
                <div><span className={styles.statLabel}>{t('botAccount.balance')}</span><span className={styles.stat}>{usd18(acct.data?.balance)} USDT</span></div>
                <div><span className={styles.statLabel}>{t('botAccount.available')}</span><span className={styles.stat}>{usd18(acct.data?.available)} USDT</span></div>
                <div><span className={styles.statLabel}>{t('botAccount.reserved')}</span><span className={styles.stat}>{usd18(acct.data?.reserved)} USDT</span></div>
                <div><span className={styles.statLabel}>{t('botAccount.realizedPnl')}</span><span className={styles.stat}>{usd18(acct.data?.realized_pnl)} USDT</span></div>
              </div>

              <div className={styles.pos}>
                <div className={styles.posRow}>
                  <span>{t('botAccount.positions')}</span><span className={styles.stat}>{row.positions.length}</span>
                </div>
                <div className={styles.posRow}>
                  <span>{t('botAccount.posPnl')}</span><span className={styles.stat}>{usd18(row.posPnl.toString())} USDT</span>
                </div>
                {row.positions.length === 0 && <div className={styles.empty}>{t('botAccount.positionsEmpty')}</div>}
              </div>

              {/* 只读摘要 */}
              <div className={styles.meta}>
                <div><span className={styles.statLabel}>{t('botAccount.priceRange')}</span><span className={styles.stat}>{range(cfgForView.min_order_price, cfgForView.max_order_price)}</span></div>
                <div><span className={styles.statLabel}>{t('botAccount.qtyRange')}</span><span className={styles.stat}>{range(cfgForView.min_order_qty, cfgForView.max_order_qty)}</span></div>
                <div><span className={styles.statLabel}>{t('botAccount.buyTrigger')}</span><span className={styles.stat}>{triggerSummary(isEditing ? draft : draftFromConfig(cfgForView), 'buy')}</span></div>
                <div><span className={styles.statLabel}>{t('botAccount.sellTrigger')}</span><span className={styles.stat}>{triggerSummary(isEditing ? draft : draftFromConfig(cfgForView), 'sell')}</span></div>
              </div>

              {/* 编辑面板 */}
              {isEditing && (
                <div className={styles.editPanel}>
                  <h3>{t('botAccount.editThresholds')}</h3>

                  <div className={styles.toggleRow}>
                    <input type="checkbox" className={styles.toggleInput} checked={draft.enabled} onChange={(e) => setDraftField(id, 'enabled', e.target.checked)} disabled={saving === id} />
                    <span>{t('botAccount.enableToggle')}</span>
                  </div>

                  <div className={styles.editGrid}>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.minPrice')}</span>
                      <input className={styles.editInput} value={draft.min_order_price} onChange={(e) => setDraftField(id, 'min_order_price', e.target.value)} disabled={saving === id} /><span className={styles.unit}>(USDT)</span>
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.maxPrice')}</span>
                      <input className={styles.editInput} value={draft.max_order_price} onChange={(e) => setDraftField(id, 'max_order_price', e.target.value)} disabled={saving === id} /><span className={styles.unit}>(USDT)</span>
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.minQty')}</span>
                      <input className={styles.editInput} value={draft.min_order_qty} onChange={(e) => setDraftField(id, 'min_order_qty', e.target.value)} disabled={saving === id} /><span className={styles.unit}>(BTC)</span>
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.maxQty')}</span>
                      <input className={styles.editInput} value={draft.max_order_qty} onChange={(e) => setDraftField(id, 'max_order_qty', e.target.value)} disabled={saving === id} /><span className={styles.unit}>(BTC)</span>
                    </div>
                  </div>

                  <div className={styles.editGrid}>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.buyTrigger')} <span className={styles.muted}>启用</span></span>
                      <input type="checkbox" className={styles.toggleInput} checked={draft.buy_trigger_enabled} onChange={(e) => setDraftField(id, 'buy_trigger_enabled', e.target.checked)} disabled={saving === id} />
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.triggerPrice')}</span>
                      <input className={styles.editInput} value={draft.buy_trigger_price} onChange={(e) => setDraftField(id, 'buy_trigger_price', e.target.value)} disabled={saving === id || !draft.buy_trigger_enabled} /><span className={styles.unit}>(USDT)</span>
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.direction')}</span>
                      <select className={styles.editSelect} value={draft.buy_trigger_direction} onChange={(e) => setDraftField(id, 'buy_trigger_direction', e.target.value)} disabled={saving === id || !draft.buy_trigger_enabled}>
                        <option value="BELOW_OR_EQUAL">{t('botAccount.dirBelow')}</option>
                        <option value="ABOVE_OR_EQUAL">{t('botAccount.dirAbove')}</option>
                      </select>
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.orderType')}</span>
                      <select className={styles.editSelect} value={draft.buy_trigger_order_type} onChange={(e) => setDraftField(id, 'buy_trigger_order_type', e.target.value)} disabled={saving === id || !draft.buy_trigger_enabled}>
                        <option value="MARKET">{t('botAccount.typeMarket')}</option>
                        <option value="LIMIT">{t('botAccount.typeLimit')}</option>
                      </select>
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.limitPrice')}</span>
                      <input className={styles.editInput} value={draft.buy_limit_price} onChange={(e) => setDraftField(id, 'buy_limit_price', e.target.value)} disabled={saving === id || !draft.buy_trigger_enabled} /><span className={styles.unit}>(USDT)</span>
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.orderQty')}</span>
                      <input className={styles.editInput} value={draft.buy_order_qty} onChange={(e) => setDraftField(id, 'buy_order_qty', e.target.value)} disabled={saving === id || !draft.buy_trigger_enabled} /><span className={styles.unit}>(BTC)</span>
                    </div>
                  </div>

                  <div className={styles.editGrid}>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.sellTrigger')} <span className={styles.muted}>启用</span></span>
                      <input type="checkbox" className={styles.toggleInput} checked={draft.sell_trigger_enabled} onChange={(e) => setDraftField(id, 'sell_trigger_enabled', e.target.checked)} disabled={saving === id} />
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.triggerPrice')}</span>
                      <input className={styles.editInput} value={draft.sell_trigger_price} onChange={(e) => setDraftField(id, 'sell_trigger_price', e.target.value)} disabled={saving === id || !draft.sell_trigger_enabled} /><span className={styles.unit}>(USDT)</span>
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.direction')}</span>
                      <select className={styles.editSelect} value={draft.sell_trigger_direction} onChange={(e) => setDraftField(id, 'sell_trigger_direction', e.target.value)} disabled={saving === id || !draft.sell_trigger_enabled}>
                        <option value="BELOW_OR_EQUAL">{t('botAccount.dirBelow')}</option>
                        <option value="ABOVE_OR_EQUAL">{t('botAccount.dirAbove')}</option>
                      </select>
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.orderType')}</span>
                      <select className={styles.editSelect} value={draft.sell_trigger_order_type} onChange={(e) => setDraftField(id, 'sell_trigger_order_type', e.target.value)} disabled={saving === id || !draft.sell_trigger_enabled}>
                        <option value="MARKET">{t('botAccount.typeMarket')}</option>
                        <option value="LIMIT">{t('botAccount.typeLimit')}</option>
                      </select>
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.limitPrice')}</span>
                      <input className={styles.editInput} value={draft.sell_limit_price} onChange={(e) => setDraftField(id, 'sell_limit_price', e.target.value)} disabled={saving === id || !draft.sell_trigger_enabled} /><span className={styles.unit}>(USDT)</span>
                    </div>
                    <div className={styles.editRow}>
                      <span className={styles.editLabel}>{t('botAccount.orderQty')}</span>
                      <input className={styles.editInput} value={draft.sell_order_qty} onChange={(e) => setDraftField(id, 'sell_order_qty', e.target.value)} disabled={saving === id || !draft.sell_trigger_enabled} /><span className={styles.unit}>(BTC)</span>
                    </div>
                  </div>

                  <div className={styles.saveBar}>
                    <button type="button" className={styles.cancelBtn} onClick={() => closeEditor(id)} disabled={saving === id}>{t('botAccount.cancel')}</button>
                    <button type="button" className={styles.saveBtn} onClick={() => void saveEditor(id)} disabled={saving === id}>{t('botAccount.saveAll')}</button>
                  </div>
                </div>
              )}

              {!isEditing && (
                <div style={{ marginTop: 8 }}>
                  <Button size="sm" className={styles.expandBtn} onClick={() => openEditor(id, cfgForView)} disabled={loading}>
                    {t('botAccount.editThresholds')}
                  </Button>
                  <p className={styles.muted}>{t('botAccount.detailsNote')}</p>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <p className={styles.muted}>{t('botAccount.footerNote')}</p>
    </div>
  );
}
