import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject
} from 'react'
import {
  CrosshairMode,
  type IChartApi,
  type ISeriesApi,
  type SeriesType,
  type Time
} from 'lightweight-charts'
import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import { readOverlayViewport, sameOverlayViewport } from '@easy-candle/easychart-core/chart/overlayViewport'
import { ViewportBumpPrimitive } from '@easy-candle/easychart-core/chart/viewportBumpPrimitive'
import { logicalToX, unixTimeToLogical, xToUnixTime } from '@easy-candle/easychart-core/chart/drawingTimeScale'
import { plotRightX } from '@easy-candle/easychart-core/chart/drawingPlotBounds'
import type { ChartTheme } from '@easy-candle/easychart-core/palettes'
import { DEFAULT_PRICE_PRECISION } from '@easy-candle/easychart-core/pricePrecision'
import { DEFAULT_TIMEFRAME, TIMEFRAMES } from '@easy-candle/easychart-core/timeframes'
import { useEasyChartStores } from '../EasyChartProvider'

export type Point = { x: number; y: number }

export type PlotSize = {
  /** Full chart element size, including the price scale. */
  width: number
  height: number
  /** Right edge of the candle plot (left of the price scale). */
  plotRight: number
  /** Bottom edge of the main pane. */
  plotBottom: number
}

export type ChartCoords = {
  /**
   * `clampFuture` (default true) pins times past the last bar onto the last bar.
   * Pass `false` to extrapolate into the empty right margin.
   */
  timeToX(time: number, opts?: { clampFuture?: boolean }): number | null
  priceToY(price: number): number | null
  yToPrice(y: number): number | null
  xToTime(x: number): number | null
  /** `timeToX` without clamping plus `priceToY`. */
  toXY(time: number, price: number): Point | null
  /** Client (viewport) coordinates to chart-element coordinates. */
  clientToLocal(clientX: number, clientY: number): Point | null
  plotSize(): PlotSize
  visiblePriceRange(): { from: number; to: number } | null
  lastCandleAtOrBefore(time: number): Candle | null
  /** Moves the native crosshair (and its axis labels) to an overlay point. */
  syncCrosshair(x: number, y: number): void
}

export type ChartLayerContextValue = {
  chart: IChartApi
  series: ISeriesApi<SeriesType>
  theme: ChartTheme
  pricePrecision: number
  intervalSeconds: number
  candlesRef: RefObject<Candle[]>
  currentCandleRef: RefObject<Candle | null>
  /** Bumps when the visible viewport changes; layers re-render on it. */
  version: number
  coords: ChartCoords
  /** Layers report whether they have anything to draw, so idle charts skip redraws. */
  registerContent(hasContent: () => boolean): () => void
  /** While any layer is placing, the native crosshair lines hide and the overlay draws its own. */
  setPlacing(key: string, active: boolean): void
}

const ChartLayerContext = createContext<ChartLayerContextValue | null>(null)
const ChartDataVersionContext = createContext(0)

/**
 * Bumps whenever the pane's bars or playhead change. Layers that compute from the
 * data (not just the viewport) read it to re-render on new ticks.
 */
export function useChartDataVersion(): number {
  return useContext(ChartDataVersionContext)
}

export function useChartLayer(): ChartLayerContextValue {
  const ctx = useContext(ChartLayerContext)
  if (!ctx) throw new Error('useChartLayer must be used inside <ChartLayers>')
  return ctx
}

/** Keeps viewport redraws running while `hasContent()` is true. */
export function useLayerContent(hasContent: () => boolean): void {
  const { registerContent } = useChartLayer()
  const ref = useRef(hasContent)
  ref.current = hasContent
  useEffect(() => registerContent(() => ref.current()), [registerContent])
}

/** Hides the native crosshair lines (labels stay) while `active`. */
export function usePlacementCrosshair(key: string, active: boolean): void {
  const { setPlacing } = useChartLayer()
  useEffect(() => {
    if (!active) return undefined
    setPlacing(key, true)
    return () => setPlacing(key, false)
  }, [key, active, setPlacing])
}

const EMPTY_CANDLES: Candle[] = []

/** Pixel conversions for one chart and series. */
export function createChartCoords(
  chart: IChartApi,
  series: ISeriesApi<SeriesType>,
  candlesRef: RefObject<Candle[]>,
  intervalSeconds: number
): ChartCoords {
  const candles = (): Candle[] => candlesRef.current ?? EMPTY_CANDLES

  function timeToX(time: number, opts?: { clampFuture?: boolean }): number | null {
    const bars = candles()
    const last = bars[bars.length - 1]
    const pastLast = Boolean(last && time > last.time)
    const clampFuture = opts?.clampFuture !== false && pastLast
    if (!pastLast) {
      const exact = chart.timeScale().timeToCoordinate(time as Time)
      if (exact != null) return exact
    } else if (clampFuture && last) {
      const endX = chart.timeScale().timeToCoordinate(last.time as Time)
      if (endX != null) return endX
    }
    // Keep the real timestamp. Flooring onto the pane's candle open shifts a
    // 15m point to the left edge of a 1h bar, and onto the wrong bar entirely
    // when 4h/1d candles use the NY-close grid.
    const logical = unixTimeToLogical(time, bars, intervalSeconds)
    if (logical == null) return null
    return logicalToX(chart, logical)
  }

  function priceToY(price: number): number | null {
    return series.priceToCoordinate(price) ?? null
  }

  function yToPrice(y: number): number | null {
    const price = series.coordinateToPrice(y)
    return price != null && Number.isFinite(price) ? price : null
  }

  function xToTime(x: number): number | null {
    return xToUnixTime(chart, x, candles(), intervalSeconds)
  }

  function plotSize(): PlotSize {
    const el = chart.chartElement()
    const width = el?.clientWidth ?? 0
    const height = el?.clientHeight ?? 0
    const paneHeight = chart.panes()[0]?.getHTMLElement()?.clientHeight ?? height
    return {
      width,
      height,
      plotRight: plotRightX(width, chart.priceScale('right').width(), chart.timeScale().width()),
      plotBottom: paneHeight > 0 ? paneHeight : height
    }
  }

  return {
    timeToX,
    priceToY,
    yToPrice,
    xToTime,
    toXY(time, price) {
      const x = timeToX(time, { clampFuture: false })
      const y = priceToY(price)
      return x == null || y == null ? null : { x, y }
    },
    clientToLocal(clientX, clientY) {
      const el = chart.chartElement()
      if (!el) return null
      const rect = el.getBoundingClientRect()
      return { x: clientX - rect.left, y: clientY - rect.top }
    },
    plotSize,
    visiblePriceRange() {
      const range = chart.priceScale('right').getVisibleRange()
      if (!range || !(range.to > range.from)) return null
      return range
    },
    lastCandleAtOrBefore(time) {
      const bars = candles()
      if (bars.length === 0) return null
      const logical = unixTimeToLogical(time, bars, intervalSeconds)
      if (logical == null) return null
      const idx = Math.min(Math.max(0, Math.floor(logical)), bars.length - 1)
      const candle = bars[idx]
      if (!candle || candle.time > time) return null
      return candle
    },
    syncCrosshair(x, y) {
      const price = yToPrice(y)
      if (price == null) return
      const bars = candles()
      const time =
        chart.timeScale().coordinateToTime(x) ??
        xToUnixTime(chart, x, bars, intervalSeconds) ??
        bars[bars.length - 1]?.time
      if (time == null) return
      chart.setCrosshairPosition(price, time as Time, series)
    }
  }
}

export type ChartLayersProps = {
  chart: IChartApi | null
  series: ISeriesApi<SeriesType> | null
  theme: ChartTheme
  /** Pane timeframe, used to map shared times onto this pane's bars. */
  timeframe?: string
  /** Series bars on this pane, used to place times in empty chart space. */
  candles?: Candle[]
  /** This pane's playhead candle. Defaults to the last bar. */
  currentCandle?: Candle | null
  pricePrecision?: number
  children?: ReactNode
}

/** Hosts overlay layers synced to the chart's pan, zoom and resize. */
export function ChartLayers({
  chart,
  series,
  theme,
  timeframe,
  candles = EMPTY_CANDLES,
  currentCandle = null,
  pricePrecision = DEFAULT_PRICE_PRECISION,
  children
}: ChartLayersProps): ReactNode {
  const stores = useEasyChartStores()
  const candlesRef = useRef(candles)
  const currentCandleRef = useRef(currentCandle)
  candlesRef.current = candles
  currentCandleRef.current = currentCandle
  const dataSeqRef = useRef(0)
  const dataVersion = useMemo(() => {
    dataSeqRef.current += 1
    return dataSeqRef.current
  }, [candles, currentCandle])

  const intervalSeconds =
    TIMEFRAMES[timeframe || '']?.seconds ?? TIMEFRAMES[DEFAULT_TIMEFRAME].seconds

  const [version, setVersion] = useState(0)
  const contentRef = useRef(new Set<() => boolean>())
  const registerContent = useCallback((hasContent: () => boolean) => {
    contentRef.current.add(hasContent)
    return () => {
      contentRef.current.delete(hasContent)
    }
  }, [])

  const [placingKeys, setPlacingKeys] = useState<ReadonlySet<string>>(() => new Set())
  const setPlacing = useCallback((key: string, active: boolean) => {
    setPlacingKeys((prev) => {
      if (prev.has(key) === active) return prev
      const next = new Set(prev)
      if (active) next.add(key)
      else next.delete(key)
      return next
    })
  }, [])
  const placing = placingKeys.size > 0

  useEffect(() => {
    if (!chart || !series) return undefined
    const viewportRef: { current: ReturnType<typeof readOverlayViewport> | null } = {
      current: null
    }
    // Coalesce chart paints into at most one layer reconcile per frame, and skip
    // when only the crosshair moved (plot size + visible ranges unchanged).
    let raf = 0
    const scheduleBump = (): void => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const checks = contentRef.current
        if (checks.size > 0 && ![...checks].some((hasContent) => hasContent())) return
        const next = readOverlayViewport(chart)
        if (sameOverlayViewport(viewportRef.current, next)) return
        viewportRef.current = next
        setVersion((v) => v + 1)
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
  }, [chart, series])

  // Overlays capture the pointer while placing, so the chart never sees
  // mousemove. Keep the native labels and draw the lines ourselves.
  useEffect(() => {
    if (!placing || !chart) return undefined
    chart.applyOptions({
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { visible: false, labelVisible: true },
        horzLine: { visible: false, labelVisible: true }
      }
    })
    return () => {
      const next = stores.chartSettings.getState().crosshair
      chart.applyOptions({
        crosshair: {
          mode: next.mode,
          vertLine: { visible: next.visible, labelVisible: next.labelVisible },
          horzLine: { visible: next.visible, labelVisible: next.labelVisible }
        }
      })
      chart.clearCrosshairPosition()
    }
  }, [placing, chart, stores])

  const value = useMemo<ChartLayerContextValue | null>(() => {
    if (!chart || !series) return null
    return {
      chart,
      series,
      theme,
      pricePrecision,
      intervalSeconds,
      candlesRef,
      currentCandleRef,
      version,
      coords: createChartCoords(chart, series, candlesRef, intervalSeconds),
      registerContent,
      setPlacing
    }
  }, [chart, series, theme, pricePrecision, intervalSeconds, version, registerContent, setPlacing])

  if (!value) return null
  return (
    <ChartLayerContext.Provider value={value}>
      <ChartDataVersionContext.Provider value={dataVersion}>{children}</ChartDataVersionContext.Provider>
    </ChartLayerContext.Provider>
  )
}
