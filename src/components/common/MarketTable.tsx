import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import type { MarketConfig } from '../../config/markets';
import { useI18n } from '../../i18n';
import type { MarketQuote } from '../../services/marketApi';
import {
  Change24hCell,
  MarketStatusCell,
  PriceCell,
  SourceCell,
  UpdatedCell,
  Volume24hCell,
} from '../market/QuoteCells';
import quoteStyles from '../market/quoteCells.module.css';
import styles from './MarketTable.module.css';

const GROUP_LABEL: Record<string, string> = {
  crypto: 'markets.groupCrypto',
  index: 'markets.groupIndex',
  stocks: 'markets.groupStocks',
};

interface MarketTableProps {
  markets: MarketConfig[];
  /** Live quotes from GET /api/markets, keyed by display symbol (BTC-PERP, ETH, AAPL, ...). */
  quotes?: Record<string, MarketQuote>;
  loading?: boolean;
  groupHeadings?: boolean;
  /** Highlights the market whose chart is currently open. */
  selectedSymbol?: string;
  /** Enables the read-only "view chart" affordance for non-tradable markets. */
  onSelect?: (market: MarketConfig) => void;
  /** Adds a local search field without changing the read-only data/API contract. */
  searchable?: boolean;
  /** Restricts which rows may open a chart; others are shown as coming soon. */
  selectable?: (market: MarketConfig) => boolean;
}

export function MarketTable({
  markets,
  quotes,
  loading = false,
  groupHeadings = false,
  selectedSymbol,
  onSelect,
  searchable = false,
  selectable,
}: MarketTableProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const filteredMarkets = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return markets;
    return markets.filter(
      (market) =>
        market.symbol.toLowerCase().includes(normalized) ||
        market.name.toLowerCase().includes(normalized),
    );
  }, [markets, query]);

  return (
    <div className={styles.marketSection}>
      {searchable && (
        <label className={styles.search}>
          <span className={styles.searchIcon} aria-hidden="true" />
          <span className="sr-only">{t('common.searchMarkets')}</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('common.searchPlaceholder')}
            type="search"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label={t('common.refresh')}>
              ×
            </button>
          )}
        </label>
      )}
      <div className={styles.wrapper}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{t('common.symbol')}</th>
              <th className={quoteStyles.secondary}>{t('common.name')}</th>
              <th className={styles.colPrice}>{t('common.lastPrice')}</th>
              <th className={styles.colChange}>{t('common.change24h')}</th>
              <th className={quoteStyles.secondary}>{t('common.volume24h')}</th>
              <th className={quoteStyles.secondary}>{t('common.marketSource')}</th>
              <th className={quoteStyles.secondary}>{t('common.marketUpdated')}</th>
              <th>{t('common.status')}</th>
              <th className={styles.colAction}>{t('common.action')}</th>
            </tr>
          </thead>
          <tbody>
            {filteredMarkets.map((market, index) => {
              const showHeading =
                groupHeadings &&
                (index === 0 || filteredMarkets[index - 1].group !== market.group);
              const quote = quotes?.[market.symbol];
              const selected = selectedSymbol === market.symbol;
              const rowClass = market.tradable ? styles.liveRow : styles.row;
              return (
                <Fragment key={market.id}>
                  {showHeading && (
                    <tr className={styles.groupRow}>
                      <td colSpan={9}>{t(GROUP_LABEL[market.group] ?? 'markets.groupCrypto')}</td>
                    </tr>
                  )}
                  <tr
                    className={[rowClass, selected ? styles.selected : ''].filter(Boolean).join(' ')}
                  >
                    <td>
                      <span className={styles.symbol}>{market.symbol}</span>
                      {market.tradable ? <span className={styles.primaryTag}>{t('status.live')}</span> : null}
                    </td>
                    <td className={quoteStyles.secondary}>{market.name}</td>
                    <PriceCell quote={quote} loading={loading} className={styles.numeric} />
                    <Change24hCell quote={quote} loading={loading} />
                    <Volume24hCell quote={quote} loading={loading} className={quoteStyles.secondary} />
                    <SourceCell quote={quote} className={quoteStyles.secondary} />
                    <UpdatedCell quote={quote} loading={loading} className={quoteStyles.secondary} />
                    <MarketStatusCell
                      // BTC spot shares BTCUSDT with BTC-PERP but remains read-only.
                      // It is the only spot row shown as currently trading.
                      tradable={market.tradable || market.symbol === 'BTC'}
                      loading={loading}
                    />
                    <td className={styles.colAction}>
                      {market.tradable ? (
                        <Link to="/trade" className={styles.action}>
                          {market.symbol === 'BTC-PERP' ? t('common.tradeNow') : t('common.trade')}
                        </Link>
                      ) : onSelect && (!selectable || selectable(market)) ? (
                        <button type="button" className={styles.action} onClick={() => onSelect(market)}>
                          {t('common.viewChart')}
                        </button>
                      ) : (
                        <span className={styles.muted}>{t('status.wait')}</span>
                      )}
                    </td>
                  </tr>
                </Fragment>
              );
            })}
            {filteredMarkets.length === 0 && (
              <tr>
                <td className={styles.empty} colSpan={9}>
                  {t('common.searchEmpty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
