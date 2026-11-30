import { memo, useCallback, useEffect, useRef, useState } from 'react'
import type { IChartApi, ISeriesApi, SeriesType, Time } from 'lightweight-charts'
import { isInPlotX, plotRightX } from '@easy-candle/easychart-core/chart/drawingPlotBounds'
import { logicalToUnixTime, logicalToX, unixTimeToLogical } from '@easy-candle/easychart-core/chart/drawingTimeScale'
import { readOverlayViewport, sameOverlayViewport } from '@easy-candle/easychart-core/chart/overlayViewport'
import { ViewportBumpPrimitive } from '@easy-candle/easychart-core/chart/viewportBumpPrimitive'
import { sessionMarksInRange, type SessionMark } from '@easy-candle/easychart-core/tradingSessions'
import { useChartSettings, useSessionIndicator } from '../index'
import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import { DEFAULT_TIMEFRAME, TIMEFRAMES } from '@easy-candle/easychart-core/timeframes'

/** Labels stay in a short band at the top. The dotted line starts just under them. */
const LABEL_BASELINE = 26
const LINE_TOP = 32

type SessionIndicatorOverlayProps = {
  chart: IChartApi
  series: ISeriesApi<SeriesType>
  paneCandles: Candle[]
  paneTimeframe: string
}

function visibleUnixBounds(
  chart: IChartApi,
  candles: Candle[],
  intervalSeconds: number
): { fromUnix: number; toUnix: number } | null {
  const logical = chart.timeScale().getVisibleLogicalRange()
  if (logical) {
    const from = logicalToUnixTime(Number(logical.from), candles, intervalSeconds)
    const to = logicalToUnixTime(Number(logical.to), candles, intervalSeconds)
    if (from != null && to != null) {
      return from <= to ? { fromUnix: from, toUnix: to } : { fromUnix: to, toUnix: from }
    }
  }

  const first = candles[0]
  const last = candles[candles.length - 1]
  if (!first || !last) return null
  return first.time <= last.time
    ? { fromUnix: first.time, toUnix: last.time }
    : { fromUnix: last.time, toUnix: first.time }
}

export default memo(function SessionIndicatorOverlay({
  chart,
  series,
  paneCandles,
  paneTimeframe
}: SessionIndicatorOverlayProps) {
  const [, setVersion] = useState(0)
  const paneCandlesRef = useRef(paneCandles)
  paneCandlesRef.current = paneCandles
  const viewportRef = useRef<ReturnType<typeof readOverlayViewport> | null>(null)
  const settings = useSessionIndicator((state) => state.settings)
  const chartTimezone = useChartSettings((state) => state.timezone)
  const intervalSeconds =
    TIMEFRAMES[paneTimeframe || '']?.seconds ?? TIMEFRAMES[DEFAULT_TIMEFRAME].seconds

  const bump = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    if (!chart || !series) return undefined

    // Coalesce LWC paints into at most one overlay reconcile per frame, and skip
    // when only the crosshair moved (plot size + visible ranges unchanged).
    let raf = 0
    const scheduleBump = (): void => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const next = readOverlayViewport(chart)
        if (sameOverlayViewport(viewportRef.current, next)) return
        viewportRef.current = next
        bump()
      })
    }

    const primitive = new ViewportBumpPrimitive(scheduleBump)
    series.attachPrimitive(primitive)
    const ro = new ResizeObserver(scheduleBump)
    const el = chart.chartElement()
    if (el) ro.observe(el)

    return () => {
      cancelAnimationFrame(raf)
      series.detachPrimitive(primitive)
      ro.disconnect()
    }
  }, [chart, series, bump])

  function timeToX(time: number): number | null {
    const candles = paneCandlesRef.current
    const exact = chart.timeScale().timeToCoordinate(time as Time)
    if (exact != null) return exact
    const logical = unixTimeToLogical(time, candles, intervalSeconds)
    if (logical == null) return null
    return logicalToX(chart, logical)
  }

  const width = chart.chartElement()?.clientWidth ?? 0
  const height = chart.chartElement()?.clientHeight ?? 0
  const paneHeight = chart.panes()[0]?.getHTMLElement()?.clientHeight ?? height
  const priceScaleW = chart.priceScale('right').width() ?? 56
  const plotRight = plotRightX(width, priceScaleW, chart.timeScale().width() ?? 0)
  const bounds = visibleUnixBounds(chart, paneCandlesRef.current, intervalSeconds)
  const marks = bounds
    ? sessionMarksInRange(bounds.fromUnix, bounds.toUnix, settings, chartTimezone)
    : []

  if (marks.length === 0 || plotRight <= 0) return null

  return (
    <svg
      className="pointer-events-none absolute left-0 top-0 z-[2] h-full overflow-hidden"
      width={plotRight}
      height={height || '100%'}
      style={{ width: plotRight }}
      fill="none"
      aria-hidden
    >
      {marks.map((mark) => (
        <SessionMarkShape
          key={mark.id}
          mark={mark}
          x={timeToX(mark.time)}
          plotRight={plotRight}
          plotBottom={paneHeight}
        />
      ))}
    </svg>
  )
})

function SessionMarkShape({
  mark,
  x,
  plotRight,
  plotBottom
}: {
  mark: SessionMark
  x: number | null
  plotRight: number
  plotBottom: number
}) {
  if (x == null || !isInPlotX(x, plotRight) || plotBottom <= LINE_TOP) return null
  return (
    <g>
      <line
        x1={x}
        y1={LINE_TOP}
        x2={x}
        y2={plotBottom}
        stroke={mark.color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeDasharray="0 5"
      />
      <text
        x={x}
        y={LABEL_BASELINE}
        fill={mark.color}
        fontSize={10}
        fontWeight={600}
        textAnchor="middle"
      >
        {mark.label}
      </text>
    </g>
  )
}
