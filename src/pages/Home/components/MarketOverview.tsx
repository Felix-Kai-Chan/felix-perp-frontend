import { useState } from 'react';

import { Badge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { CRYPTO_MARKETS, PRIMARY_MARKET, STOCK_MARKETS, type MarketConfig } from '../../../config/markets';
import { useMarketQuotes } from '../../../hooks/useMarketQuotes';
import { useI18n } from '../../../i18n';
import type { MarketQuote } from '../../../services/marketApi';
import {
  changeDirection,
  formatCompactVolume,
  formatSignedPercent,
  formatTimestamp,
  isQuoteUsable,
  trimDecimal,
} from '../../../services/quoteFormat';
import styles from '../home.module.css';
import { SectionHead } from './SectionHead';

type Tab = 'crypto' | 'stocks';

/** Home only highlights the top crypto names; the full list lives on /markets. */
const CRYPTO_TOP: MarketConfig[] = [
  PRIMARY_MARKET,
  ...CRYPTO_MARKETS.filter((market) => ['eth', 'sol', 'bnb', 'xrp'].includes(market.id)),
];

function MarketCard({
  market,
  quote,
  loading,
}: {
  market: MarketConfig;
  quote?: MarketQuote;
  loading: boolean;
}) {
  const { t } = useI18n();
  const usable = isQuoteUsable(quote);
  const direction = changeDirection(quote?.change_24h_pct);

  return (
    <div className={styles.marketCard}>
      <div className={styles.marketCardHead}>
        <div>
          <p className={styles.marketSymbol}>{market.symbol}</p>
          <p className={styles.marketName}>{market.name}</p>
        </div>
        {market.tradable ? (
          <Badge tone="live">{t('status.trading')}</Badge>
        ) : (
          <Badge tone="wait">{t('status.wait')}</Badge>
        )}
      </div>

      {usable ? (
        <>
          <p className={styles.statValue}>
            {trimDecimal(quote?.price)}
            <span className={styles.marketName}> {quote?.quote_ccy}</span>
          </p>
          <p
            className={styles.mono}
            style={{
              color:
                direction === 'up'
                  ? 'var(--color-success, #16a34a)'
                  : direction === 'down'
                    ? 'var(--color-danger, #dc2626)'
                    : undefined,
            }}
          >
            {formatSignedPercent(quote?.change_24h_pct)}
          </p>
        </>
      ) : (
        <div className={styles.skeletonStack} aria-hidden={loading}>
          {loading ? (
            <>
              <div className={`${styles.skeleton} ${styles.skeletonMedium}`} />
              <div className={`${styles.skeleton} ${styles.skeletonShort}`} />
            </>
          ) : (
            <p className={styles.marketName}>
              {quote?.configured === false ? t('common.quoteNotConfigured') : t('common.quoteUnavailable')}
            </p>
          )}
        </div>
      )}

      <p className={styles.marketCardFoot}>
        {usable
          ? `${formatCompactVolume(quote?.volume_24h)} ${quote?.quote_ccy ?? ''} · ${quote?.source ?? '—'} · ${formatTimestamp(quote?.updated_at ?? 0)}`
          : (quote?.unavailable_reason ?? t('home.overviewPending'))}
      </p>
    </div>
  );
}

export function MarketOverview() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('crypto');
  const { quotes, loading, stale, error } = useMarketQuotes('all');

  const markets = tab === 'crypto' ? CRYPTO_TOP : STOCK_MARKETS;
  const listRoute = tab === 'crypto' ? '/markets' : '/stocks';

  return (
    <section className={styles.section} aria-labelledby="home-overview">
      <SectionHead
        id="home-overview"
        kicker={t('home.overviewKicker')}
        title={t('home.overviewTitle')}
        subtitle={t('home.overviewSubtitle')}
        action={
          <div className={styles.tabs} role="tablist" aria-label={t('home.overviewTitle')}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'crypto'}
              className={[styles.tab, tab === 'crypto' ? styles.tabActive : ''].filter(Boolean).join(' ')}
              onClick={() => setTab('crypto')}
            >
              {t('home.overviewTabCrypto')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'stocks'}
              className={[styles.tab, tab === 'stocks' ? styles.tabActive : ''].filter(Boolean).join(' ')}
              onClick={() => setTab('stocks')}
            >
              {t('home.overviewTabStocks')}
            </button>
          </div>
        }
      />

      <div className={styles.marketGrid} role="tabpanel">
        {markets.map((market) => (
          <MarketCard key={market.id} market={market} quote={quotes[market.symbol]} loading={loading} />
        ))}
      </div>

      <div className={styles.perpActions}>
        <p className={styles.marketCardFoot}>
          {error
            ? `${t('common.dataLoadFailed')} · ${error}`
            : stale
              ? t('common.quoteStale')
              : t('home.overviewSkeletonNote')}
        </p>
        <div style={{ marginTop: 12 }}>
          <Button to={listRoute} variant="secondary" size="sm">
            {t('home.overviewCta')}
          </Button>
        </div>
      </div>
    </section>
  );
}
