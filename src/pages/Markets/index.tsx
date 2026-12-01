import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { Badge } from '../../components/common/Badge';
import { Card } from '../../components/common/Card';
import { MarketTable } from '../../components/common/MarketTable';
import { PageHeader } from '../../components/common/PageHeader';
import { PriceChart } from '../../components/market/PriceChart';
import { CRYPTO_MARKETS, PRIMARY_MARKET, type MarketConfig } from '../../config/markets';
import { useMarketQuotes } from '../../hooks/useMarketQuotes';
import { useI18n } from '../../i18n';
import { formatTimestamp } from '../../services/quoteFormat';
import styles from '../pages.module.css';

const DEFAULT_CHART_SYMBOL = 'BTC-PERP';
const PERPETUAL_MARKETS: MarketConfig[] = [PRIMARY_MARKET];

type Filter = 'all' | 'perp' | 'readonly';

export default function MarketsPage() {
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { quotes, loading, refreshing, error, stale, empty, updatedAt, refresh } = useMarketQuotes('crypto');
  const [selected, setSelected] = useState(DEFAULT_CHART_SYMBOL);
  const [filter, setFilter] = useState<Filter>('all');

  // All: nine crypto spot markets plus the single live perpetual market.
  // Perp: only BTC-PERP. Read-only: nine spot markets, never BTC-PERP.
  const allMarkets = useMemo<MarketConfig[]>(() => {
    const btcSpot = CRYPTO_MARKETS.find((market) => market.id === 'btc')!;
    const others = CRYPTO_MARKETS.filter((market) => market.id !== 'btc');
    return [PRIMARY_MARKET, ...others, btcSpot];
  }, []);

  const selectedFromUrl = searchParams.get('symbol');
  useEffect(() => {
    const target = selectedFromUrl ?? DEFAULT_CHART_SYMBOL;
    const exists = allMarkets.some((market) => market.symbol === target);
    if (exists) {
      setSelected(target);
    } else {
      setSelected(DEFAULT_CHART_SYMBOL);
    }
  }, [selectedFromUrl, allMarkets]);

  const markets = useMemo(() => {
    if (filter === 'perp') return PERPETUAL_MARKETS;
    if (filter === 'readonly') return CRYPTO_MARKETS;
    return allMarkets;
  }, [filter, allMarkets]);

  const statusTone = error ? styles.statusDotError : stale ? styles.statusDotStale : styles.statusDot;
  const statusText = loading
    ? t('common.loadingQuotes')
    : error
      ? `${t('common.dataLoadFailed')} · ${error}`
      : empty
        ? t('common.quoteUnavailable')
        : stale
          ? t('common.quoteStale')
          : t('common.availableNow');

  return (
    <div className={styles.stack}>
      <PageHeader
        kicker="FELIX / CRYPTO"
        title={t('markets.title')}
        description={t('markets.subtitle')}
        badges={<Badge tone="live">{t('status.live')} BTC-PERP</Badge>}
        actions={
          <button type="button" className={styles.refreshButton} onClick={refresh} disabled={refreshing}>
            {refreshing ? t('common.loadingQuotes') : t('common.refresh')}
          </button>
        }
      />

      <div className={styles.toolbar}>
        <div className={styles.segmented} role="group" aria-label={t('common.marketCoverage')}>
          <button
            type="button"
            className={`${styles.segment} ${filter === 'all' ? styles.segmentActive : ''}`}
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            {t('common.marketCoverage')} · {allMarkets.length}
          </button>
          <button
            type="button"
            className={`${styles.segment} ${filter === 'perp' ? styles.segmentActive : ''}`}
            aria-pressed={filter === 'perp'}
            onClick={() => setFilter('perp')}
          >
            {PRIMARY_MARKET.symbol}
          </button>
          <button
            type="button"
            className={`${styles.segment} ${filter === 'readonly' ? styles.segmentActive : ''}`}
            aria-pressed={filter === 'readonly'}
            onClick={() => setFilter('readonly')}
          >
            {t('common.groupCrypto')} · {CRYPTO_MARKETS.length}
          </button>
        </div>

        <div className={styles.toolbarRight}>
          <p className={styles.toolbarStatus}>
            <span className={statusTone} aria-hidden="true" />
            {statusText}
          </p>
          {updatedAt ? (
            <p className={styles.toolbarStatus}>
              {t('common.marketUpdated')} {formatTimestamp(updatedAt)}
            </p>
          ) : null}
        </div>
      </div>

      <Card flush>
        <MarketTable
          searchable
          markets={markets}
          quotes={quotes}
          loading={loading}
          selectedSymbol={selected}
          onSelect={(market) => {
            setSelected(market.symbol);
            navigate(`/markets?symbol=${encodeURIComponent(market.symbol)}`, { replace: true });
          }}
        />
      </Card>

      <Card>
        <PriceChart symbol={selected} marketType="crypto" theme="navy" title={`${selected} · ${t('common.viewChart')}`} />
      </Card>

      <div className={styles.notes}>
        <p>{t('markets.note')}</p>
        <p>{t('markets.indexLicenceNote')}</p>
      </div>
    </div>
  );
}
