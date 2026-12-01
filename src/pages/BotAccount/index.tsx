import { useCallback, useEffect, useMemo, useState } from 'react';

import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { BOT_IDS, BOT_IDENTITIES, type BotConfig, type BotConfigPatch, type BotId } from '../../config/bots';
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

function isPositiveInt(s: string): boolean {
  return /^\d+$/.test(s.trim()) && BigInt(s.trim()) > 0n;
}

/** 只允许编辑的两个“安全”字段：单价上限 / 单量上限（1e18 口径字符串）。 */
type EditableField = 'max_order_price' | 'max_order_qty';

export default function BotAccountPage() {
  const { t } = useI18n();

  const [configs, setConfigs] = useState<Record<string, BotConfig>>({});
  const [configError, setConfigError] = useState<string>('');

  // 每个 bot 的账户快照（后端已提供 per-user /api/account，15s 轮询）。
  const acctW = useAccount(BOT_IDENTITIES.W.wallet);
  const acctX = useAccount(BOT_IDENTITIES.X.wallet);
  const acctY = useAccount(BOT_IDENTITIES.Y.wallet);
  const acctZ = useAccount(BOT_IDENTITIES.Z.wallet);
  const acctByBot: Record<string, ReturnType<typeof useAccount>> = {
    W: acctW, X: acctX, Y: acctY, Z: acctZ,
  };

  // 所有持仓（由 margin 统一返回，前端按钱包过滤）。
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

  // 编辑态：{ [bot]: { field, value, saving, error } }
  const [edits, setEdits] = useState<Record<string, Partial<Record<EditableField, { value: string; saving: boolean; error: string }>>>>({});

  const positionsByBot = useMemo(() => {
    const out: Record<string, any[]> = {};
    for (const id of BOT_IDS) {
      const wallet = BOT_IDENTITIES[id].wallet.toLowerCase();
      out[id] = (margin.data?.positions.filter((p) => p.user_addr.toLowerCase() === wallet) ?? []);
    }
    return out;
  }, [margin.data]);

  const fieldLabel = (f: EditableField) => f === 'max_order_price' ? t('botAccount.maxPrice') : t('botAccount.maxQty');

  const saveEdit = useCallback(async (bot: BotId, field: EditableField) => {
    const cur = edits[bot]?.[field];
    if (!cur || cur.saving) return;
    const value = cur.value.trim();
    const cfg = configs[bot];
    if (!cfg) return;

    // 前端校验：空表示不设置；非空必须为正整数，且若对应 min 字段已设，则 max >= min。
    if (value !== '' && !isPositiveInt(value)) {
      setEdits((s) => ({ ...s, [bot]: { ...s[bot], [field]: { ...s[bot]?.[field], error: t('botAccount.mustBePositiveInt') } } }));
      return;
    }
    const minField = field === 'max_order_price' ? 'min_order_price' : 'min_order_qty';
    const minVal = cfg[minField as keyof BotConfig];
    if (value !== '' && minVal && minVal !== '' && BigInt(value) < BigInt(minVal)) {
      setEdits((s) => ({ ...s, [bot]: { ...s[bot], [field]: { ...s[bot]?.[field], error: t('botAccount.mustBeGe') + ' ' + minVal } } }));
      return;
    }

    // 后端 PUT /api/bots/{id} 是全量替换，必须把现有配置全部带上，只改本字段，避免误清其他阈值。
    const merged: BotConfig = { ...cfg, [field]: value };
    setEdits((s) => ({ ...s, [bot]: { ...s[bot], [field]: { ...s[bot]?.[field], saving: true, error: '' } } }));
    try {
      const updated = await updateBotConfig(bot, merged as BotConfigPatch);
      setConfigs((prev) => ({ ...prev, [bot]: updated }));
      setEdits((s) => ({ ...s, [bot]: { max_order_price: undefined, max_order_qty: undefined } }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setEdits((s) => ({ ...s, [bot]: { ...s[bot], [field]: { ...s[bot]?.[field], saving: false, error: msg } } }));
    } finally {
      setEdits((s) => ({ ...s, [bot]: { ...s[bot], [field]: { ...s[bot]?.[field], saving: false } } }));
    }
  }, [configs, edits]);

  const startEdit = (bot: BotId, field: EditableField, current: string) => {
    setEdits((s) => ({ ...s, [bot]: { ...s[bot], [field]: { value: current, saving: false, error: '' } } }));
  };

  const setEditValue = (bot: BotId, field: EditableField, value: string) => {
    setEdits((s) => ({ ...s, [bot]: { ...s[bot], [field]: { ...s[bot]?.[field], value, error: '' } } }));
  };

  const botRows = useMemo(() => {
    return BOT_IDS.map((id) => {
      const identity = BOT_IDENTITIES[id];
      const acct = acctByBot[id];
      const cfg = configs[id];
      const positions = positionsByBot[id];
      const balance = acct.data?.balance ?? '0';
      const available = acct.data?.available ?? '0';
      const reserved = acct.data?.reserved ?? '0';
      const orderReserved = acct.data?.order_reserved ?? '0';
      const positionReserved = acct.data?.position_reserved ?? '0';
      const realizedPnl = acct.data?.realized_pnl ?? '0';
      const posPnl = positions.reduce((a, p) => a + BigInt(p.unrealized_pnl || '0'), 0n);

      return {
        id, identity, acct, cfg, positions,
        balance, available, reserved, orderReserved, positionReserved, realizedPnl, posPnl,
      };
    });
  }, [acctByBot, configs, positionsByBot]);

  const loading = Object.values(acctByBot).some((a) => a.loading) || margin.loading;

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

      <div className={styles.grid}>
        {botRows.map((row) => {
          const { id, identity, cfg, acct } = row;
          const editing = edits[id] || {};
          const maxPriceEdit = editing.max_order_price;
          const maxQtyEdit = editing.max_order_qty;
          return (
            <Card key={id} className={styles.card}>
              <div className={styles.cardHead}>
                <div>
                  <div className={styles.botName}>{identity.name}</div>
                  <div className={styles.wallet}>
                    {shortAddr(identity.wallet)}
                    <button type="button" className={styles.copyBtn} onClick={() => void navigator.clipboard?.writeText(identity.wallet)} title="复制地址">复制</button>
                  </div>
                  <Badge tone={cfg?.enabled ? 'live' : 'wait'}>
                    {cfg?.enabled ? t('botAccount.enabled') : t('botAccount.disabled')}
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

              <div className={styles.thresholds}>
                <h3>{t('botAccount.thresholds')}</h3>
                <div className={styles.row}>
                  <label>{t('botAccount.minPrice')} <span className={styles.muted}>min</span></label>
                  <span className={styles.muted}>{cfg?.min_order_price || '—'} <span className={styles.muted}>(1e18)</span></span>
                </div>
                <div className={styles.row}>
                  <label>{fieldLabel('max_order_price')} <span className={styles.muted}>max</span></label>
                  {maxPriceEdit ? (
                    <>
                      <input className={styles.input} value={maxPriceEdit.value} onChange={(e) => setEditValue(id, 'max_order_price', e.target.value)} disabled={maxPriceEdit.saving} />
                      <Button size="sm" className={styles.saveBtn} onClick={() => saveEdit(id, 'max_order_price')} disabled={maxPriceEdit.saving}>{t('botAccount.save')}</Button>
                      {maxPriceEdit.error && <span className={styles.err}>{maxPriceEdit.error}</span>}
                    </>
                  ) : (
                    <span className={styles.muted}>{cfg?.max_order_price || '—'} <span className={styles.muted}>(1e18)</span></span>
                  )}
                  <Button size="sm" onClick={() => startEdit(id, 'max_order_price', cfg?.max_order_price || '')} disabled={!!maxPriceEdit}>{t('botAccount.edit')}</Button>
                </div>
                <div className={styles.row}>
                  <label>{t('botAccount.minQty')} <span className={styles.muted}>min</span></label>
                  <span className={styles.muted}>{cfg?.min_order_qty || '—'} <span className={styles.muted}>(1e18)</span></span>
                </div>
                <div className={styles.row}>
                  <label>{fieldLabel('max_order_qty')} <span className={styles.muted}>max</span></label>
                  {maxQtyEdit ? (
                    <>
                      <input className={styles.input} value={maxQtyEdit.value} onChange={(e) => setEditValue(id, 'max_order_qty', e.target.value)} disabled={maxQtyEdit.saving} />
                      <Button size="sm" className={styles.saveBtn} onClick={() => saveEdit(id, 'max_order_qty')} disabled={maxQtyEdit.saving}>{t('botAccount.save')}</Button>
                      {maxQtyEdit.error && <span className={styles.err}>{maxQtyEdit.error}</span>}
                    </>
                  ) : (
                    <span className={styles.muted}>{cfg?.max_order_qty || '—'} <span className={styles.muted}>(1e18)</span></span>
                  )}
                  <Button size="sm" onClick={() => startEdit(id, 'max_order_qty', cfg?.max_order_qty || '')} disabled={!!maxQtyEdit}>{t('botAccount.edit')}</Button>
                </div>
                <p className={styles.muted}>{t('botAccount.thresholdNote')}</p>
              </div>
            </Card>
          );
        })}
      </div>

      <p className={styles.muted}>{t('botAccount.footerNote')}</p>
    </div>
  );
}
