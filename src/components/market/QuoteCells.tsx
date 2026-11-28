import { useI18n } from '../../i18n';
import type { MarketQuote } from '../../services/marketApi';
import {
  changeDirection,
  formatCompactVolume,
  formatSignedPercent,
  formatTimestamp,
  isQuoteUsable,
  trimDecimal,
} from '../../services/quoteFormat';
import styles from './quoteCells.module.css';

const PLACEHOLDER = '—';

interface CellProps {
  quote?: MarketQuote;
  loading?: boolean;
  className?: string;
}

function unavailableLabel(t: (key: string) => string, quote?: MarketQuote, loading?: boolean): string {
  if (loading) {
    return t('common.loadingQuotes');
  }
  if (quote?.configured === false) {
    return t('common.quoteNotConfigured');
  }
  return t('common.quoteUnavailable');
}

function cellClass(base: string, extra?: string): string {
  return extra ? `${base} ${extra}` : base;
}

export function PriceCell({ quote, loading, className }: CellProps) {
  const { t } = useI18n();
  if (!isQuoteUsable(quote)) {
    return <td className={cellClass(styles.unavailable, className)}>{unavailableLabel(t, quote, loading)}</td>;
  }
  return (
    <td className={className}>
      <span className={styles.price}>{trimDecimal(quote?.price)}</span>
      {quote?.quote_ccy ? <span className={styles.meta}>{quote.quote_ccy}</span> : null}
    </td>
  );
}

export function Change24hCell({ quote, loading, className }: CellProps) {
  const { t } = useI18n();
  if (!isQuoteUsable(quote)) {
    return (
      <td className={cellClass(styles.unavailable, className)}>
        {loading ? t('common.loadingQuotes') : PLACEHOLDER}
      </td>
    );
  }
  const direction = changeDirection(quote?.change_24h_pct);
  const colorClass = direction === 'up' ? styles.up : direction === 'down' ? styles.down : styles.flat;
  return (
    <td className={className}>
      <span className={`${styles.change} ${colorClass}`}>{formatSignedPercent(quote?.change_24h_pct)}</span>
    </td>
  );
}

export function Volume24hCell({ quote, loading, className }: CellProps) {
  const { t } = useI18n();
  if (!isQuoteUsable(quote) || !quote?.volume_24h) {
    return (
      <td className={cellClass(styles.unavailable, className)}>
        {loading ? t('common.loadingQuotes') : PLACEHOLDER}
      </td>
    );
  }
  return (
    <td className={className}>
      <span className={styles.volume}>
        {formatCompactVolume(quote.volume_24h)} {quote.quote_ccy}
      </span>
    </td>
  );
}

export function SourceCell({ quote, className }: CellProps) {
  if (!quote?.source) {
    return <td className={cellClass(styles.unavailable, className)}>{PLACEHOLDER}</td>;
  }
  return (
    <td className={className}>
      <span>{quote.source}</span>
      {quote.coverage ? <span className={styles.meta}>{quote.coverage}</span> : null}
    </td>
  );
}

export function UpdatedCell({ quote, loading, className }: CellProps) {
  const { t } = useI18n();
  if (loading) {
    return <td className={cellClass(styles.meta, className)}>{t('common.loadingQuotes')}</td>;
  }
  if (!quote || !quote.updated_at) {
    return <td className={cellClass(styles.unavailable, className)}>{PLACEHOLDER}</td>;
  }
  const closed = quote.market_status === 'closed';
  return (
    <td className={className}>
      <span>{formatTimestamp(quote.updated_at)}</span>
      <span className={`${styles.meta} ${quote.stale ? styles.stale : ''}`}>
        {closed
          ? t('common.marketClosed')
          : quote.stale
            ? t('common.quoteStale')
            : `${t('common.quoteDelay')} ${quote.delay_seconds ?? 0}s`}
      </span>
    </td>
  );
}

/** Read-only market badge: BTC-PERP is the only tradable market. */
export function MarketStatusCell({
  tradable,
  loading,
  className,
}: {
  tradable: boolean;
  loading?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <td className={className}>
      {loading ? t('common.loadingQuotes') : tradable ? (
        <span className={styles.tradingStatus}>{t('status.trading')}</span>
      ) : t('status.wait')}
    </td>
  );
}
