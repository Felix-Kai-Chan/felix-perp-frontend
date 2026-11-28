import { Link } from 'react-router-dom';

import { useMarkPrice } from '../../../hooks/useMarkPrice';
import { PRIMARY_MARKET } from '../../../config/markets';
import { useI18n } from '../../../i18n';
import { formatTimestamp, trimDecimal } from '../../../services/quoteFormat';
import { Button } from '../../../components/common/Button';
import { SectionHead } from './SectionHead';
import styles from './featuredMarket.module.css';

function PriceState({
  status,
  price,
  source,
  updatedAt,
  error,
  refresh,
  refreshing,
}: {
  status: import('../../../hooks/useMarkPrice').MarkPriceStatus;
  price: string | null;
  source: string | null;
  updatedAt: number;
  error: string | null;
  refresh: () => void;
  refreshing: boolean;
}) {
  const { t } = useI18n();

  return (
    <div className={styles.priceState}>
      <div className={styles.statusChip}>
        <span className={styles.dot} aria-hidden="true" />
        {status === 'live' ? t('status.live') : status === 'stale' ? t('common.quoteStale') : t('common.quoteUnavailable')}
      </div>

      <div className={styles.valueRow}>
        <span className={styles.priceLabel}>{t('home.featuredMarkPrice')}</span>
        <span className={`num ${styles.priceValue}`}>{price ? trimDecimal(price) : '—'}</span>
      </div>

      <div className={styles.sourceRow}>
        {source && (
          <span className={styles.sourceLabel}>{t('home.featuredMarkSource')} · {source}</span>
        )}
        {updatedAt && (
          <span className={styles.sourceLabel}>{t('common.marketUpdated')} {formatTimestamp(updatedAt)}</span>
        )}
        {error && (
          <span className={styles.errorLabel}>
            {status === 'stale' ? t('home.featuredMarkStale') : t('home.featuredMarkUnavailable')}
          </span>
        )}
      </div>

      <div className={styles.hint}>{t('home.featuredMarkHint')}</div>

      <div className={styles.refreshRow}>
        {error && <span className={styles.errorLabel}>{error}</span>}
        <Button size="sm" variant="ghost" onClick={refresh} disabled={refreshing || status === 'loading'}>
          {refreshing || status === 'loading' ? t('common.loadingQuotes') : t('home.featuredMarkRefresh')}
        </Button>
      </div>
    </div>
  );
}

/**
 * Region D: featured market BTC-PERP.
 *
 * Shows the real mark price from GET /api/price (on-chain oracle). When the
 * oracle is unavailable or the price is stale/invalid, the block says so
 * explicitly — no spot BTC price ever stands in for the mark price.
 */
export function FeaturedMarket() {
  const { t } = useI18n();
  const mark = useMarkPrice();
  const refreshing = mark.status === 'loading';

  return (
    <section className={styles.section} aria-labelledby="home-featured-market">
      <div className={styles.inner}>
        <SectionHead
          id="home-featured-market"
          kicker={t('home.featuredKicker')}
          title={t('home.featuredTitle')}
          subtitle={t('home.featuredSubtitle')}
          action={
            <div className={styles.headTools}>
              <Link to="/trade" className={styles.openLink}>
                {t('home.featuredOpenAction')}
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          }
        />

        <div className={styles.podium}>
          <div className={styles.marketBlock}>
            <div className={styles.meta}>
              <span className={styles.symbol}>{PRIMARY_MARKET.symbol}</span>
              <span className={styles.badge}>{t('home.featuredLive')}</span>
            </div>
            <span className={styles.priceLabel}>{t('home.featuredMarkPrice')}</span>
            <PriceState
              status={mark.status}
              price={mark.price}
              source={mark.source}
              updatedAt={mark.updatedAt}
              error={mark.error}
              refresh={mark.refresh}
              refreshing={refreshing}
            />

            <div className={styles.leads}>
              <div className={styles.leadCard}>
                <span className={styles.leadLabel}>{t('home.featuredStatLeverage')}</span>
                <span className={styles.leadValue}>10x</span>
              </div>
              <div className={styles.leadCard}>
                <span className={styles.leadLabel}>{t('home.featuredStatMmr')}</span>
                <span className={styles.leadValue}>0.5%</span>
              </div>
              <div className={styles.leadCard}>
                <span className={styles.leadLabel}>{t('home.featuredStatSettlement')}</span>
                <span className={styles.leadValue}>{t('home.heroStatSettlementValue')}</span>
              </div>
            </div>

            <div className={styles.actions}>
              <Button to="/trade">{t('home.featuredOpenAction')}</Button>
              <Button to="/markets" variant="secondary">
                {t('home.featuredReadonlyAction')}
              </Button>
            </div>

            <p className={styles.note}>{t('home.featuredTerminalNote')}</p>
          </div>

          <div className={styles.previewBlock}>
            <div className={styles.previewHeader}>
              <span className={styles.previewLabel}>{t('home.perpPreviewLabel')}</span>
              <span className={styles.previewDot} />
              <span className={styles.previewKicker}>{t('home.perpPreviewSide')}</span>
            </div>
            <div className={styles.previewGrid}>
              <div className={styles.previewCell}>
                <span className={styles.previewSide}>{t('home.perpPreviewBuy')}</span>
                <span className={styles.previewNum}>103,250.00</span>
                <span className={styles.previewSize}>0.10 BTC</span>
              </div>
              <div className={styles.previewCell}>
                <span className={styles.previewSide}>{t('home.perpPreviewSell')}</span>
                <span className={styles.previewNum}>103,256.00</span>
                <span className={styles.previewSize}>0.08 BTC</span>
              </div>
              <div className={styles.previewCell}>
                <span className={styles.previewSide}>{t('home.perpPreviewPrice')}</span>
                <span className={styles.previewNum}>{mark.price ? trimDecimal(mark.price) : '—'}</span>
                <span className={styles.previewSize}>{mark.status === 'live' ? t('status.live') : '—'}</span>
              </div>
              <div className={styles.previewCell}>
                <span className={styles.previewSide}>{t('home.perpPreviewDepth')}</span>
                <span className={styles.previewNum}>±2%</span>
                <span className={styles.previewSize}>Mockup</span>
              </div>
            </div>
            <p className={styles.previewNote}>{t('home.featuredTerminalNote')}</p>
          </div>
        </div>

        <p className={styles.caption}>{t('home.featuredReservedNote')}</p>
      </div>
    </section>
  );
}
