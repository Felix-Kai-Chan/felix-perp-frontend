import { Link } from 'react-router-dom';

import { Badge } from '../../components/common/Badge';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { CRYPTO_MARKETS, STOCK_MARKETS, type MarketConfig } from '../../config/markets';
import { useI18n } from '../../i18n';
import { useMarketQuotes } from '../../hooks/useMarketQuotes';
import type { MarketQuote } from '../../services/marketApi';
import {
  changeDirection,
  formatSignedPercent,
  isQuoteUsable,
  trimDecimal,
} from '../../services/quoteFormat';
import styles from '../pages.module.css';

const EDUCATION_ITEMS = [
  { titleKey: 'home.edu1Title', descKey: 'home.edu1Desc', number: '01' },
  { titleKey: 'home.edu2Title', descKey: 'home.edu2Desc', number: '02' },
  { titleKey: 'home.edu3Title', descKey: 'home.edu3Desc', number: '03' },
  { titleKey: 'home.edu4Title', descKey: 'home.edu4Desc', number: '04' },
];

/** 官方公告页面外部链接（真实地址，不含任何新闻内容）。 */
const OFFICIAL_SOURCES = [
  { labelKey: 'insights.srcBinance', url: 'https://www.binance.com/en/support/announcement' },
  { labelKey: 'insights.srcOkx', url: 'https://www.okx.com/zh-hans/support/announcements' },
  { labelKey: 'insights.srcBybit', url: 'https://www.bybit.com/en-US/announcements' },
];

/** FELIX 产品公告：静态内容，不虚构发布时间、新闻或 AI 结论。 */
const ANNOUNCEMENTS = [
  { titleKey: 'insights.announce1Title', descKey: 'insights.announce1Desc', to: '/markets' },
  { titleKey: 'insights.announce2Title', descKey: 'insights.announce2Desc', to: '/trade' },
  { titleKey: 'insights.announce3Title', descKey: 'insights.announce3Desc', to: '/trade' },
];

function QuoteState({ quote, loading }: { quote?: MarketQuote; loading: boolean }) {
  const { t } = useI18n();
  if (loading) return <span className={styles.miniPrice}>…</span>;
  if (!quote) return <span className={styles.miniUnavailable}>{t('common.quoteUnavailable')}</span>;
  if (!isQuoteUsable(quote)) {
    if (quote?.configured === false) return <span className={styles.miniUnavailable}>{t('common.quoteNotConfigured')}</span>;
    return <span className={styles.miniUnavailable}>{t('common.quoteUnavailable')}</span>;
  }
  const direction = changeDirection(quote.change_24h_pct);
  const dirClass = direction === 'up' ? styles.miniUp : direction === 'down' ? styles.miniDown : styles.miniFlat;
  return (
    <>
      <span className={`${styles.miniPrice} num`}>{trimDecimal(quote.price)}</span>
      <span className={`${styles.miniChange} num ${dirClass}`}>{formatSignedPercent(quote.change_24h_pct)}</span>
    </>
  );
}

function MarketMiniList({ markets, quotes, loading }: { markets: MarketConfig[]; quotes: Record<string, MarketQuote>; loading: boolean }) {
  const { t } = useI18n();
  return (
    <ul className={styles.miniList}>
      {markets.map((market) => {
        const quote = quotes[market.symbol];
        return (
          <li key={market.id} className={styles.miniRow}>
            <span className={styles.miniSymbol}>{market.symbol}</span>
            <QuoteState quote={quote} loading={loading} />
            <Link to={`/markets?symbol=${encodeURIComponent(market.symbol)}`} className={styles.miniLink}>
              {t('common.viewChart')}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default function InsightsPage() {
  const { t } = useI18n();
  const crypto = useMarketQuotes('crypto');
  const stocks = useMarketQuotes('stocks');
  const cryptoMarkets = CRYPTO_MARKETS;
  const stockMarkets = STOCK_MARKETS.filter((market) => market.group === 'stocks');

  return (
    <div className={styles.stack}>
      <PageHeader
        kicker="FELIX / INSIGHTS"
        title={t('insights.title')}
        description={t('insights.subtitle')}
        badges={
          <>
            <Badge tone="readonly">{t('insights.readOnlyBadge')}</Badge>
            <Badge tone="planned">{t('insights.planned')}</Badge>
          </>
        }
      />

      <section className={styles.insightsHero}>
        <div>
          <p className={styles.insightsHeroAsideLabel}>{t('insights.editorialLabel')}</p>
          <h2 className={styles.insightsHeroTitle}>{t('insights.heroTitle')}</h2>
          <p className={styles.insightsHeroCopy}>{t('insights.heroCopy')}</p>
        </div>
        <aside className={styles.insightsHeroAside}>
          <span className={styles.insightsHeroAsideLabel}>{t('insights.educationLabel')}</span>
          <p className={styles.insightsHeroAsideText}>{t('insights.educationCopy')}</p>
          <Badge tone="neutral">{t('insights.staticContent')}</Badge>
        </aside>
      </section>

      <h2 className={styles.sectionTitle}>{t('insights.marketOverviewTitle')}</h2>
      <p className={styles.sectionText}>{t('insights.marketOverviewDesc')}</p>
      <div className={styles.grid2}>
        <Card>
          <div className={styles.cardHeader}>
            <span className={styles.insightsHeroAsideLabel}>{t('common.groupCrypto')}</span>
            <Badge tone={crypto.error ? 'wait' : crypto.stale ? 'planned' : 'live'}>
              {crypto.loading ? t('common.loadingQuotes') : crypto.error ? t('common.dataLoadFailed') : t('common.availableNow')}
            </Badge>
          </div>
          <p className={styles.cardText}>{t('insights.cryptoListDesc')}</p>
          <MarketMiniList markets={cryptoMarkets} quotes={crypto.quotes} loading={crypto.loading} />
        </Card>
        <Card>
          <div className={styles.cardHeader}>
            <span className={styles.insightsHeroAsideLabel}>{t('common.groupStocks')}</span>
            <Badge tone={stocks.error ? 'wait' : stocks.stale ? 'planned' : 'live'}>
              {stocks.loading ? t('common.loadingQuotes') : stocks.error ? t('common.dataLoadFailed') : t('common.availableNow')}
            </Badge>
          </div>
          <p className={styles.cardText}>{t('insights.stocksListDesc')}</p>
          <MarketMiniList markets={stockMarkets} quotes={stocks.quotes} loading={stocks.loading} />
        </Card>
      </div>

      <div className={styles.grid2}>
        <Card>
          <div className={styles.cardHeader}>
            <span className={styles.insightsHeroAsideLabel}>{t('insights.sourcesTitle')}</span>
            <Badge tone="neutral">{t('insights.externalNote')}</Badge>
          </div>
          <p className={styles.cardText}>{t('insights.sourcesDesc')}</p>
          <ul className={styles.sourceList}>
            {OFFICIAL_SOURCES.map((source) => (
              <li key={source.url}>
                <a href={source.url} target="_blank" rel="noreferrer noopener">
                  {t(source.labelKey)} <span aria-hidden="true">↗</span>
                </a>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <div className={styles.cardHeader}>
            <span className={styles.insightsHeroAsideLabel}>{t('insights.announcementsTitle')}</span>
            <Badge tone="live">{t('insights.announceLive')}</Badge>
          </div>
          <p className={styles.cardText}>{t('insights.announcementsDesc')}</p>
          <ul className={styles.announceList}>
            {ANNOUNCEMENTS.map((item) => (
              <li key={item.titleKey}>
                <Link to={item.to} className={styles.announceLink}>
                  <span className={styles.announceTitleRow}>
                    <strong className={styles.announceTitle}>{t(item.titleKey)}</strong>
                    <Badge tone="live">{t('insights.announceLive')}</Badge>
                  </span>
                  <span className={styles.announceDesc}>{t(item.descKey)}</span>
                  <span className={styles.announceView}>{t('insights.announceView')} →</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <h2 className={styles.sectionTitle}>{t('insights.educationTitle')}</h2>
      <p className={styles.sectionText}>{t('insights.educationDesc')}</p>
      <div className={styles.grid3}>
        {EDUCATION_ITEMS.map((item) => (
          <Card key={item.titleKey}>
            <div className={styles.cardHeader}>
              <span className={styles.insightsHeroAsideLabel}>{item.number}</span>
              <Badge tone="neutral">{t('insights.staticContent')}</Badge>
            </div>
            <h3 className={styles.cardTitle}>{t(item.titleKey)}</h3>
            <p className={styles.cardText}>{t(item.descKey)}</p>
          </Card>
        ))}
      </div>

      <div className={styles.notes}>
        <p>{t('insights.noAiNote')}</p>
      </div>
    </div>
  );
}
