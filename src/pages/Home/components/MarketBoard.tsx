import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { Button } from '../../../components/common/Button';
import { CRYPTO_MARKETS, STOCK_MARKETS, type MarketConfig } from '../../../config/markets';
import { useI18n } from '../../../i18n';
import { useMarketQuotes } from '../../../hooks/useMarketQuotes';
import type { MarketQuote } from '../../../services/marketApi';
import {
  changeDirection,
  formatSignedPercent,
  formatTimestamp,
  isQuoteUsable,
  trimDecimal,
} from '../../../services/quoteFormat';
import { SectionHead } from './SectionHead';
import styles from './marketBoard.module.css';

type Tab = 'crypto' | 'stocks';

function stateLabel(t: (key: string) => string, quote?: MarketQuote): string {
  if (!quote) return t('common.quoteUnavailable');
  if (quote.configured === false) return t('common.quoteNotConfigured');
  if (quote.stale) return t('common.quoteStale');
  return '';
}

function PriceBlock({ quote, loading }: { quote?: MarketQuote; loading: boolean }) {
  const { t } = useI18n();

  if (loading) {
    return <span className={styles.skeleton} aria-hidden="true" />;
  }

  if (!isQuoteUsable(quote)) {
    return (
      <span className={styles.unavailable} title={stateLabel(t, quote)}>
        {t('common.quoteUnavailable')}
      </span>
    );
  }

  return (
    <span className={styles.priceValue}>
      <span className="num">{trimDecimal(quote?.price)}</span>
      {quote?.quote_ccy ? <span className={styles.ccy}>{quote.quote_ccy}</span> : null}
    </span>
  );
}

function ChangeBlock({ quote, loading }: { quote?: MarketQuote; loading: boolean }) {
  if (loading) {
    return <span className={`${styles.skeleton} ${styles.skeletonSm}`} aria-hidden="true" />;
  }
  if (!isQuoteUsable(quote)) {
    return <span className={styles.unavailable}>—</span>;
  }
  const direction = changeDirection(quote?.change_24h_pct);
  const colorClass = direction === 'up' ? styles.up : direction === 'down' ? styles.down : styles.flat;
  return <span className={`${styles.change} ${colorClass} num`}>{formatSignedPercent(quote?.change_24h_pct)}</span>;
}

function StatusChip({ market }: { market: MarketConfig }) {
  const { t } = useI18n();
  if (market.tradable) {
    return (
      <span className={styles.badgeLive}>
        <span className={styles.liveDot} aria-hidden="true" />
        {t('status.live')}
      </span>
    );
  }
  return <span className={styles.badgeSoon}>{t('status.wait')}</span>;
}

function AssetRow({
  market,
  quote,
  loading,
}: {
  market: MarketConfig;
  quote?: MarketQuote;
  loading: boolean;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();

  const onView = () => {
    navigate(`/markets?symbol=${encodeURIComponent(market.symbol)}`, { replace: true });
  };
  return (
    <div className={`${styles.row} ${market.tradable ? styles.rowLive : ''}`}>
      <div className={styles.asset}>
        <span className={styles.symbol}>{market.symbol}</span>
        <span className={styles.name}>{market.name}</span>
      </div>
      <div className={styles.priceCol}>
        <span className={styles.colLabel}>{t('common.lastPrice')}</span>
        <PriceBlock quote={quote} loading={loading} />
      </div>
      <div className={styles.changeCol}>
        <span className={styles.colLabel}>{t('common.change24h')}</span>
        <ChangeBlock quote={quote} loading={loading} />
      </div>
      <div className={styles.statusCol}>
        <StatusChip market={market} />
      </div>
      <div className={styles.actionCol}>
        {market.tradable ? (
          <Link to="/trade" className={styles.tradeLink}>
            {t('common.trade')}
            <span aria-hidden="true">→</span>
          </Link>
        ) : (
          <button type="button" className={styles.viewLink} onClick={onView}>
            {t('common.view')}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Home market board (region B).
 *
 * The nine crypto rows are read-only spot-style quotes from GET /api/markets
 * through useMarketQuotes — never generated. Loading, error and empty states are
 * explicit. Every row is permanently labelled as coming soon; each "view" action
 * deep-links to /markets?symbol=SYMBOL so the matching market is selected.
 */
export function MarketBoard() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('crypto');
  const crypto = useMarketQuotes('crypto');
  const stocks = useMarketQuotes('stocks');

  const active = tab === 'crypto' ? crypto : stocks;
  const markets = tab === 'crypto' ? CRYPTO_MARKETS : STOCK_MARKETS;

  const rows = useMemo(
    () => markets.map((market) => ({ market, quote: active.quotes[market.symbol] })),
    [markets, active.quotes],
  );

  const showSkeleton = active.loading && rows.length > 0;
  const showError = !active.loading && Boolean(active.error) && active.items.length === 0;

  return (
    <section className={styles.section} aria-labelledby="home-market-overview">
      <div className={styles.inner}>
        <SectionHead
          id="home-market-overview"
          kicker={t('home.overviewKicker')}
          title={t('home.overviewTitle')}
          subtitle={t('home.overviewSubtitle')}
          action={
            <div className={styles.headTools}>
              <span className={styles.updatedAt}>
                {active.stale ? t('common.quoteStale') : t('home.overviewLiveNote')}
              </span>
              <Button size="sm" variant="ghost" onClick={active.refresh} disabled={active.refreshing}>
                {active.refreshing ? t('common.loadingQuotes') : t('common.refresh')}
              </Button>
              <Link to="/markets" className={styles.allLink}>
                {t('home.overviewCta')}
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          }
        />

        <div className={styles.panel}>
          <div className={styles.panelBar}>
            <div className={styles.tabs} role="tablist" aria-label={t('home.overviewTitle')}>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'crypto'}
                className={`${styles.tab} ${tab === 'crypto' ? styles.tabActive : ''}`}
                onClick={() => setTab('crypto')}
              >
                {t('home.overviewTabCrypto')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'stocks'}
                className={`${styles.tab} ${tab === 'stocks' ? styles.tabActive : ''}`}
                onClick={() => setTab('stocks')}
              >
                {t('home.overviewTabStocks')}
              </button>
            </div>
            <div className={styles.panelMeta}>
              {active.updatedAt ? (
                <span>
                  {t('common.marketUpdated')} {formatTimestamp(active.updatedAt)}
                </span>
              ) : null}
              <span className={styles.panelMetaDivider} aria-hidden="true" />
              <span>{t('common.marketSource')}: Binance</span>
            </div>
          </div>

          <div className={styles.columns} aria-hidden="true">
            <span>{t('common.symbol')}</span>
            <span>{t('common.lastPrice')}</span>
            <span>{t('common.change24h')}</span>
            <span>{t('common.status')}</span>
            <span>{t('common.action')}</span>
          </div>

          <div className={styles.rows} role="table" aria-label={t('home.overviewTitle')}>
            {showError ? (
              <div className={styles.statePanel}>
                <p className={styles.stateTitle}>{t('home.overviewErrorNote')}</p>
                <p className={styles.stateDesc}>{t('common.dataLoadFailed')}</p>
                <Button size="sm" variant="secondary" onClick={active.refresh}>
                  {t('common.retry')}
                </Button>
              </div>
            ) : (
              rows.map(({ market, quote }) => (
                <AssetRow key={market.id} market={market} quote={quote} loading={showSkeleton} />
              ))
            )}

            {!showError && !showSkeleton && active.empty ? (
              <div className={styles.statePanel}>
                <p className={styles.stateTitle}>{t('home.overviewEmptyNote')}</p>
                <p className={styles.stateDesc}>{t('home.overviewPending')}</p>
              </div>
            ) : null}
          </div>
        </div>

        <p className={styles.note}>{t('home.heroNote')}</p>
      </div>
    </section>
  );
}
