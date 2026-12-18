import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type {
  BarData,
  IChartApi,
  ISeriesApi,
  MouseEventParams,
  SeriesDataItemTypeMap,
  SeriesType,
  Time
} from 'lightweight-charts'
import { formatSessionCandleTime } from '@easy-candle/easychart-core/chartTimezone'
import { isLineData, sameBar, type LegendBar } from './ohlcLegendBar'
import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import { formatAssetPrice } from '@easy-candle/easychart-core/pricePrecision'
import type { ChartTheme } from '@easy-candle/easychart-core/palettes'
import { useChartSettings } from '../EasyChartProvider'
import { HIDDEN_PRICE_TEXT } from './chartAppearance'

const UP_COLOR = '#22c55e'
const DOWN_COLOR = '#ef4444'

// Inline so the legend renders the same without the host's Tailwind.
const BASE_BAR_STYLE: CSSProperties = {
  display: 'flex',
  // Wraps inside the legend box (which ends before the price scale) instead of running over it.
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: 10,
  rowGap: 0,
  padding: '4px 10px',
  borderRadius: 4,
  backdropFilter: 'blur(4px)',
  fontSize: 11,
  lineHeight: '16px',
  fontWeight: 500,
  fontVariantNumeric: 'tabular-nums',
  userSelect: 'none'
}
// zinc-950/80 background and zinc-800/80 border, per theme.
const BAR_STYLES: Record<ChartTheme, CSSProperties> = {
  dark: { ...BASE_BAR_STYLE, border: '1px solid rgba(39, 39, 42, 0.8)', background: 'rgba(9, 9, 11, 0.8)' },
  light: { ...BASE_BAR_STYLE, border: '1px solid rgba(228, 228, 231, 0.8)', background: 'rgba(250, 250, 250, 0.8)' }
}
const ITEM_STYLE: CSSProperties = { display: 'flex', alignItems: 'center', gap: 4 }
const LABEL_STYLE: CSSProperties = { color: '#71717a' }

function toBar(candle: Candle): BarData<Time> {
  return {
    time: candle.time as Time,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close
  }
}

function ohlcFrom(bar: BarData<Time>): Pick<BarData<Time>, 'open' | 'high' | 'low' | 'close'> {
  return { open: bar.open, high: bar.high, low: bar.low, close: bar.close }
}

function sameLastBarOhlc(a: Candle[], b: Candle[]): boolean {
  const la = a[a.length - 1]
  const lb = b[b.length - 1]
  if (la === lb) return true
  if (!la || !lb) return false
  return (
    la.time === lb.time &&
    la.open === lb.open &&
    la.high === lb.high &&
    la.low === lb.low &&
    la.close === lb.close
  )
}

type OhlcLegendProps = {
  chart: IChartApi
  series: ISeriesApi<SeriesType>
  /** Series bars on this pane — used to default to the latest candle. */
  candles: Candle[]
  pricePrecision: number
  theme: ChartTheme
  /** Show a placeholder instead of the prices (EasyChart `hidePriceValues`). */
  hideValues?: boolean
}

function ohlcLegendPropsEqual(prev: OhlcLegendProps, next: OhlcLegendProps): boolean {
  return (
    prev.chart === next.chart &&
    prev.series === next.series &&
    prev.pricePrecision === next.pricePrecision &&
    prev.theme === next.theme &&
    prev.hideValues === next.hideValues &&
    sameLastBarOhlc(prev.candles, next.candles)
  )
}

export default memo(function OhlcLegend({
  chart,
  series,
  candles,
  pricePrecision,
  theme,
  hideValues = false
}: OhlcLegendProps): ReactNode {
  const price = (value: number): string =>
    hideValues ? HIDDEN_PRICE_TEXT : formatAssetPrice(value, pricePrecision)
  const timezone = useChartSettings((s) => s.timezone)
  const [bar, setBar] = useState<LegendBar | null>(null)
  const pinnedTimeRef = useRef<number | null>(null)
  const candlesRef = useRef(candles)
  candlesRef.current = candles

  const last = candles[candles.length - 1]
  const lastTime = last?.time
  const lastOpen = last?.open
  const lastHigh = last?.high
  const lastLow = last?.low
  const lastClose = last?.close

  useEffect(() => {
    const handler = (param: MouseEventParams<Time>): void => {
      const next = param.seriesData.get(series) as
        SeriesDataItemTypeMap<Time>[SeriesType] | undefined
      if (next) {
        pinnedTimeRef.current = next.time as number
        setBar((prev) => (sameBar(prev, next as LegendBar) ? prev : (next as LegendBar)))
      }
    }
    chart.subscribeCrosshairMove(handler)
    return () => {
      chart.unsubscribeCrosshairMove(handler)
    }
  }, [chart, series])

  useEffect(() => {
    const candles = candlesRef.current
    const last = candles[candles.length - 1]
    if (!last) return

    const pinned = pinnedTimeRef.current
    if (pinned != null && pinned !== last.time) {
      const pinnedCandle = candles.find((c) => c.time === pinned)
      if (pinnedCandle) {
        const next = toBar(pinnedCandle)
        setBar((prev) => (sameBar(prev, next) ? prev : next))
        return
      }
      pinnedTimeRef.current = null
    }

    const next = toBar(last)
    setBar((prev) => (sameBar(prev, next) ? prev : next))
  }, [lastTime, lastOpen, lastHigh, lastLow, lastClose])

  if (!bar) return null

  const line = isLineData(bar)
  const time = typeof bar.time === 'number' ? bar.time : Number(bar.time)

  return (
    <div style={BAR_STYLES[theme]}>
      <span style={LABEL_STYLE}>{formatSessionCandleTime(time, timezone)}</span>
      {line ? (
        <span style={ITEM_STYLE}>
          <span style={LABEL_STYLE}>Price</span>
          <span style={{ color: UP_COLOR }}>{price(bar.value)}</span>
        </span>
      ) : (
        (() => {
          const ohlc = ohlcFrom(bar)
          const up = ohlc.close >= ohlc.open
          const color = up ? UP_COLOR : DOWN_COLOR
          return (
            <>
              <span style={ITEM_STYLE}>
                <span style={LABEL_STYLE}>O</span>
                <span style={{ color }}>{price(ohlc.open)}</span>
              </span>
              <span style={ITEM_STYLE}>
                <span style={LABEL_STYLE}>H</span>
                <span style={{ color }}>{price(ohlc.high)}</span>
              </span>
              <span style={ITEM_STYLE}>
                <span style={LABEL_STYLE}>L</span>
                <span style={{ color }}>{price(ohlc.low)}</span>
              </span>
              <span style={ITEM_STYLE}>
                <span style={LABEL_STYLE}>C</span>
                <span style={{ color }}>{price(ohlc.close)}</span>
              </span>
            </>
          )
        })()
      )}
    </div>
  )
}, ohlcLegendPropsEqual)
