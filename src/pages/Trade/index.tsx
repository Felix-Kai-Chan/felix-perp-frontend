import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { MarketTable } from '../../components/common/MarketTable';
import { PageHeader } from '../../components/common/PageHeader';
import {
  PriceChart,
} from '../../components/market/PriceChart';
import { CRYPTO_MARKETS, PRIMARY_MARKET } from '../../config/markets';
import { useMarketQuotes } from '../../hooks/useMarketQuotes';
import { useI18n } from '../../i18n';
import styles from '../pages.module.css';
import { TradeTerminal } from './TradeTerminal';

const READ_ONLY_CRYPTO = CRYPTO_MARKETS.filter((market) => !market.tradable);

export default function TradePage() {
  const { t } = useI18n();
  const { quotes, loading } = useMarketQuotes('crypto');

  return (
    <div className={styles.stack}>
      <PageHeader
        kicker={PRIMARY_MARKET.symbol}
        title={t('trade.title')}
        description={t('trade.subtitle')}
        badges={
          <>
            <Badge tone="live">{t('trade.liveBadge')}</Badge>
            <Badge tone="wait">{t('status.wait')}</Badge>
          </>
        }
        actions={
          <Button to="/markets" variant="secondary" size="sm">
            {t('common.browseMarkets')}
          </Button>
        }
      />

      <div className={styles.notice}>{t('footer.note')}</div>

      <Card>
        <div className={styles.panelHeading}>
          <h2 className={styles.cardTitle}>{t('trade.chartTitle')}</h2>
          <Badge tone="live">{t('trade.liveBadge')}</Badge>
        </div>
        <PriceChart
          symbol={PRIMARY_MARKET.symbol}
          marketType="crypto"
          theme="dark"
          title={`${PRIMARY_MARKET.symbol} · ${t('trade.chartTitle')}`}
        />
      </Card>

      <TradeTerminal />

      <section>
        <h2 className={styles.sectionTitle}>{t('trade.readonlyTitle')}</h2>
        <p className={styles.sectionText}>{t('trade.readonlyDesc')}</p>
        <Card flush>
          <MarketTable markets={READ_ONLY_CRYPTO} quotes={quotes} loading={loading} />
        </Card>
      </section>
    </div>
  );
}
