import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useCancelOrder, useFills, useMargin, useMarkPrice, useOrderBook, useOrders } from '../../hooks/useTradeData';
import { useAccount } from '../../hooks/usePortfolio';
import { useSharedWallet as useWallet } from '../../hooks/walletContext';
import { CHAIN_ID, DEFAULT_LEVERAGE, loadTradeConfig, ORDER_PRICE_MAX_1E8, ORDER_PRICE_MIN_1E8, tradeConfigFromBackend, type TradeConfig } from '../../config/trade';
import { createOrderMessage, makeCancelTypedData, makeOrderTypedData, newOrderId, orderExpiry, parseFixed8, randomNonce } from '../../services/eip712';
import { fetchTradeConfig, placeOrder, type TimeInForce } from '../../services/tradeApi';
import { formatFixed8 } from '../../services/units';
import { useI18n } from '../../i18n';
import styles from './tradeTerminal.module.css';

const money = (value: string | number, decimals = 2) =>
  Number(value).toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/** USDT 金额为 1e18 整数；用 BigInt 逐位格式化，避免 Number 精度损失，只展示 2 位小数。 */
function usd18(value: string | bigint): string {
  const raw = typeof value === 'bigint' ? value : BigInt(value);
  const negative = raw < 0n;
  const abs = negative ? -raw : raw;
  const unit = 10n ** 18n;
  const whole = abs / unit;
  const fraction = ((abs % unit) * 100n) / unit;
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${grouped}.${fraction.toString().padStart(2, '0')}`;
}

export function TradeTerminal() {
  const { t } = useI18n();
  const wallet = useWallet();
  // 交易合约身份优先用构建期环境变量；未配置时从后端 /api/trade/config 自动读取，
  // 避免「交易配置缺失」导致下单/撤单不可用（后端 config.yaml 已有全部地址）。
  const envConfig = useMemo(() => loadTradeConfig(), []);
  const [config, setConfig] = useState<TradeConfig | null>(envConfig);
  const [configLoading, setConfigLoading] = useState(!envConfig);
  useEffect(() => {
    if (envConfig) return;
    let alive = true;
    fetchTradeConfig()
      .then((raw) => { if (alive) setConfig(tradeConfigFromBackend(raw)); })
      .catch(() => { if (alive) setConfig(null); })
      .finally(() => { if (alive) setConfigLoading(false); });
    return () => { alive = false; };
  }, [envConfig]);
  const book = useOrderBook();
  const margin = useMargin();
  const account = useAccount(wallet.address);
  const markPrice = useMarkPrice();
  const orders = useOrders(wallet.address);
  const fills = useFills(wallet.address);
  const cancelState = useCancelOrder();
  const [side, setSide] = useState(true);
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('');
  const [tif, setTif] = useState<TimeInForce>('GTC');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const markRaw = markPrice.data?.mark_price ?? margin.data?.mark_price ?? null;
  const mark = markRaw ? money(Number(markRaw)) : null;
  const markStale = markPrice.data ? !markPrice.data.valid : false;
  const ownPositions = margin.data?.positions.filter((p) => p.user_addr.toLowerCase() === wallet.address?.toLowerCase()) ?? [];
  const activeOrders = orders.data.filter((o) => o.status === 'OPEN' || o.status === 'PARTIAL');
  const accountTotals = ownPositions.reduce((a, p) => ({ margin: a.margin + BigInt(p.initial_margin), pnl: a.pnl + BigInt(p.unrealized_pnl), equity: a.equity + BigInt(p.equity) }), { margin: 0n, pnl: 0n, equity: 0n });

  const submit = async () => {
    setError(''); setNotice('');
    if (wallet.status !== 'connected' || !wallet.address) { setError(t('trade.errConnect')); return; }
    if (!config) { setError(t('trade.errConfig')); return; }
    if (wallet.chainId !== CHAIN_ID) { setError(t('trade.errChain')); return; }
    setBusy(true);
    try {
      const p = parseFixed8(price); const q = parseFixed8(qty);
      if (BigInt(p) < ORDER_PRICE_MIN_1E8 || BigInt(p) > ORDER_PRICE_MAX_1E8) throw new Error(t('trade.errPriceRange'));
      // 下单前保证金前置校验：required(1e18) = price_1e8 * qty_1e8 * 10（杠杆10, USDTScale=100）
      const available = BigInt(account.data?.available ?? '0');
      const required = BigInt(p) * BigInt(q) * 10n;
      if (required > 0n && available < required) throw new Error(t('trade.errInsufficientMargin'));
      const clientOrderId = newOrderId(); const nonce = randomNonce(); const expiry = orderExpiry();
      const message = createOrderMessage(config, wallet.address, side, p, q, tif, nonce, expiry);
      const signature = await wallet.signTypedData(makeOrderTypedData(config, message));
      const result = await placeOrder({ client_order_id: clientOrderId, symbol: 'BTC-PERP', maker: message.maker, taker: message.taker,
        base_token: message.baseToken, quote_token: message.quoteToken, is_long: message.isLong, price: p, qty: q, nonce,
        expiry, fee_rate: message.feeRate, tif, signature });
      setNotice(`${t('trade.orderStatus')} ${result.status} · ${result.client_order_id}`);
      setPrice(''); setQty(''); orders.reload(); fills.reload(); book.reload(); margin.reload(); markPrice.reload();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const cancel = async (id: string) => {
    if (!wallet.address || wallet.status !== 'connected' || !config) { setError(t('trade.errCancelConnect')); return; }
    setError(''); setNotice(''); setBusy(true);
    try {
      const nonce = randomNonce(); const expiry = orderExpiry();
      const signature = await wallet.signTypedData(makeCancelTypedData(config, wallet.address, id, nonce, String(expiry)));
      const result = await cancelState.cancel({ id, maker: wallet.address, sig: signature, nonce, expiry: String(expiry) });
      setNotice(`${t('trade.cancelled')} ${result.cancelled}`); orders.reload(); book.reload(); fills.reload();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const asks = [...(book.data?.asks ?? [])].sort((a, b) => b.price - a.price);
  const bids = [...(book.data?.bids ?? [])].sort((a, b) => b.price - a.price);
  const maxQty = Math.max(1, ...asks.map((x) => x.qty), ...bids.map((x) => x.qty));

  return (
    <div className={styles.terminal}>
      <div className={styles.marketBar}>
        <div>
          <span className={styles.pair}>BTC-PERP</span>
          <span className={styles.perp}>{t('trade.perpetual')}</span>
        </div>
        <div className={styles.marketStats}>
          <span>
            Mark <b>{mark ?? '—'}</b>
            {markStale && <em className={styles.stale}>{t('trade.markStale')}</em>}
          </span>
          <span>
            {t('trade.leverage')} <b>{DEFAULT_LEVERAGE}×</b>
          </span>
          <span>
            {t('trade.marginMode')} <b>{t('trade.cross')}</b>
          </span>
        </div>
      </div>

      {(notice || error) && <div className={error ? styles.error : styles.notice} role="status">{error || notice}</div>}

      <div className={styles.topGrid}>
        <Card className={styles.panel}>
          <h2>
            {t('trade.orderBook')} <small>BTC-PERP</small>
          </h2>
          {book.error && <p className={styles.errorText}>{book.error}</p>}
          <div className={styles.columns}>
            <span>{t('trade.colPriceUsd')}</span>
            <span>{t('trade.colSizeBtc')}</span>
          </div>
          <div className={styles.bookRows}>
            {asks.map((r, i) => (
              <div className={styles.ask} key={`a${i}`} onClick={() => setPrice(r.price.toFixed(2))} role="presentation">
                <i style={{ width: `${Math.min(100, (r.qty / maxQty) * 100)}%` }} />
                <b>{money(r.price)}</b>
                <span>{money(r.qty, 4)}</span>
              </div>
            ))}
          </div>
          <div className={styles.mid}>
            {mark ?? (bids[0]?.price ? money(bids[0].price) : '—')} <small>{t('trade.markPrice')}</small>
            {markPrice.error && <em className={styles.stale}>{t('trade.markUnavailable')}</em>}
          </div>
          <div className={styles.bookRows}>
            {bids.map((r, i) => (
              <div className={styles.bid} key={`b${i}`} onClick={() => setPrice(r.price.toFixed(2))} role="presentation">
                <i style={{ width: `${Math.min(100, (r.qty / maxQty) * 100)}%` }} />
                <b>{money(r.price)}</b>
                <span>{money(r.qty, 4)}</span>
              </div>
            ))}
          </div>
          {!book.loading && !book.error && asks.length + bids.length === 0 && <div className={styles.empty}>{t('trade.emptyBook')}</div>}
        </Card>

        <Card className={styles.panel}>
          <h2>
            {t('trade.recentTrades')} <small>{t('trade.myTrades')}</small>
          </h2>
          <p className={styles.subtle}>{t('trade.myTradesNote')}</p>
          <div className={styles.tradeHead}>
            <span>{t('trade.colPriceUsd')}</span>
            <span>{t('trade.colQtyBtc')}</span>
            <span>{t('trade.colTime')}</span>
          </div>
          <div className={styles.tradeRows}>
            {fills.data.slice(0, 25).map((f) => (
              <div key={f.fill_id}>
                <b>{formatFixed8(f.price)}</b>
                <span>{formatFixed8(f.qty, 4)}</span>
                <time>{new Date(f.created_at).toLocaleTimeString()}</time>
              </div>
            ))}
          </div>
          {fills.error && <p className={styles.errorText}>{fills.error}</p>}
          {!wallet.address && <div className={styles.empty}>{t('trade.connectToSeeTrades')}</div>}
          {wallet.address && !fills.loading && !fills.error && fills.data.length === 0 && <div className={styles.empty}>{t('trade.noMyTrades')}</div>}
        </Card>

        <Card className={`${styles.panel} ${styles.ticket}`}>
          <h2>
            {t('trade.ticketTitle')} <small>BTC-PERP</small>
          </h2>
          <div className={styles.sideToggle}>
            <button className={side ? styles.longActive : ''} onClick={() => setSide(true)}>{t('trade.buyLong')}</button>
            <button className={!side ? styles.shortActive : ''} onClick={() => setSide(false)}>{t('trade.sellShort')}</button>
          </div>
          <label>
            {t('trade.tif')}
            <select value={tif} onChange={(e) => setTif(e.target.value as TimeInForce)}>
              <option value="GTC">GTC</option>
              <option value="IOC">IOC</option>
              <option value="FOK">FOK</option>
            </select>
          </label>
          <label>
            {t('trade.priceUsd')}
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" />
          </label>
          <label>
            {t('trade.qtyBtc')}
            <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0.0000" />
          </label>
          <div className={styles.estimated}>
            <span>{t('trade.notional')}</span>
            <b>{price && qty && Number.isFinite(Number(price) * Number(qty)) ? `$${money(Number(price) * Number(qty))}` : '—'}</b>
          </div>
          {wallet.status === 'connected' ? (
            <Button
              className={side ? styles.longButton : styles.shortButton}
              disabled={busy || cancelState.loading || !config}
              onClick={() => void submit()}
            >
              {busy ? t('trade.signing') : side ? t('trade.buyLongBtc') : t('trade.sellShortBtc')}
            </Button>
          ) : wallet.status === 'wrongChain' ? (
            <p className={styles.warning}>{t('trade.wrongChain')}</p>
          ) : (
            <Button
              onClick={() => void wallet.connect()}
              disabled={wallet.status === 'unavailable' || wallet.status === 'connecting'}
            >
              {wallet.status === 'unavailable' ? t('trade.noWallet') : wallet.status === 'connecting' ? t('trade.connecting') : t('nav.connectWallet')}
            </Button>
          )}
          {!config && !configLoading && <p className={styles.warning}>{t('trade.tradeConfigMissing')}</p>}
          <p className={styles.subtle}>{t('trade.signNote')}</p>
        </Card>
      </div>

      <div className={styles.bottomGrid}>
        <Card className={styles.panel}>
          <h2>
            {t('trade.positionsTitle')} <small>{ownPositions.length}</small>
          </h2>
          {margin.error ? (
            <div className={styles.unavailable}>{t('trade.marginUnavailable')} {margin.error}</div>
          ) : !wallet.address ? (
            <div className={styles.empty}>{t('trade.connectPositions')}</div>
          ) : ownPositions.length === 0 ? (
            <div className={styles.empty}>{t('trade.emptyPositions')}</div>
          ) : (
            <div className={styles.table}>
              <div className={styles.columns}>
                <span>{t('trade.colSideSize')}</span>
                <span>{t('trade.colEntry')}</span>
                <span>{t('trade.colMark')}</span>
                <span>{t('trade.colPnl')}</span>
                <span>{t('trade.colLiq')}</span>
              </div>
              {ownPositions.map((p, i) => (
                <div className={styles.tableRow} key={`${p.user_addr}-${p.side}-${i}`}>
                  <span className={p.side === 'LONG' ? styles.green : styles.red}>{p.side} · {money(Number(p.qty), 4)}</span>
                  <span>{money(Number(p.avg_price))}</span>
                  <span>{mark ?? '—'}</span>
                  <span className={BigInt(p.unrealized_pnl) >= 0n ? styles.green : styles.red}>{usd18(p.unrealized_pnl)}</span>
                  <span>{money(p.liquidation_price)}</span>
                </div>
              ))}
            </div>
          )}
          <p className={styles.disclaimer}>{t('trade.positionsNote')}</p>
        </Card>

        <Card className={styles.panel}>
          <h2>{t('trade.accountTitle')}</h2>
          {margin.error ? (
            <div className={styles.unavailable}>{t('trade.marginUnavailable')} {margin.error}</div>
          ) : !wallet.address ? (
            <div className={styles.empty}>{t('trade.connectAccount')}</div>
          ) : (
            <div className={styles.summary}>
              <div>
                <span>{t('trade.initialMarginCurrent')}</span>
                <b>{usd18(accountTotals.margin.toString())} USDT</b>
              </div>
              <div>
                <span>{t('trade.pnlCurrent')}</span>
                <b className={accountTotals.pnl >= 0n ? styles.green : styles.red}>{usd18(accountTotals.pnl.toString())} USDT</b>
              </div>
              <div>
                <span>{t('trade.equityCurrent')}</span>
                <b>{usd18(accountTotals.equity.toString())} USDT</b>
              </div>
            </div>
          )}
          <p className={styles.disclaimer}>{t('trade.accountNote')}</p>
        </Card>

        <Card className={styles.panel}>
          <h2>
            {t('trade.openOrdersTitle')} <small>{activeOrders.length}</small>
          </h2>
          {!wallet.address ? (
            <div className={styles.empty}>{t('trade.connectOrders')}</div>
          ) : orders.error ? (
            <p className={styles.errorText}>{orders.error}</p>
          ) : activeOrders.length === 0 ? (
            <div className={styles.empty}>{t('trade.emptyOrders')}</div>
          ) : (
            <div className={styles.openOrders}>
              {activeOrders.map((o) => (
                <div key={o.order_id}>
                  <span className={o.side === 'buy' ? styles.green : styles.red}>{o.side.toUpperCase()}</span>
                  <span>{formatFixed8(o.price)}</span>
                  <span>{formatFixed8(o.remaining_qty, 4)}</span>
                  <button disabled={busy || cancelState.loading || wallet.status !== 'connected'} onClick={() => void cancel(o.order_id)}>
                    {t('trade.cancelAction')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <p className={styles.accountCaveat}>{t('trade.accountCaveat')}</p>
    </div>
  );
}