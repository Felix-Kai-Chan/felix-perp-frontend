import { useState } from 'react';

import { Badge } from '../../components/common/Badge';
import { Card } from '../../components/common/Card';
import { MarketTable } from '../../components/common/MarketTable';
import { PageHeader } from '../../components/common/PageHeader';
import { PriceChart } from '../../components/market/PriceChart';
import { STOCK_MARKETS } from '../../config/markets';
import { useMarketQuotes } from '../../hooks/useMarketQuotes';
import { useI18n } from '../../i18n';
import styles from '../pages.module.css';

export default function StocksPage() {
  const { t } = useI18n();
  const { quotes, loading, refreshing, error, stale, empty, refresh } = useMarketQuotes('all');
  const [selected, setSelected] = useState('AAPL');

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
        kicker="FELIX / US EQUITIES"
        title={t('stocks.title')}
        description={t('stocks.subtitle')}
        badges={<Badge tone="readonly">{t('stocks.readOnlyBadge')}</Badge>}
        actions={
          <button type="button" className={styles.refreshButton} onClick={refresh}>
            {refreshing ? t('common.loadingQuotes') : t('common.refresh')}
          </button>
        }
      />

      <div className={styles.toolbar}>
        <p className={styles.toolbarStatus}>
          <span className={`${styles.statusDot} ${statusTone}`} aria-hidden="true" />
          {statusText}
        </p>
        <p className={styles.toolbarStatus}>{t('common.marketCoverage')}: 7</p>
      </div>

      <Card flush>
        <MarketTable
          searchable
          markets={STOCK_MARKETS}
          quotes={quotes}
          loading={loading}
          groupHeadings
          selectedSymbol={selected}
          selectable={(market) => market.group === 'stocks'}
          onSelect={(market) => setSelected(market.symbol)}
        />
      </Card>

      <Card>
        <PriceChart symbol={selected} marketType="stocks" theme="navy" title={`${selected} · ${t('common.viewChart')}`} />
      </Card>

      <div className={styles.notes}>
        <p>{t('stocks.binanceNote')}</p>
        <p>{t('stocks.note')}</p>
        <p>{t('markets.indexLicenceNote')}</p>
        <p>{t('stocks.licenceNote')}</p>
      </div>
    </div>
  );
}
