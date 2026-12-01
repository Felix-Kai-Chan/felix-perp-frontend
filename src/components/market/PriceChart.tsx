import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  CrosshairMode,
  HistogramSeries,
  createChart,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';

import { useI18n } from '../../i18n';
import { useMarketCandles } from '../../hooks/useMarketCandles';
import type { Candle } from '../../services/marketApi';
import { trimDecimal } from '../../services/quoteFormat';
import styles from './priceChart.module.css';

const CRYPTO_INTERVALS = ['1m', '5m', '15m', '1h', '4h', '1d'];
/** Alpaca does not serve a 4h timeframe; stocks therefore omit it instead of faking it. */
const STOCK_INTERVALS = ['1m', '5m', '15m', '1h', '1d'];

interface ChartPalette {
  text: string;
  grid: string;
  border: string;
  up: string;
  down: string;
  upVolume: string;
  downVolume: string;
}

/** lightweight-charts paints to canvas, so colours must be concrete values. */
const PALETTES: Record<'light' | 'dark' | 'navy', ChartPalette> = {
  light: {
    text: '#8a919d',
    grid: 'rgba(17, 24, 39, 0.06)',
    border: 'rgba(17, 24, 39, 0.12)',
    up: '#0a9e6c',
    down: '#d92d3a',
    upVolume: 'rgba(10, 158, 108, 0.35)',
    downVolume: 'rgba(217, 45, 58, 0.35)',
  },
  dark: {
    text: '#9aa1ad',
    grid: 'rgba(148, 163, 184, 0.12)',
    border: 'rgba(148, 163, 184, 0.25)',
    up: '#16c784',
    down: '#ea3943',
    upVolume: 'rgba(22, 199, 132, 0.4)',
    downVolume: 'rgba(234, 57, 67, 0.4)',
  },
  // Deep-blue public pages: fluorescent/neon candles on a deep-blue canvas.
  navy: {
    text: '#9fb0cc',
    grid: 'rgba(86, 116, 255, 0.10)',
    border: 'rgba(86, 116, 255, 0.28)',
    up: '#22e0a1',        // fluorescent green
    down: '#ff3f7f',      // fluorescent pink-red
    upVolume: 'rgba(34, 224, 161, 0.38)',
    downVolume: 'rgba(255, 63, 127, 0.38)',
  },
};

export interface PriceChartProps {
  /** Market symbol as shown in the UI, e.g. BTC-PERP / ETH / AAPL. */
  symbol: string;
  /** 'crypto' or 'stocks'; the index group has no licensed data source. */
  marketType: 'crypto' | 'stocks';
  limit?: number;
  title?: string;
  /** Official site uses light; the trading terminal uses dark; deep-blue public pages use navy. */
  theme?: 'light' | 'dark' | 'navy';
}

function toSeconds(ms: number): UTCTimestamp {
  return Math.floor(ms / 1000) as UTCTimestamp;
}

function toCandleData(rows: Candle[]): CandlestickData[] {
  return rows
    .filter((row) => row.t > 0)
    .map((row) => ({
      time: toSeconds(row.t),
      open: Number(row.o),
      high: Number(row.h),
      low: Number(row.l),
      close: Number(row.c),
    }));
}

function toVolumeData(rows: Candle[], palette: ChartPalette): HistogramData[] {
  return rows
    .filter((row) => row.t > 0)
    .map((row) => ({
      time: toSeconds(row.t),
      value: Number(row.v),
      color: Number(row.c) >= Number(row.o) ? palette.upVolume : palette.downVolume,
    }));
}

export function PriceChart({ symbol, marketType, limit = 200, title, theme = 'light' }: PriceChartProps) {
  const { t } = useI18n();
  const intervals = marketType === 'stocks' ? STOCK_INTERVALS : CRYPTO_INTERVALS;
  const [activeInterval, setActiveInterval] = useState('1h');
  const { data, loading, error, empty, reload } = useMarketCandles(symbol, activeInterval, limit);

  // 软刷新：重新拉取历史数据，并把图表标记为需重绘（setData + fitContent），
  // 只刷新 K 线面板，不刷新整页、不断开 WS。
  const handleRefresh = useCallback(() => {
    appliedKeyRef.current = null;
    reload();
  }, [reload]);
  const palette = PALETTES[theme];

  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  // Incremental-render bookkeeping: which dataset is loaded and the newest time
  // already painted, so polls can update() instead of re-setting all history.
  const appliedKeyRef = useRef<string | null>(null);
  const lastTimeRef = useRef<number | null>(null);
  const firstTimeRef = useRef<number | null>(null);
  const appendedRef = useRef(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return undefined;
    }

    const chart = createChart(container, {
      width: Math.max(1, container.clientWidth),
      height: Math.max(1, container.clientHeight),
      autoSize: false,
      layout: {
        background: { color: theme === 'navy' ? '#0a0e22' : 'transparent' },
        textColor: palette.text,
      },
      grid: {
        vertLines: { color: palette.grid },
        horzLines: { color: palette.grid },
      },
      rightPriceScale: { borderColor: palette.border, minimumWidth: 64, entireTextOnly: true },
      timeScale: { borderColor: palette.border, timeVisible: true },
      crosshair: { mode: CrosshairMode.Normal },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: palette.up,
      downColor: palette.down,
      borderVisible: false,
      wickUpColor: palette.up,
      wickDownColor: palette.down,
      priceFormat: { type: 'price', precision: 4, minMove: 0.0001 },
    });
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    // Fresh series: the next data pass must set the full history once.
    appliedKeyRef.current = null;
    lastTimeRef.current = null;
    firstTimeRef.current = null;
    appendedRef.current = 0;

    // 容器尺寸变化时同步给 chart，避免 autoSize 只在首次生效后出现比例错乱。
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        chart.applyOptions({ width: Math.floor(width), height: Math.floor(height) });
      }
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      chartRef.current = null;
      chart.remove();
    };
  }, [palette]);

  const candles = useMemo(() => data?.candles ?? [], [data]);

  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!candleSeries || !volumeSeries) {
      return;
    }
    // A poll that returns nothing (or failed) must not wipe the existing chart.
    if (candles.length === 0) {
      return;
    }

    const candleData = toCandleData(candles);
    const volumeData = toVolumeData(candles, palette);
    if (candleData.length === 0) {
      return;
    }

    const key = `${symbol}|${activeInterval}|${limit}`;
    const keyChanged = appliedKeyRef.current !== key;
    const needsReset = keyChanged || lastTimeRef.current === null;
    // Periodically resync to trim the window so long runs do not grow unbounded.
    const needsTrim = !needsReset && appendedRef.current >= 100;

    if (needsReset || needsTrim) {
      candleSeries.setData(candleData);
      volumeSeries.setData(volumeData);
      if (needsReset) {
        // fitContent 让全部 K 线在可视区间内完整展示，避免只能看到一小部分。
        chartRef.current?.timeScale().fitContent();
      }
      appliedKeyRef.current = key;
      lastTimeRef.current = candleData[candleData.length - 1].time as number;
      firstTimeRef.current = candleData[0].time as number;
      appendedRef.current = 0;
      return;
    }

    // 若本次数据的起点变了（典型：WS 实时 K 线先到只画了 1 根，REST 历史稍后合并回来，
    // 或窗口整体滑动），说明不是纯尾部增量，必须整体重绘一次，
    // 否则"开头变长"的那部分历史永远不会被画出来，画面会停留在 1~2 根。
    if (candleData[0].time !== firstTimeRef.current) {
      candleSeries.setData(candleData);
      volumeSeries.setData(volumeData);
      chartRef.current?.timeScale().fitContent();
      appliedKeyRef.current = key;
      firstTimeRef.current = candleData[0].time as number;
      lastTimeRef.current = candleData[candleData.length - 1].time as number;
      appendedRef.current = 0;
      return;
    }

    // Same dataset: refresh the in-progress candle and append newly formed bars.
    const lastTime = lastTimeRef.current as number;
    let startIndex = -1;
    for (let i = 0; i < candleData.length; i += 1) {
      if ((candleData[i].time as number) >= lastTime) {
        startIndex = i;
        break;
      }
    }
    if (startIndex === -1) {
      // The server window moved past our series (long gap): resync full history.
      candleSeries.setData(candleData);
      volumeSeries.setData(volumeData);
      appliedKeyRef.current = key;
      firstTimeRef.current = candleData[0].time as number;
      lastTimeRef.current = candleData[candleData.length - 1].time as number;
      appendedRef.current = 0;
      return;
    }

    let appended = 0;
    for (let i = startIndex; i < candleData.length; i += 1) {
      candleSeries.update(candleData[i]);
      volumeSeries.update(volumeData[i]);
      if ((candleData[i].time as number) > lastTime) {
        appended += 1;
      }
    }
    lastTimeRef.current = candleData[candleData.length - 1].time as number;
    appendedRef.current += appended;
  }, [candles, palette, symbol, activeInterval, limit]);

  const hasCandles = candles.length > 0;
  // Only block the chart when there is nothing to show. A failed poll keeps the
  // last good candles visible and just surfaces a subtle "delayed" note.
  const showOverlay = !hasCandles && (loading || Boolean(error) || empty);
  const source = data?.source ?? '';
  const delay = data?.delay_seconds ?? 0;
  const lastClose = candles.length > 0 ? trimDecimal(candles[candles.length - 1].c) : '';

  return (
    <div className={styles.chart}>
      <div className={styles.header}>
        <h3 className={styles.title}>{title ?? `${symbol} · ${t('common.viewChart')}`}</h3>
        <div className={styles.intervals} role="group" aria-label={t('common.chartInterval')}>
          {intervals.map((option) => (
            <button
              key={option}
              type="button"
              className={`${styles.intervalButton} ${option === activeInterval ? styles.intervalActive : ''}`}
              onClick={() => setActiveInterval(option)}
              aria-pressed={option === activeInterval}
            >
              {option}
            </button>
          ))}
        </div>
        <button type="button" className={styles.refresh} onClick={handleRefresh} aria-label={t('common.chartRefresh')}>
          ↻
        </button>
      </div>

      <div className={styles.canvas} ref={containerRef}>
        {showOverlay && (
          <div className={styles.overlay}>
            {loading ? <span>{t('common.chartLoading')}</span> : null}
            {!loading && error ? (
              <>
                <span>{t('common.candlesUnavailable')}</span>
                <span className={styles.meta}>{error}</span>
                <button type="button" className={styles.retry} onClick={reload}>
                  {t('common.chartRetry')}
                </button>
              </>
            ) : null}
            {!loading && !error && empty ? <span>{t('common.noCandles')}</span> : null}
          </div>
        )}
      </div>

      <div className={styles.meta}>
        <span>
          {t('common.marketSource')}: {source || '—'}
        </span>
        <span>
          {t('common.chartInterval')}: {activeInterval}
        </span>
        <span>
          {t('common.quoteDelay')} {delay}s
        </span>
        {error && hasCandles ? (
          <span title={error}>{t('common.quoteStale')}</span>
        ) : null}
        {lastClose ? (
          <span>
            {t('common.lastPrice')}: {lastClose}
          </span>
        ) : null}
      </div>
    </div>
  );
}
