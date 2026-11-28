import { Link } from 'react-router-dom';

import { Badge } from '../../../components/common/Badge';
import { useMarketQuotes } from '../../../hooks/useMarketQuotes';
import { useI18n } from '../../../i18n';
import { changeDirection, formatSignedPercent, isQuoteUsable, trimDecimal } from '../../../services/quoteFormat';
import { FEATURED_MARKETS } from '../featuredMarkets';
import styles from '../home.module.css';
import { Carousel } from './Carousel';
import { SectionHead } from './SectionHead';

export function FeaturedMarkets() {
  const { t } = useI18n();
  const { quotes, loading } = useMarketQuotes('all');

  return (
    <section className={styles.section} aria-labelledby="home-featured">
      <SectionHead
        id="home-featured"
        kicker={t('home.featuredKicker')}
        title={t('home.featuredTitle')}
        subtitle={t('home.featuredSubtitle')}
      />

      <Carousel ariaLabel={t('home.featuredTitle')}>
        {FEATURED_MARKETS.map((market) => (
          <div
            key={market.id}
            className={[styles.featuredCard, market.tradable ? styles.featuredCardLive : '']
              .filter(Boolean)
              .join(' ')}
          >
            <div className={styles.featuredCardHead}>
              <div>
                <p className={styles.featuredSymbol}>{market.symbol}</p>
                <p className={styles.featuredName}>{market.name}</p>
              </div>
              {market.tradable ? (
                <Badge tone="live">{t('home.featuredLive')}</Badge>
              ) : (
                <Badge tone="wait">{t('status.wait')}</Badge>
              )}
            </div>

            {(() => {
              const quote = quotes[market.symbol];
              if (isQuoteUsable(quote)) {
                const direction = changeDirection(quote?.change_24h_pct);
                return (
                  <div>
                    <p className={styles.statValue}>
                      {trimDecimal(quote?.price)}
                      <span className={styles.featuredName}> {quote?.quote_ccy}</span>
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
                      {formatSignedPercent(quote?.change_24h_pct)} · {quote?.source}
                    </p>
                  </div>
                );
              }
              return (
                <div className={styles.chartPlaceholder}>
                  {loading ? t('common.loadingQuotes') : t('home.chartPending')}
                </div>
              );
            })()}

            <div className={styles.featuredFoot}>
              {market.tradable ? (
                <Link className={styles.featuredLink} to={market.to}>
                  {t('home.featuredOpenAction')} →
                </Link>
              ) : (
                <span className={styles.featuredMuted}>{t('home.featuredReservedNote')}</span>
              )}
              {!market.tradable && (
                <Link className={styles.featuredLink} to={market.to}>
                  {t('home.featuredReadonlyAction')}
                </Link>
              )}
            </div>
          </div>
        ))}
      </Carousel>
    </section>
  );
}
