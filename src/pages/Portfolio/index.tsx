import { useMemo, useEffect, useState } from 'react';

import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/StateViews';
import { PageHeader } from '../../components/common/PageHeader';
import { useI18n } from '../../i18n';
import { useSharedWallet as useWallet } from '../../hooks/walletContext';
import { useCancelOrder, useFills, useMargin, useOrders } from '../../hooks/useTradeData';
import { useAccount, useDeposits, useLedger } from '../../hooks/usePortfolio';
import { useDeposit } from '../../hooks/useDeposit';
import { formatFixed8 } from '../../services/units';
import { CHAIN_ID, loadTradeConfig, tradeConfigFromBackend, type TradeConfig } from '../../config/trade';
import { fetchTradeConfig } from '../../services/tradeApi';
import { makeCancelTypedData, orderExpiry, randomNonce } from '../../services/eip712';
import styles from './portfolio.module.css';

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

const shortAddr = (addr: string) => `${addr.slice(0, 6)}…${addr.slice(-4)}`;
const shortHash = (h: string) => (h.length > 18 ? `${h.slice(0, 10)}…${h.slice(-6)}` : h);

const isOpenStatus = (status: string) => status === 'OPEN' || status === 'PARTIAL';


function DepositCard({ wallet, account }: { wallet: ReturnType<typeof useWallet>; account: ReturnType<typeof useAccount>['data'] | null }) {
  const { t } = useI18n();
  const deposit = useDeposit(wallet.address ?? null);
  const [amount, setAmount] = useState('');

  const handleDeposit = async () => {
    if (!amount.trim()) { deposit.reset(); return; }
    await deposit.deposit(amount);
  };

  const isLowBalance = account ? BigInt(account.available ?? '0') <= 0n : true;

  return (
    <Card className={styles.depositCard}>
      <h2 className={styles.cardTitle}>{t('portfolio.depositTitle')}</h2>
      {wallet.status !== 'connected' ? (
        <div className={styles.empty}>{t('portfolio.depositNeedWallet')}</div>
      ) : (
        <>
          <div className={styles.depositRow}>
            <span className={styles.depositLabel}>{t('portfolio.depositTo')}:</span>
            <span className={styles.depositAddr}>{deposit.dealerAddress || '—'}</span>
            <button type="button" className={styles.copyBtn} onClick={() => void navigator.clipboard?.writeText(deposit.dealerAddress || '')} title="复制地址">复制</button>
          </div>
          <div className={styles.depositRow}>
            <span className={styles.depositLabel}>{t('portfolio.depositAsset')}: USDT (Sepolia)</span>
          </div>
          <div className={styles.depositRow}>
            <label className={styles.depositLabel}>{t('portfolio.depositAmount')}</label>
            <input className={styles.depositInput} type="text" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="例如 50" />
            <span className={styles.depositUnit}>USDT</span>
            <Button size="sm" onClick={handleDeposit} disabled={deposit.status !== 'idle' || !amount.trim() || BigInt(amount) <= 0n}>
              {deposit.status === 'idle' ? t('portfolio.depositBtn') : t('portfolio.depositProcessing')}
            </Button>
          </div>
          {deposit.status === 'confirming' && (
            <div className={styles.depositHint}>{t('portfolio.depositConfirming')}</div>
          )}
          {deposit.status === 'success' && (
            <div className={`${styles.depositHint} ${styles.depositSuccess}`}>{t('portfolio.depositSuccess')}</div>
          )}
          {deposit.error && (
            <div className={`${styles.depositHint} ${styles.depositError}`}>{deposit.error}</div>
          )}
          {!isLowBalance && deposit.status === 'idle' && (
            <div className={`${styles.depositHint} ${styles.depositInfo}`}>{t('portfolio.depositEnough')}: {(account?.available && usd18(account.available)) || '0'} USDT</div>
          )}
        </>
      )}
    </Card>
  );
}

export default function PortfolioPage() {
  const { t } = useI18n();
  const wallet = useWallet();
  const envConfig = useMemo(() => loadTradeConfig(), []);
  const [apiConfig, setApiConfig] = useState<TradeConfig | null>(null);
  useEffect(() => {
    if (envConfig) return;
    let alive = true;
    fetchTradeConfig()
      .then((raw) => { if (alive) setApiConfig(tradeConfigFromBackend(raw)); })
    return () => { alive = false; };
  }, [envConfig]);
  const config = envConfig ?? apiConfig;
  const account = useAccount(wallet.address);
  const ledger = useLedger(wallet.address);
  const deposits = useDeposits(wallet.address);
  const margin = useMargin();
  const orders = useOrders(wallet.address);
  const fills = useFills(wallet.address);
  const cancelState = useCancelOrder();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const ownPositions =
    wallet.address != null
      ? margin.data?.positions.filter((p) => p.user_addr.toLowerCase() === wallet.address?.toLowerCase()) ?? []
      : [];
  const activeOrders = orders.data.filter((o) => isOpenStatus(o.status));
  const historyOrders = orders.data.filter((o) => !isOpenStatus(o.status));
  const pnlSum = ownPositions.reduce((a, p) => a + BigInt(p.unrealized_pnl), 0n);

  const cancel = async (id: string) => {
    if (!wallet.address || wallet.status !== 'connected' || !config) {
      setError(t('trade.errCancelConnect'));
      return;
    }
    setError('');
    setBusy(true);
    try {
      const nonce = randomNonce();
      const expiry = orderExpiry();
      const signature = await wallet.signTypedData(
        makeCancelTypedData(config, wallet.address, id, nonce, String(expiry)),
      );
      await cancelState.cancel({ id, maker: wallet.address, sig: signature, nonce, expiry: String(expiry) });
      orders.reload();
      fills.reload();
      margin.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const connected = wallet.address != null;
  const chainOk = wallet.chainId === CHAIN_ID;

  return (
    <div className={styles.stack}>
      <PageHeader
        title={t('portfolio.title')}
        description={t('portfolio.subtitle')}
        badges={
          connected ? (
            <Badge tone="live">{shortAddr(wallet.address as string)}</Badge>
          ) : (
            <Badge tone="wait">{t('status.wait')}</Badge>
          )
        }
      />

      {!connected ? (
        <Card>
          <h2 className={styles.cardTitle}>{t('portfolio.emptyTitle')}</h2>
          <EmptyState
            title={t('portfolio.emptyTitle')}
            description={
              wallet.status === 'unavailable' ? t('portfolio.noWallet') : t('portfolio.emptyDesc')
            }
            action={
              <Button
                variant="secondary"
                size="sm"
                disabled={wallet.status === 'unavailable' || wallet.status === 'connecting'}
                onClick={() => void wallet.connect()}
              >
                {wallet.status === 'connecting'
                  ? t('portfolio.connecting')
                  : wallet.status === 'unavailable'
                    ? t('portfolio.noWallet')
                    : t('portfolio.walletCta')}
              </Button>
            }
          />
          <p className={styles.note}>{t('portfolio.note')}</p>
        </Card>
      ) : (
        <>
          {!chainOk && <div className={styles.warn}>{t('portfolio.wrongChain')}</div>}
          {account.error && <div className={styles.warn}>{account.error}</div>}

          <Card>
            <h2 className={styles.cardTitle}>{t('portfolio.metricsTitle')}</h2>
            <div className={styles.summary}>
              <div className={styles.stat}>
                <span className={styles.statLabel}>{t('portfolio.summaryBalance')}</span>
                <b className={styles.statValue}>{usd18(account.data?.balance ?? '0')} USDT</b>
              </div>
              <div className={styles.stat}>
                <span className={styles.statLabel}>{t('portfolio.summaryAvailable')}</span>
                <b className={styles.statValue}>{usd18(account.data?.available ?? '0')} USDT</b>
              </div>
              <div className={styles.stat}>
                <span className={styles.statLabel}>{t('portfolio.summaryReserved')}</span>
                <b className={styles.statValue}>{usd18(account.data?.reserved ?? '0')} USDT</b>
                <span className={styles.statSub}>
                  {t('portfolio.summaryReservedOrder')} {usd18(account.data?.order_reserved ?? '0')} ·{' '}
                  {t('portfolio.summaryReservedPosition')} {usd18(account.data?.position_reserved ?? '0')}
                </span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statLabel}>{t('portfolio.summaryPnl')}</span>
                <b className={pnlSum >= 0n ? styles.green : styles.red}>{usd18(pnlSum.toString())} USDT</b>
              </div>
              <div className={styles.stat}>
                <span className={styles.statLabel}>{t('portfolio.summaryRealizedPnl')}</span>
                <b className={BigInt(account.data?.realized_pnl ?? '0') >= 0n ? styles.green : styles.red}>
                  {usd18(account.data?.realized_pnl ?? '0')} USDT
                </b>
                <span className={styles.statSub}>{t('portfolio.summaryRealizedPnlHint')}</span>
              </div>
            </div>
            <p className={styles.note}>{t('portfolio.note')}</p>
          </Card>

          <DepositCard wallet={wallet} account={account.data} />

          <div className={styles.grid2}>
            <Card>
              <h2 className={styles.cardTitle}>
                {t('portfolio.positionsTitle')} <small>{ownPositions.length}</small>
              </h2>
              {margin.error ? (
                <p className={styles.errorText}>{margin.error}</p>
              ) : ownPositions.length === 0 ? (
                <div className={styles.empty}>{t('portfolio.positionsEmpty')}</div>
              ) : (
                <div className={styles.table}>
                  <div className={`${styles.head} ${styles.c4}`}>
                    <span>{t('portfolio.colSide')}</span>
                    <span>{t('portfolio.colEntry')}</span>
                    <span>{t('portfolio.colPnl')}</span>
                    <span>{t('portfolio.colLiq')}</span>
                  </div>
                  {ownPositions.map((p, i) => (
                    <div className={`${styles.row} ${styles.c4}`} key={`${p.user_addr}-${p.side}-${i}`}>
                      <span className={p.side === 'LONG' ? styles.green : styles.red}>
                        {p.side} · {money(Number(p.qty), 4)}
                      </span>
                      <span>{money(Number(p.avg_price))}</span>
                      <span className={BigInt(p.unrealized_pnl) >= 0n ? styles.green : styles.red}>
                        {usd18(p.unrealized_pnl)}
                      </span>
                      <span>{money(p.liquidation_price)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <h2 className={styles.cardTitle}>
                {t('portfolio.ordersTitle')} <small>{activeOrders.length}</small>
              </h2>
              {orders.error ? (
                <p className={styles.errorText}>{orders.error}</p>
              ) : activeOrders.length === 0 ? (
                <div className={styles.empty}>{t('portfolio.ordersEmpty')}</div>
              ) : (
                <div className={styles.table}>
                  <div className={`${styles.head} ${styles.c4}`}>
                    <span>{t('portfolio.colSide')}</span>
                    <span>{t('portfolio.colPrice')}</span>
                    <span>{t('portfolio.colQty')}</span>
                    <span />
                  </div>
                  {activeOrders.map((o) => (
                    <div className={`${styles.row} ${styles.c4}`} key={o.order_id}>
                      <span className={o.side === 'buy' ? styles.green : styles.red}>
                        {o.side.toUpperCase()}
                      </span>
                      <span>{formatFixed8(o.price)}</span>
                      <span>{formatFixed8(o.remaining_qty, 4)}</span>
                      <button
                        className={styles.cancelBtn}
                        disabled={busy || cancelState.loading || !chainOk}
                        onClick={() => void cancel(o.order_id)}
                      >
                        {t('portfolio.cancel')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {error && <div className={styles.warn}>{error}</div>}

          <div className={styles.grid2}>
            <Card>
              <h2 className={styles.cardTitle}>
                {t('portfolio.historyOrdersTitle')} <small>{historyOrders.length}</small>
              </h2>
              {orders.error ? (
                <p className={styles.errorText}>{orders.error}</p>
              ) : historyOrders.length === 0 ? (
                <div className={styles.empty}>{t('portfolio.historyEmpty')}</div>
              ) : (
                <div className={styles.table}>
                  <div className={`${styles.head} ${styles.c5}`}>
                    <span>{t('portfolio.colSide')}</span>
                    <span>{t('portfolio.colPrice')}</span>
                    <span>{t('portfolio.colQty')}</span>
                    <span>{t('portfolio.colStatus')}</span>
                    <span>{t('portfolio.colTime')}</span>
                  </div>
                  {historyOrders.map((o) => (
                    <div className={`${styles.row} ${styles.c5}`} key={o.order_id}>
                      <span className={o.side === 'buy' ? styles.green : styles.red}>
                        {o.side.toUpperCase()}
                      </span>
                      <span>{formatFixed8(o.price)}</span>
                      <span>{formatFixed8(o.filled_qty, 4)}</span>
                      <span className={styles.muted}>{o.status}</span>
                      <span className={styles.muted}>{new Date(o.created_at).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <h2 className={styles.cardTitle}>{t('portfolio.fillsTitle')}</h2>
              {fills.error ? (
                <p className={styles.errorText}>{fills.error}</p>
              ) : fills.data.length === 0 ? (
                <div className={styles.empty}>{t('portfolio.fillsEmpty')}</div>
              ) : (
                <div className={styles.table}>
                  <div className={`${styles.head} ${styles.c3}`}>
                    <span>{t('portfolio.colPrice')}</span>
                    <span>{t('portfolio.colQty')}</span>
                    <span>{t('portfolio.colTime')}</span>
                  </div>
                  {fills.data.map((f) => (
                    <div className={`${styles.row} ${styles.c3}`} key={f.fill_id}>
                      <span>{formatFixed8(f.price)}</span>
                      <span>{formatFixed8(f.qty, 4)}</span>
                      <span className={styles.muted}>{new Date(f.created_at).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className={styles.grid2}>
            <Card>
              <h2 className={styles.cardTitle}>{t('portfolio.depositsTitle')}</h2>
              {deposits.error ? (
                <p className={styles.errorText}>{deposits.error}</p>
              ) : deposits.data.length === 0 ? (
                <div className={styles.empty}>{t('portfolio.depositsEmpty')}</div>
              ) : (
                <div className={styles.table}>
                  <div className={`${styles.head} ${styles.c4}`}>
                    <span>{t('portfolio.colTxHash')}</span>
                    <span>{t('portfolio.colAmount')}</span>
                    <span>{t('portfolio.colBlock')}</span>
                    <span>{t('portfolio.colTime')}</span>
                  </div>
                  {deposits.data.map((d) => (
                    <div className={`${styles.row} ${styles.c4}`} key={`${d.tx_hash}-${d.log_index}`}>
                      <span className={styles.muted} title={d.tx_hash}>
                        {shortHash(d.tx_hash)}
                      </span>
                      <span>{usd18(d.amount)}</span>
                      <span className={styles.muted}>{d.block_number}</span>
                      <span className={styles.muted}>{new Date(d.created_at).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <h2 className={styles.cardTitle}>{t('portfolio.ledgerTitle')}</h2>
              {ledger.error ? (
                <p className={styles.errorText}>{ledger.error}</p>
              ) : ledger.data.length === 0 ? (
                <div className={styles.empty}>{t('portfolio.ledgerEmpty')}</div>
              ) : (
                <div className={styles.table}>
                  <div className={`${styles.head} ${styles.c3}`}>
                    <span>{t('portfolio.colKind')}</span>
                    <span>{t('portfolio.colAmount')}</span>
                    <span>{t('portfolio.colBalanceAfter')}</span>
                  </div>
                  {ledger.data.map((e) => (
                    <div className={`${styles.row} ${styles.c3}`} key={e.id}>
                      <span>{e.kind}</span>
                      <span>{usd18(e.amount)}</span>
                      <span className={styles.muted}>{usd18(e.balance_after)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
