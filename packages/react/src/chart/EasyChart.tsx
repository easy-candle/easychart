import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type Ref
} from 'react'
import {
  BarSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  createTextWatermark,
  HistogramSeries,
  LineSeries,
  LineStyle,
  LineType,
  type IChartApi,
  type ISeriesApi,
  type LineWidth,
  type IPriceLine,
  type ISeriesMarkersPluginApi,
  type ITextWatermarkPluginApi,
  type LogicalRange,
  type MouseEventParams,
  type SeriesMarker,
  type SeriesType,
  type Time
} from 'lightweight-charts'
import {
  allowedIndicatorIds,
  buildOverlays,
  migrateActiveIndicatorIds,
  type ChartOverlay,
  type IndicatorGate,
  type IndicatorSettings
} from '@easy-candle/easychart-core/indicators'
import {
  applyBarColors,
  recolorSeriesData,
  buildHeikinAshiPoint,
  buildSeriesData,
  toHeikinAshi,
  type ChartType
} from '@easy-candle/easychart-core/chart/chartTypes'
import { LegendPaneContext, PaneLegendSlots, type LegendPane } from './paneLegends'
import { StudyCursorContext, createCursorTimeStore, type StudyCursorValue } from './studyCursor'
import { PointPickBanner, pickedPointAt } from './pointPick'
import { alignBandBars, BandFillPrimitive } from '@easy-candle/easychart-core/chart/bandFillPrimitive'
import { BackgroundPrimitive } from '@easy-candle/easychart-core/chart/backgroundPrimitive'
import { DotPlotPrimitive, type DotShape } from '@easy-candle/easychart-core/chart/dotPlotPrimitive'
import { StudyMarkerPrimitive } from '@easy-candle/easychart-core/chart/studyMarkerPrimitive'
import {
  StudyDrawingPrimitive,
  drawingsPriceRange,
  type StudyDrawingSet
} from '@easy-candle/easychart-core/chart/studyDrawingPrimitive'
import { StudyTablePrimitive } from '@easy-candle/easychart-core/chart/studyTablePrimitive'
import { StudyCandlePrimitive, candlePlotsAnchorPrice } from '@easy-candle/easychart-core/chart/studyCandlePrimitive'
import { ImageWatermarkPrimitive } from '@easy-candle/easychart-core/chart/imageWatermarkPrimitive'
import {
  gapAwareRows,
  lineOverlayCanPatch,
  lineOverlayCursor,
  tailHasGap,
  type LineOverlayCursor
} from '@easy-candle/easychart-core/chart/overlaySeriesUpdate'
import {
  HISTOGRAM_PALETTE,
  type StudyCandlePlot,
  type StudyFill,
  type StudyLevel,
  type StudyMarker,
  type StudyOverlay,
  type StudyPoint,
  type StudyPointRole,
  type StudyScale,
  type StudyStyle,
  type StudyTable,
  type StudyValueFormat
} from '@easy-candle/easychart-core/indicators/studyTypes'
import {
  DEFAULT_EDGE_THRESHOLD,
  describeVisibleRange,
  historyEdgeKey,
  type VisibleRangeInfo
} from '@easy-candle/easychart-core/chart/visibleRange'
import {
  currentFocusBars,
  focusRangeForTime,
  logicalRangeForVisibleTimes,
  prependedBarShift
} from '@easy-candle/easychart-core/chart/focusRange'
import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import { resolvePricePrecision, toChartPriceFormat } from '@easy-candle/easychart-core/pricePrecision'
import { TIMEFRAMES } from '@easy-candle/easychart-core/timeframes'
import { formatSessionCandleTime, unixSecondsFromChartTime } from '@easy-candle/easychart-core/chartTimezone'
import { chartTickMarkFormatter } from './timeAxis'
import type { ChartPalette, ChartTheme } from '@easy-candle/easychart-core/palettes'
import { mergedFillStyle, mergedLevelStyle, mergedPlotStyle } from '../state/indicatorStyles'
import { resolveChartPalette, type ColorOverrides, type CrosshairSettings } from '../state/chartSettings'
import {
  ChartAppearanceContext,
  chartLegendScale,
  legendRightInset,
  mergeColorOverrides,
  mergeCrosshairSettings,
  priceScaleVisibility,
  resolveChartFontSize,
  type ChartAppearanceOverrides,
  type EasyChartLayoutOptions
} from './chartAppearance'
import {
  EasyChartProvider,
  useChartSettings,
  useEasyChartStores,
  useIndicatorInputs,
  useIndicators,
  useIndicatorStyles,
  useOptionalEasyChartStores
} from '../EasyChartProvider'
import { commitIndicatorMigration } from '../state/indicators'
import type { EasyChartStorage } from '../storage'
import { ChartLayers } from '../layers/ChartLayers'
import { UI_FONT_STACK } from '../drawing/svgStyles'
import OhlcLegend from './OhlcLegend'
import SmcOverlay from './SmcOverlay'
import { createEmitter, createSourceTracker, type ChartPointerEvent } from '../api/events'
import { createEasyChartHandle, type EasyChartHandle } from '../api/handle'
import { createReplayController } from '../replay/controller'
const DEFAULT_VISIBLE_BARS = 50
const OSCILLATOR_PANE_HEIGHT = 120

function toLineWidth(width: number): LineWidth {
  if (width >= 4) return 4
  if (width >= 3) return 3
  if (width >= 2) return 2
  return 1
}

/** Price scale and value-label options of an overlay series. */
type SeriesScaleOptions = {
  format?: StudyValueFormat
  /** `right`, `left`, or an overlay scale id (hidden). */
  priceScaleId?: string
  lastValueVisible?: boolean
  priceLine?: boolean
}

/** Series price scale of a study overlay (`priceScale: 'none'` gets a hidden scale of its own). */
function overlayScaleId(overlay: StudyOverlay): string {
  if (overlay.priceScale === 'left') return 'left'
  if (overlay.priceScale === 'none') return `none:${overlay.id}`
  return 'right'
}

type BandFillEntry = {
  host: ISeriesApi<'Line'>
  ordered: boolean
  primitive: BandFillPrimitive
}

type LevelLineEntry = {
  host: ISeriesApi<'Line'>
  signature: string
  lines: IPriceLine[]
}

function chartLocalization(
  timezone: string,
  secondsVisible: boolean
): {
  timeFormatter: (time: Time) => string
} {
  return {
    timeFormatter: (time) =>
      formatSessionCandleTime(unixSecondsFromChartTime(time), timezone, {
        seconds: secondsVisible,
        offset: false
      })
  }
}

function chartThemeOptions(
  palette: ChartPalette,
  fontSize: number
): {
  layout: {
    background: { type: ColorType.Solid; color: string }
    textColor: string
    fontFamily: string
    fontSize: number
  }
  grid: { vertLines: { color: string }; horzLines: { color: string } }
} {
  return {
    layout: {
      background: { type: ColorType.Solid, color: palette.background },
      textColor: palette.text,
      fontFamily: UI_FONT_STACK,
      fontSize
    },
    grid: {
      vertLines: { color: palette.grid },
      horzLines: { color: palette.grid }
    }
  }
}

function focusLatestCandle(
  chart: IChartApi,
  candleCount: number,
  leftBars = DEFAULT_VISIBLE_BARS
): void {
  if (!chart || candleCount <= 0) return

  const last = candleCount - 1
  const span = Math.min(leftBars, Math.max(candleCount - 1, 1))

  chart.timeScale().setVisibleLogicalRange({
    from: last - span,
    to: last + span
  })
}

function addSeries(
  chart: IChartApi,
  type: ChartType,
  precision: number,
  palette: ReturnType<typeof resolveChartPalette>
): ISeriesApi<SeriesType> {
  const priceFormat = toChartPriceFormat(precision)
  switch (type) {
    case 'line':
      return chart.addSeries(LineSeries, {
        color: palette.lineColor,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
        priceFormat
      })
    case 'bar':
      return chart.addSeries(BarSeries, {
        upColor: palette.upColor,
        downColor: palette.downColor,
        thinBars: false,
        priceFormat
      })
    case 'heikinashi':
    case 'candlestick':
    default:
      return chart.addSeries(CandlestickSeries, {
        upColor: palette.upColor,
        downColor: palette.downColor,
        borderUpColor: palette.borderUpColor,
        borderDownColor: palette.borderDownColor,
        wickUpColor: palette.wickUpColor,
        wickDownColor: palette.wickDownColor,
        priceFormat
      })
  }
}

/** How the next `candles` update is applied to the series. */
export type EasyChartSync = {
  /** `append` patches the last bar from `currentCandle`; `replace` reloads `candles`. */
  kind: 'replace' | 'append'
  /** Bump to apply a new update. */
  revision: number
  /** On `replace`, scroll to the latest bar (default true). */
  fitContent?: boolean
}

/** One-shot "scroll here" command; bump `revision` to apply it again. */
export type EasyChartFocus = {
  /** UTC seconds to bring into view when `from`/`to` are absent. */
  time: number
  revision: number
  /** Exact window to restore (UTC seconds). */
  from?: number
  to?: number
}

export type EasyChartMarker = {
  time: number
  position: 'aboveBar' | 'belowBar' | 'inBar'
  color: string
  shape: 'arrowUp' | 'arrowDown' | 'circle' | 'square'
  text?: string
}

export type IndicatorMigration = ReturnType<typeof migrateActiveIndicatorIds>

export type EasyChartProps = {
  /** Bars on the series, oldest first. */
  candles: Candle[]
  /** Bar to patch on `append` and the playhead for layers. Defaults to none. */
  currentCandle?: Candle | null
  sync?: EasyChartSync
  /**
   * `data` (default) re-applies whenever `candles` or `currentCandle` change.
   * `revision` re-applies only when `sync.revision` or `symbol` changes.
   */
  syncOn?: 'data' | 'revision'
  symbol?: string
  timeframe: string
  chartType?: ChartType
  theme: ChartTheme
  /** Decimal places for prices. Defaults to a guess from `symbol` and `candles`. */
  pricePrecision?: number
  /** Chart text options (`fontSize` for axis and price labels; the legends scale with it). */
  layout?: EasyChartLayoutOptions
  /**
   * Colors on top of the stored chart settings, for this chart only. They are not saved, so the
   * user's own colors come back when the prop is removed.
   */
  colors?: ColorOverrides
  /** Crosshair settings on top of the stored ones, for this chart only. Not saved. */
  crosshair?: Partial<CrosshairSettings>
  /**
   * Hide every price value: the price scales on every pane (with their tick marks, last-value and
   * price-line labels and the crosshair price label) and the OHLC legend values. The candles keep
   * their shape, so the chart is read without numbers. Defaults to false.
   */
  hidePriceValues?: boolean
  /** Active indicator instance ids. Defaults to the `indicators` store, which the `ui` pieces edit. */
  indicators?: string[]
  /** Hide indicators the host does not allow (e.g. signed-out users). */
  isIndicatorAllowed?: IndicatorGate
  /**
   * Called when legacy ids in the active list should be replaced by `migration.ids`.
   * Without it, uncontrolled charts rewrite the `indicators` store themselves.
   */
  onIndicatorMigration?: (migration: IndicatorMigration) => void
  markers?: EasyChartMarker[]
  focus?: EasyChartFocus | null
  /** Faint logo image drawn on the chart canvas, so snapshots include it. */
  watermarkUrl?: string | null
  emptyMessage?: ReactNode
  showOhlcLegend?: boolean
  /** Extra content under the OHLC legend (top-left). */
  legend?: ReactNode
  /**
   * Content rendered again at the top-left of each oscillator pane. With it, the legend
   * content can read `useLegendPane()` to list only the studies of its own pane
   * (`ActiveIndicatorsLegend` does). Without it, every study stays in `legend`.
   */
  paneLegend?: ReactNode
  /** Used only when no `<EasyChartProvider>` wraps the chart. */
  storage?: EasyChartStorage
  onChartReady?: (chart: IChartApi | null) => void
  /** Visible window in UTC seconds, on every pan, zoom, resize and data swap. */
  onViewportChange?: (fromTime: number, toTime: number) => void
  onPriceScaleWidthChange?: (width: number) => void
  /** Fires once per loaded series when the viewport reaches the oldest bar. */
  onReachHistoryEdge?: (info: VisibleRangeInfo) => void
  /** Bars from either end that still count as "at the edge". */
  edgeThreshold?: number
  /**
   * Studies the host computes itself (for example user scripts), drawn like built-in indicators.
   * They are not in the indicator store or legend; the host lists them. Keep the array and its
   * overlays referentially stable between renders when nothing changed.
   */
  externalOverlays?: StudyOverlay[]
  /** Overlay layers, rendered inside `<ChartLayers>`. */
  children?: ReactNode
  /** Imperative API: indicators, drawings, coords, save/load and events. */
  ref?: Ref<EasyChartHandle>
}

const EMPTY_MARKERS: EasyChartMarker[] = []

// Layout is inline so the chart sizes itself without the host's CSS.
const FILL: CSSProperties = { position: 'absolute', inset: 0 }
const LEGEND_STYLE: CSSProperties = {
  position: 'absolute',
  left: 4,
  top: 4,
  zIndex: 5,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 2,
  pointerEvents: 'none'
}
const EMPTY_STYLE: CSSProperties = {
  position: 'absolute',
  inset: 0,
  zIndex: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '0 16px',
  textAlign: 'center',
  fontSize: 14,
  lineHeight: '20px',
  color: '#71717a',
  pointerEvents: 'none'
}
// zinc-950/40 per theme.
const EMPTY_BACKGROUND: Record<ChartTheme, string> = {
  dark: 'rgba(9, 9, 11, 0.4)',
  light: 'rgba(250, 250, 250, 0.4)'
}

/** Candle chart with indicators and overlay layers. Creates its own stores outside a provider. */
export function EasyChart(props: EasyChartProps): ReactNode {
  const stores = useOptionalEasyChartStores()
  if (stores) return <EasyChartView {...props} />
  return (
    <EasyChartProvider storage={props.storage}>
      <EasyChartView {...props} />
    </EasyChartProvider>
  )
}

function EasyChartView({
  candles: candlesProp,
  currentCandle: currentCandleProp = null,
  sync: syncProp,
  syncOn: syncOnProp = 'data',
  symbol = '',
  timeframe,
  chartType = 'candlestick',
  theme,
  pricePrecision: pricePrecisionProp,
  layout,
  colors: colorsProp,
  crosshair: crosshairProp,
  hidePriceValues = false,
  indicators,
  isIndicatorAllowed,
  onIndicatorMigration,
  markers = EMPTY_MARKERS,
  focus = null,
  watermarkUrl,
  emptyMessage = 'No candles to display.',
  showOhlcLegend = true,
  legend,
  paneLegend,
  onChartReady,
  onViewportChange,
  onPriceScaleWidthChange,
  onReachHistoryEdge,
  edgeThreshold = DEFAULT_EDGE_THRESHOLD,
  externalOverlays,
  children,
  ref
}: EasyChartProps) {
  const [emitter] = useState(createEmitter)
  const [eventSource] = useState(createSourceTracker)
  const [replay] = useState(() => createReplayController({ emitter, source: eventSource }))
  useEffect(() => () => replay.dispose(), [replay])
  useLayoutEffect(() => {
    replay.setSource(candlesProp)
  }, [replay, candlesProp])
  const replayView = useSyncExternalStore(replay.subscribe, replay.view, replay.view)
  // While a replay is active the chart only ever sees revealed bars.
  const candles = replayView ? replayView.visible : candlesProp
  const currentCandle = replayView ? replayView.current : currentCandleProp
  const sync = replayView ? replayView.sync : syncProp
  const syncOn = replayView ? 'data' : syncOnProp
  const chartStores = useEasyChartStores()
  const storedInputs = useIndicatorInputs((s) => s.byId)
  const storedIndicators = useIndicators((s) => s.activeIndicators)
  const controlled = indicators !== undefined
  const activeIds = indicators ?? storedIndicators
  const migration = useMemo(() => migrateActiveIndicatorIds(activeIds), [activeIds])
  useLayoutEffect(() => {
    if (!migration.changed) return
    if (onIndicatorMigration) onIndicatorMigration(migration)
    else if (!controlled) commitIndicatorMigration(chartStores.indicators, chartStores.indicatorInputs)
  }, [migration, onIndicatorMigration, controlled, chartStores])
  const settingsByInstance = useMemo(() => {
    if (!migration.changed) return storedInputs
    const next: Record<string, IndicatorSettings> = { ...storedInputs }
    for (const [id, values] of Object.entries(migration.inputs)) {
      next[id] = { ...values, ...storedInputs[id] }
    }
    return next
  }, [migration, storedInputs])
  const builtInOverlays = useMemo(
    () =>
      buildOverlays(candles, allowedIndicatorIds(migration.ids, isIndicatorAllowed), settingsByInstance),
    [candles, migration.ids, isIndicatorAllowed, settingsByInstance]
  )
  const cursorStoreRef = useRef(createCursorTimeStore())
  const overlays = useMemo<ChartOverlay[]>(
    () => (externalOverlays?.length ? [...builtInOverlays, ...externalOverlays] : builtInOverlays),
    [builtInOverlays, externalOverlays]
  )
  // Mirrors syncOverlays: each oscillator study gets the next pane, in overlay order.
  const oscillatorIds = useMemo(
    () =>
      overlays.flatMap((overlay) => (overlay.type === 'study' && overlay.pane === 'oscillator' ? [overlay.id] : [])),
    [overlays]
  )
  const legendPane = useMemo<LegendPane>(() => {
    const paneById = new Map(oscillatorIds.map((id, index) => [id, index + 1]))
    return { pane: 0, split: paneLegend != null, paneOf: (id) => paneById.get(id) ?? 0 }
  }, [oscillatorIds, paneLegend != null])
  const indicatorStyles = useIndicatorStyles((s) => s.byId)
  const chartSettings = useChartSettings()
  const colorOverrides = useChartSettings((s) => s.colors)
  // Keyed by value, so inline objects from the host do not re-apply options on every render.
  const colorsKey = colorsProp ? JSON.stringify(colorsProp) : ''
  const crosshairKey = crosshairProp ? JSON.stringify(crosshairProp) : ''
  const appearance = useMemo<ChartAppearanceOverrides>(
    () => ({
      colors: colorsKey ? (JSON.parse(colorsKey) as ColorOverrides) : undefined,
      crosshair: crosshairKey ? (JSON.parse(crosshairKey) as Partial<CrosshairSettings>) : undefined
    }),
    [colorsKey, crosshairKey]
  )
  const palette = useMemo(
    () => resolveChartPalette(theme, mergeColorOverrides(colorOverrides, appearance.colors)),
    [theme, colorOverrides, appearance.colors]
  )
  const fontSize = resolveChartFontSize(layout)
  const fontSizeRef = useRef(fontSize)
  fontSizeRef.current = fontSize
  const hidePriceValuesRef = useRef(hidePriceValues)
  hidePriceValuesRef.current = hidePriceValues
  const appearanceRef = useRef(appearance)
  appearanceRef.current = appearance
  /** The right price scale's width, so the legend wraps before it (see `legendRightInset`). */
  const [rightScaleWidth, setRightScaleWidth] = useState(0)
  const legendStyle = useMemo<CSSProperties>(() => {
    const scale = chartLegendScale(layout)
    const right = legendRightInset(rightScaleWidth, scale)
    return scale === 1 ? { ...LEGEND_STYLE, right } : { ...LEGEND_STYLE, right, zoom: scale }
  }, [fontSize, rightScaleWidth])
  const paletteRef = useRef(palette)
  paletteRef.current = palette
  /** Whether the left price scale is shown for a study with `priceScale: 'left'`. */
  const leftScaleRef = useRef(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<SeriesType> | null>(null)
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const watermarkRef = useRef<ITextWatermarkPluginApi<Time> | null>(null)
  const imageWatermarkRef = useRef<ImageWatermarkPrimitive | null>(null)
  const overlaySeriesRef = useRef<Map<string, ISeriesApi<'Line'>>>(new Map())
  const overlayCursorRef = useRef<Map<string, LineOverlayCursor>>(new Map())
  const bandFillRef = useRef<Map<string, BandFillEntry>>(new Map())
  const levelLineRef = useRef<Map<string, LevelLineEntry>>(new Map())
  const oscillatorSizedRef = useRef<Set<string>>(new Set())
  const fixedScaleKeysRef = useRef<Set<string>>(new Set())
  const histogramSeriesRef = useRef<Map<string, ISeriesApi<'Histogram'>>>(new Map())
  const dotPlotRef = useRef<Map<string, { host: ISeriesApi<'Line'>; primitive: DotPlotPrimitive }>>(new Map())
  const studyMarkerRef = useRef<Map<string, { host: ISeriesApi<SeriesType>; primitive: StudyMarkerPrimitive }>>(new Map())
  const backgroundRef = useRef<Map<string, { host: ISeriesApi<SeriesType>; primitive: BackgroundPrimitive }>>(new Map())
  const studyDrawingRef = useRef<Map<string, { host: ISeriesApi<SeriesType>; primitive: StudyDrawingPrimitive }>>(new Map())
  const studyTableRef = useRef<Map<string, { host: ISeriesApi<SeriesType>; primitive: StudyTablePrimitive }>>(new Map())
  const studyCandleRef = useRef<Map<string, { host: ISeriesApi<SeriesType>; primitive: StudyCandlePrimitive }>>(new Map())
  /** Candle colors from overlays, by bar time, and the arrays they came from (to skip unchanged updates). */
  const barColorsRef = useRef<Map<number, string>>(new Map())
  const barColorSourcesRef = useRef<unknown[]>([])
  const onPriceScaleWidthChangeRef = useRef(onPriceScaleWidthChange)
  const onReachHistoryEdgeRef = useRef(onReachHistoryEdge)
  const onChartReadyRef = useRef(onChartReady)
  const onViewportChangeRef = useRef(onViewportChange)
  const edgeThresholdRef = useRef(edgeThreshold)
  /** Series the range handler reads; kept in a ref so we can subscribe once. */
  const rangeCandlesRef = useRef<Candle[]>([])
  /** Invalidates a viewport rAF once a newer reset or focus has taken over. */
  const viewportGenRef = useRef(0)
  const rangeIntervalRef = useRef(60)
  /** Last history edge we reported, so panning left only fires once per series. */
  const reportedEdgeKeyRef = useRef<string | null>(null)
  const priceScaleObserverRef = useRef<ResizeObserver | null>(null)
  const priceScaleCellRef = useRef<HTMLElement | null>(null)
  const priceScaleWidthRef = useRef(0)
  const chartTypeRef = useRef(chartType)
  const seriesTypeRef = useRef<ChartType>(chartType)
  const haLastRef = useRef<Candle | null>(null)
  const haPrevRef = useRef<Candle | null>(null)
  const lastSeriesTimeRef = useRef<number | null>(null)
  const pricePrecision = useMemo(
    () => pricePrecisionProp ?? resolvePricePrecision(symbol, candles),
    [pricePrecisionProp, symbol, candles]
  )
  const pricePrecisionRef = useRef(pricePrecision)
  pricePrecisionRef.current = pricePrecision
  const [chartReady, setChartReady] = useState<{
    chart: IChartApi
    series: ISeriesApi<SeriesType>
  } | null>(null)

  const isIndicatorAllowedRef = useRef(isIndicatorAllowed)
  useEffect(() => {
    isIndicatorAllowedRef.current = isIndicatorAllowed
  }, [isIndicatorAllowed])
  const [handle] = useState(() =>
    createEasyChartHandle({
      stores: chartStores,
      emitter,
      source: eventSource,
      replay,
      chart: () => chartRef.current,
      series: () => seriesRef.current,
      candles: () => rangeCandlesRef.current,
      intervalSeconds: () => rangeIntervalRef.current,
      isIndicatorAllowed: () => isIndicatorAllowedRef.current
    })
  )
  useImperativeHandle(ref, () => handle, [handle])

  useEffect(() => {
    if (!chartReady) return undefined
    const { chart } = chartReady
    const toEvent = (param: MouseEventParams<Time>): ChartPointerEvent => {
      const point = param.point ? { x: param.point.x, y: param.point.y } : null
      const price = point ? seriesRef.current?.coordinateToPrice(point.y) : null
      return {
        time: typeof param.time === 'number' ? param.time : null,
        price: price != null && Number.isFinite(price) ? price : null,
        point,
        source: 'user'
      }
    }
    const onMove = (param: MouseEventParams<Time>): void => {
      cursorStoreRef.current.set(param.point && typeof param.time === 'number' ? param.time : null)
      if (emitter.has('crosshair')) emitter.emit('crosshair', toEvent(param))
    }
    const onClick = (param: MouseEventParams<Time>): void => {
      // A pick waiting for a point takes a click in the price pane.
      const interaction = chartStores.chartInteraction
      if (interaction.getState().pick && param.point && (param.paneIndex ?? 0) === 0) {
        const price = seriesRef.current?.coordinateToPrice(param.point.y)
        const point = pickedPointAt(param.logical, price, rangeCandlesRef.current, rangeIntervalRef.current, pricePrecisionRef.current)
        if (point) {
          interaction.getState().finishPick(point)
          return
        }
      }
      if (emitter.has('click')) emitter.emit('click', toEvent(param))
    }
    chart.subscribeCrosshairMove(onMove)
    chart.subscribeClick(onClick)
    return () => {
      chart.unsubscribeCrosshairMove(onMove)
      chart.unsubscribeClick(onClick)
    }
  }, [chartReady, emitter, chartStores.chartInteraction])

  useEffect(() => {
    onPriceScaleWidthChangeRef.current = onPriceScaleWidthChange
  }, [onPriceScaleWidthChange])

  useEffect(() => {
    onChartReadyRef.current = onChartReady
    onViewportChangeRef.current = onViewportChange
  }, [onChartReady, onViewportChange])

  useEffect(() => {
    onReachHistoryEdgeRef.current = onReachHistoryEdge
    edgeThresholdRef.current = edgeThreshold
  }, [onReachHistoryEdge, edgeThreshold])

  useEffect(() => {
    chartTypeRef.current = chartType
  }, [chartType])

  function reset(next: Candle[] = [], opts: { fitContent?: boolean } = {}): void {
    const series = seriesRef.current
    const chart = chartRef.current
    if (!series || !chart) return

    const data = next ?? []
    const previous = rangeCandlesRef.current
    const previousRange = chart.timeScale().getVisibleLogicalRange()
    const gen = ++viewportGenRef.current
    const type = chartTypeRef.current

    if (type === 'heikinashi') {
      const ha = toHeikinAshi(data)
      haLastRef.current = ha.length > 0 ? ha[ha.length - 1] : null
      haPrevRef.current = ha.length > 1 ? ha[ha.length - 2] : null
    } else {
      haLastRef.current = null
      haPrevRef.current = null
    }

    series.setData(applyBarColors(type, buildSeriesData(type, data), barColorsRef.current) as never)
    // A new series means a new history edge: allow one more edge callback.
    rangeCandlesRef.current = data
    lastSeriesTimeRef.current = data.length > 0 ? data[data.length - 1].time : null
    reportedEdgeKeyRef.current = null

    if (opts.fitContent !== false && data.length) {
      const count = data.length
      const apply = (): void => {
        if (viewportGenRef.current !== gen) return
        if (chartRef.current !== chart || seriesRef.current !== series) return
        // Re-enable autoscaling after symbol/price-range changes (e.g. BNB → XAU).
        const autoScale = chartStores.chartSettings.getState().priceScale.autoScale
        series.priceScale().applyOptions({ autoScale })
        chart.priceScale('right').applyOptions({ autoScale })
        focusLatestCandle(chart, count)
      }
      // Apply before paint. A deferred-only focus leaves the previous logical
      // range in place, which on a long series is the start of the data.
      apply()
      requestAnimationFrame(apply)
      return
    }

    const shift = prependedBarShift(previous, data)
    if (shift > 0 && previousRange) {
      chart.timeScale().setVisibleLogicalRange({
        from: Number(previousRange.from) + shift,
        to: Number(previousRange.to) + shift
      })
    }
  }

  function append(candle: Candle): boolean {
    const series = seriesRef.current
    if (!series || !candle) return false
    const lastTime = lastSeriesTimeRef.current
    if (lastTime != null && candle.time < lastTime) return false

    const type = chartTypeRef.current
    let point: unknown

    if (type === 'heikinashi') {
      const lastHa = haLastRef.current
      const prev = lastHa && lastHa.time === candle.time ? haPrevRef.current : lastHa
      if (lastHa && lastHa.time !== candle.time) {
        haPrevRef.current = lastHa
      }
      const ha = buildHeikinAshiPoint(prev, candle)
      haLastRef.current = ha
      point = { time: ha.time as Time, open: ha.open, high: ha.high, low: ha.low, close: ha.close }
    } else if (type === 'line') {
      point = { time: candle.time as Time, value: candle.close }
    } else {
      point = {
        time: candle.time as Time,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close
      }
    }

    const barColor = type === 'line' ? undefined : barColorsRef.current.get(candle.time)
    if (barColor) {
      point =
        type === 'bar'
          ? { ...(point as object), color: barColor }
          : { ...(point as object), color: barColor, borderColor: barColor, wickColor: barColor }
    }
    series.update(point as never)
    lastSeriesTimeRef.current = candle.time
    return true
  }

  /**
   * Price format of an overlay series: the format's precision, else the overlay's, else 2 on a
   * fixed scale, else the chart's. `percent` and `volume` formats keep that precision.
   */
  function overlayPriceFormat(scale: StudyScale | undefined, precision: number | undefined, format?: StudyValueFormat) {
    const digits = format?.precision ?? precision
    const base =
      digits != null
        ? toChartPriceFormat(digits)
        : scale
          ? { type: 'price' as const, precision: 2, minMove: 0.01 }
          : toChartPriceFormat(pricePrecisionRef.current)
    if (format?.type === 'percent') return { ...base, type: 'percent' as const }
    if (format?.type === 'volume') return { type: 'volume' as const, precision: format.precision ?? 2 }
    return base
  }

  function ensureLineSeries(
    chart: IChartApi,
    key: string,
    style: StudyStyle,
    paneIndex: number,
    scale: StudyScale | undefined,
    step = false,
    precision?: number,
    scaleOptions: SeriesScaleOptions = {}
  ): ISeriesApi<'Line'> {
    const map = overlaySeriesRef.current
    const options = {
      color: style.color,
      lineWidth: toLineWidth(style.lineWidth),
      lineStyle: style.lineStyle as LineStyle,
      lineType: step ? LineType.WithSteps : LineType.Simple,
      visible: style.visible !== false,
      priceLineVisible: scaleOptions.priceLine === true,
      lastValueVisible: scaleOptions.lastValueVisible === true,
      crosshairMarkerVisible: false,
      priceScaleId: scaleOptions.priceScaleId ?? 'right',
      priceFormat: overlayPriceFormat(scale, precision, scaleOptions.format),
      autoscaleInfoProvider: scale
        ? () => ({
            priceRange: { minValue: scale.min, maxValue: scale.max }
          })
        : (original: () => { priceRange: { minValue: number; maxValue: number } } | null) => original()
    }
    let series = map.get(key)
    if (!series) {
      series = chart.addSeries(LineSeries, options, paneIndex)
      map.set(key, series)
    } else {
      series.applyOptions(options)
      if (series.getPane().paneIndex() !== paneIndex) series.moveToPane(paneIndex)
    }
    if (scaleOptions.priceScaleId?.startsWith('none:')) {
      series.priceScale().applyOptions({ scaleMargins: { top: 0.1, bottom: 0.1 } })
    }
    return series
  }

  function applyLineData(
    series: ISeriesApi<'Line'>,
    key: string,
    data: { time: number; value: number; color?: string }[]
  ): void {
    const cursors = overlayCursorRef.current
    const previous = cursors.get(key) ?? null
    const last = data[data.length - 1]
    if (previous && last && !tailHasGap(data) && lineOverlayCanPatch(previous, data)) {
      try {
        series.update((last.color ? { time: last.time, value: last.value, color: last.color } : { time: last.time, value: last.value }) as never)
        const next = lineOverlayCursor(data)
        if (next) cursors.set(key, next)
        return
      } catch {
        // A replaced window falls through to a full set.
      }
    }

    const needsRows = data.some((point) => point.color !== undefined || !Number.isFinite(point.value))
    series.setData((needsRows ? gapAwareRows(data) : data) as never)
    const next = lineOverlayCursor(data)
    if (next) cursors.set(key, next)
    else cursors.delete(key)
  }

  function syncBandFill(
    key: string,
    host: ISeriesApi<'Line'>,
    fill: StudyFill,
    from: { time: number; value: number }[],
    to: { time: number; value: number }[],
    ordered = false
  ): void {
    const fills = bandFillRef.current
    let entry = fills.get(key)
    if (entry && (entry.host !== host || entry.ordered !== ordered)) {
      entry.host.detachPrimitive(entry.primitive)
      fills.delete(key)
      entry = undefined
    }
    if (!entry) {
      const primitive = new BandFillPrimitive(ordered ? 'normal' : 'bottom')
      host.attachPrimitive(primitive)
      entry = { host, primitive, ordered }
      fills.set(key, entry)
    }
    entry.primitive.setBars(
      alignBandBars(from, to, fill.color, fill.segments, { gradient: fill.gradient, breakAtGaps: fill.breakAtGaps }),
      fill.visible !== false
    )
  }

  /** Put these series on top of their pane, in this order (bottom first). */
  function applyZOrder(chart: IChartApi, paneIndex: number, keys: readonly string[]): void {
    const pane = chart.panes()[paneIndex]
    if (!pane) return
    const series = keys.flatMap((key) => {
      const item = overlaySeriesRef.current.get(key) ?? histogramSeriesRef.current.get(key)
      return item && item.getPane().paneIndex() === paneIndex ? [item] : []
    })
    const count = pane.getSeries().length
    const settled = series.every((item, index) => item.seriesOrder() === count - series.length + index)
    if (settled) return
    for (const item of series) item.setSeriesOrder(count - 1)
  }

  function sizeOscillatorPane(chart: IChartApi, series: ISeriesApi<SeriesType>, id: string): void {
    if (oscillatorSizedRef.current.has(id)) return
    const pane = series.getPane()
    if (pane.paneIndex() < 1) return
    const pricePane = chart.panes()[0]
    const chartHeight = containerRef.current?.clientHeight ?? 0
    if (!pricePane || chartHeight < OSCILLATOR_PANE_HEIGHT + 160) return
    const contentHeight = chartHeight - 32
    pane.setStretchFactor(
      (OSCILLATOR_PANE_HEIGHT * pricePane.getStretchFactor()) / (contentHeight - OSCILLATOR_PANE_HEIGHT)
    )
    oscillatorSizedRef.current.add(id)
  }

  function histogramColor(role: StudyPointRole | undefined, palette: typeof HISTOGRAM_PALETTE): string {
    if (role === 'fallAbove') return palette.fallAbove
    if (role === 'growBelow') return palette.growBelow
    if (role === 'fallBelow') return palette.fallBelow
    return palette.growAbove
  }

  function ensureHistogramSeries(
    chart: IChartApi,
    key: string,
    paneIndex: number,
    scale: StudyScale | undefined,
    visible: boolean,
    precision?: number,
    scaleOptions: SeriesScaleOptions = {}
  ): ISeriesApi<'Histogram'> {
    const options = {
      priceLineVisible: scaleOptions.priceLine === true,
      lastValueVisible: scaleOptions.lastValueVisible === true,
      visible,
      base: 0,
      priceScaleId: scaleOptions.priceScaleId ?? 'right',
      priceFormat: overlayPriceFormat(scale, precision, scaleOptions.format)
    }
    const map = histogramSeriesRef.current
    let series = map.get(key)
    if (!series) {
      series = chart.addSeries(HistogramSeries, options, paneIndex)
      map.set(key, series)
    } else {
      series.applyOptions(options)
      if (series.getPane().paneIndex() !== paneIndex) series.moveToPane(paneIndex)
    }
    if (scaleOptions.priceScaleId?.startsWith('none:')) {
      series.priceScale().applyOptions({ scaleMargins: { top: 0.1, bottom: 0.1 } })
    }
    return series
  }

  function applyHistogramData(
    series: ISeriesApi<'Histogram'>,
    key: string,
    data: StudyPoint[],
    palette: typeof HISTOGRAM_PALETTE,
    /** Columns colored per point (falling back to this color) instead of by role. */
    columnColor?: string
  ): void {
    const rows = data.map((point) =>
      Number.isFinite(point.value)
        ? {
            time: point.time as Time,
            value: point.value,
            color: columnColor ? (point.color ?? columnColor) : histogramColor(point.role, palette)
          }
        : { time: point.time as Time }
    )
    const cursors = overlayCursorRef.current
    const previous = cursors.get(key) ?? null
    const last = rows[rows.length - 1]
    if (previous && last && lineOverlayCanPatch(previous, data)) {
      try {
        series.update(last as never)
        const next = lineOverlayCursor(data)
        if (next) cursors.set(key, next)
        return
      } catch {
        // A replaced window falls through to a full set.
      }
    }
    series.setData(rows as never)
    const next = lineOverlayCursor(data)
    if (next) cursors.set(key, next)
    else cursors.delete(key)
  }

  function applyGappedLine(
    series: ISeriesApi<'Line'>,
    data: StudyPoint[],
    role: 'up' | 'down'
  ): void {
    series.setData(
      gapAwareRows(
        data.map((point) => ({ time: point.time, value: point.role === role ? point.value : Number.NaN }))
      ) as never
    )
  }

  function syncDots(
    key: string,
    host: ISeriesApi<'Line'>,
    data: StudyPoint[],
    color: string,
    visible: boolean,
    shape: DotShape = 'circle',
    size = 1
  ): void {
    const dots = dotPlotRef.current
    let entry = dots.get(key)
    if (entry && entry.host !== host) {
      entry.host.detachPrimitive(entry.primitive)
      dots.delete(key)
      entry = undefined
    }
    if (!entry) {
      const primitive = new DotPlotPrimitive()
      host.attachPrimitive(primitive)
      entry = { host, primitive }
      dots.set(key, entry)
    }
    entry.primitive.setDots(data, color, visible, { shape, size })
  }

  function syncLevels(key: string, host: ISeriesApi<'Line'>, levels: StudyLevel[]): void {
    const signature = levels
      .map((level) =>
        [
          level.id,
          level.value,
          level.visible === false || level.style.visible === false ? 0 : 1,
          level.style.color,
          level.style.lineWidth,
          level.style.lineStyle
        ].join(':')
      )
      .join('|')
    const existing = levelLineRef.current.get(key)
    if (existing && existing.host === host && existing.signature === signature) return
    if (existing) {
      for (const line of existing.lines) existing.host.removePriceLine(line)
    }
    const lines = levels
      .filter((level) => level.visible !== false && level.style.visible !== false)
      .map((level) =>
        host.createPriceLine({
          price: level.value,
          color: level.style.color,
          lineWidth: toLineWidth(level.style.lineWidth),
          lineStyle: level.style.lineStyle as LineStyle,
          axisLabelVisible: true
        })
      )
    levelLineRef.current.set(key, { host, signature, lines })
  }

  function syncAttached<P extends StudyMarkerPrimitive | BackgroundPrimitive | StudyDrawingPrimitive | StudyTablePrimitive | StudyCandlePrimitive>(
    map: Map<string, { host: ISeriesApi<SeriesType>; primitive: P }>,
    key: string,
    host: ISeriesApi<SeriesType>,
    create: () => P
  ): P {
    let entry = map.get(key)
    if (entry && entry.host !== host) {
      try {
        entry.host.detachPrimitive(entry.primitive)
      } catch {
        // The old host series may already be gone (chart type swap).
      }
      map.delete(key)
      entry = undefined
    }
    if (!entry) {
      const primitive = create()
      host.attachPrimitive(primitive)
      entry = { host, primitive }
      map.set(key, entry)
    }
    return entry.primitive
  }

  function dropAttached<P extends StudyMarkerPrimitive | BackgroundPrimitive | StudyDrawingPrimitive | StudyTablePrimitive | StudyCandlePrimitive>(
    map: Map<string, { host: ISeriesApi<SeriesType>; primitive: P }>,
    wanted: Set<string>
  ): void {
    for (const [key, entry] of map.entries()) {
      if (wanted.has(key)) continue
      try {
        entry.host.detachPrimitive(entry.primitive)
      } catch {
        // Host already removed.
      }
      map.delete(key)
    }
  }

  /** Recolor candles when the set of `barColors` arrays changed. */
  function syncBarColors(sources: StudyOverlay[]): void {
    const arrays = sources.map((overlay) => overlay.barColors)
    const previous = barColorSourcesRef.current
    if (arrays.length === previous.length && arrays.every((array, index) => array === previous[index])) return
    barColorSourcesRef.current = arrays
    const colors = new Map<number, string>()
    for (const array of arrays) for (const entry of array ?? []) colors.set(entry.time, entry.color)
    const hadColors = barColorsRef.current.size > 0
    barColorsRef.current = colors
    const series = seriesRef.current
    const chart = chartRef.current
    if (!series || !chart || (!hadColors && colors.size === 0)) return
    // Recolor the bars the series holds: in append mode it has bars the candles prop lacks, and
    // rebuilding from the prop would drop them and move the view.
    const next = recolorSeriesData(chartTypeRef.current, series.data() as never, colors)
    if (!next) return
    const range = chart.timeScale().getVisibleLogicalRange()
    series.setData(next as never)
    // Lightweight Charts 5.2 can leave the time scale empty (no visible range, nothing drawn) after
    // a setData that changes only colors on the same times, seen on load with a recoloring script.
    // Setting the same data again rebuilds it.
    if (range && !chart.timeScale().getVisibleLogicalRange()) series.setData(next as never)
    // setData may move the view; the bars are the same, so put it back.
    if (range) chart.timeScale().setVisibleLogicalRange(range)
  }

  /**
   * Lightweight Charts 5.2 can leave the time scale broken (no visible range, candles not drawn,
   * stale axis labels) when the candles are replaced while other series still hold the old times,
   * and those series are then removed: a replay start with script lines from the live chart.
   * Setting the candles again rebuilds it. Without a range from before, the caller's own focus
   * (the replay start) places the view.
   */
  function restoreTimeScale(chart: IChartApi, range: LogicalRange | null): void {
    const series = seriesRef.current
    if (!series || chart.timeScale().getVisibleLogicalRange() || !series.data().length) return
    series.setData(series.data() as never)
    if (range) chart.timeScale().setVisibleLogicalRange(range)
  }

  /** Candles behind the time scale, for drawings placed between bars or past the last bar. */
  function drawingTimeline(): { candles: Candle[]; intervalSeconds: number } {
    return { candles: rangeCandlesRef.current, intervalSeconds: rangeIntervalRef.current }
  }

  function syncOverlays(nextOverlays: ChartOverlay[] | null | undefined): void {
    const chart = chartRef.current
    if (!chart) return

    const list = Array.isArray(nextOverlays) ? nextOverlays : []
    const wantedSeries = new Set<string>()
    const wantedFills = new Set<string>()
    const wantedLevels = new Set<string>()
    const fixedScale = new Set<string>()
    const wantedDots = new Set<string>()
    const wantedHistograms = new Set<string>()
    const lines: Array<{
      key: string
      data: { time: number; value: number; color?: string }[]
      style: StudyStyle
      paneIndex: number
      scale?: StudyScale
      oscillatorId?: string
      gapRole?: 'up' | 'down'
      gapSource?: StudyPoint[]
      step?: boolean
      precision?: number
      scaleOptions?: SeriesScaleOptions
    }> = []
    const histograms: Array<{
      key: string
      data: StudyPoint[]
      palette: typeof HISTOGRAM_PALETTE
      paneIndex: number
      scale?: StudyScale
      oscillatorId?: string
      visible: boolean
      columnColor?: string
      precision?: number
      scaleOptions?: SeriesScaleOptions
    }> = []
    const dots: Array<{
      key: string
      data: StudyPoint[]
      color: string
      visible: boolean
      shape: DotShape
      size: number
    }> = []
    const fills: Array<{
      key: string
      hostKey: string
      fill: StudyFill
      from: { time: number; value: number }[]
      to: { time: number; value: number }[]
      /** Drawn in the overlay's z-order on a hidden line of its own, instead of under every plot. */
      ordered?: boolean
    }> = []
    /** Series keys of overlays with a `zOrder`, bottom first, by pane. */
    const zOrders: Array<{ paneIndex: number; keys: string[] }> = []
    let usesLeftScale = false
    const levels: Array<{ key: string; hostKey: string; levels: StudyLevel[] }> = []
    /** Markers and backgrounds, hosted by the candle series (price pane) or a line of the overlay. */
    const attachments: Array<{
      key: string
      hostKey: string | null
      markers?: StudyMarker[]
      backgrounds?: { time: number; color: string }[]
      drawings?: StudyDrawingSet
      /** Drawings widen the price scale where nothing else sets it. */
      drawingAutoscale?: boolean
      tables?: StudyTable[]
      candles?: StudyCandlePlot[]
    }> = []
    const wantedMarkers = new Set<string>()
    const wantedDrawings = new Set<string>()
    const wantedTables = new Set<string>()
    const wantedCandles = new Set<string>()
    const wantedBackgrounds = new Set<string>()
    const barColorOverlays: StudyOverlay[] = []
    const liveOscillators = new Set<string>()
    let oscillatorPane = 0

    for (const overlay of list) {
      if (overlay.type === 'line') {
        wantedSeries.add(overlay.id)
        lines.push({
          key: overlay.id,
          data: overlay.data ?? [],
          paneIndex: 0,
          style: {
            color: overlay.color || '#38bdf8',
            lineWidth: 2,
            lineStyle: LineStyle.Solid
          }
        })
        continue
      }
      if (overlay.type !== 'study') continue
      if (overlay.pane === 'oscillator') liveOscillators.add(overlay.id)
      const paneIndex = overlay.pane === 'oscillator' ? (oscillatorPane += 1) : 0
      const plots = new Map<string, { kind: string; data: { time: number; value: number }[]; style: StudyStyle }>()
      let hostKey = ''
      const precision = overlay.precision
      const priceScaleId = overlayScaleId(overlay)
      if (priceScaleId === 'left') usesLeftScale = true
      /** Series keys by plot or fill id, for `zOrder`. */
      const seriesOf = new Map<string, string[]>()
      for (const plot of overlay.plots) {
        const merged = mergedPlotStyle(indicatorStyles, overlay.id, plot)
        const key = `${overlay.id}:${plot.id}`
        const oscillatorId = overlay.pane === 'oscillator' ? overlay.id : undefined
        const format = plot.format ?? overlay.format
        const scaleOptions: SeriesScaleOptions = {
          format,
          priceScaleId,
          lastValueVisible: plot.lastValueVisible,
          priceLine: plot.priceLine
        }
        const ownFormat = overlay.scale != null || precision != null || format?.precision != null || format?.type != null
        seriesOf.set(plot.id, [key])
        if (plot.kind === 'histogram' || plot.kind === 'columns') {
          wantedHistograms.add(key)
          if (ownFormat) fixedScale.add(key)
          histograms.push({
            key,
            data: plot.data,
            palette: merged.palette ?? HISTOGRAM_PALETTE,
            paneIndex,
            scale: overlay.scale,
            oscillatorId,
            visible: merged.style.visible !== false,
            columnColor: plot.kind === 'columns' ? merged.style.color : undefined,
            precision,
            scaleOptions
          })
          continue
        }
        if (plot.kind === 'dots' || plot.kind === 'circles' || plot.kind === 'cross') {
          wantedSeries.add(key)
          wantedDots.add(key)
          if (ownFormat) fixedScale.add(key)
          lines.push({
            key,
            data: plot.data,
            style: {
              ...merged.style,
              color: 'rgba(0, 0, 0, 0)',
              visible: merged.style.visible !== false
            },
            paneIndex,
            scale: overlay.scale,
            oscillatorId,
            precision,
            scaleOptions
          })
          dots.push({
            key,
            data: plot.data,
            color: merged.style.color,
            visible: merged.style.visible !== false,
            shape: plot.kind === 'cross' ? 'cross' : 'circle',
            size: plot.kind === 'dots' ? 1 : merged.style.lineWidth
          })
          continue
        }
        if (plot.kind !== 'line' && plot.kind !== 'step') continue
        const trend = plot.data.some((point) => point.role === 'up' || point.role === 'down')
        if (trend) {
          const upKey = `${key}:up`
          const downKey = `${key}:down`
          wantedSeries.add(upKey)
          wantedSeries.add(downKey)
          seriesOf.set(plot.id, [upKey, downKey])
          if (!hostKey) hostKey = upKey
          const shared = {
            paneIndex,
            scale: overlay.scale,
            oscillatorId,
            gapSource: plot.data,
            precision,
            scaleOptions: { ...scaleOptions, lastValueVisible: false, priceLine: false }
          }
          lines.push({
            key: upKey,
            data: [],
            style: merged.style,
            gapRole: 'up',
            ...shared
          })
          lines.push({
            key: downKey,
            data: [],
            style: { ...merged.style, color: merged.downColor ?? merged.style.color },
            gapRole: 'down',
            ...shared
          })
          continue
        }
        wantedSeries.add(key)
        if (ownFormat) fixedScale.add(key)
        if (
          !hostKey ||
          (plots.get(hostKey)?.style.visible === false && merged.style.visible !== false)
        ) {
          hostKey = key
        }
        lines.push({
          key,
          data: plot.data,
          style: merged.style,
          paneIndex,
          scale: overlay.scale,
          oscillatorId,
          step: plot.kind === 'step',
          precision,
          scaleOptions
        })
        // Fills pair plots as lines; a step plot fills like a line.
        plots.set(key, { kind: 'line', data: plot.data, style: merged.style })
        plots.set(plot.id, { kind: 'line', data: plot.data, style: merged.style })
      }
      for (const fill of overlay.fills) {
        const merged = mergedFillStyle(indicatorStyles, overlay.id, fill)
        if (merged.visible === false) continue
        const from = plots.get(fill.from)
        const to = plots.get(fill.to)
        if (!from || !to || from.kind !== 'line' || to.kind !== 'line') continue
        const key = `${overlay.id}:${fill.id}`
        wantedFills.add(key)
        const ordered = overlay.zOrder?.includes(fill.id) === true
        let fillHost = `${overlay.id}:${fill.from}`
        if (ordered) {
          // A hidden line of its own, placed in the z-order, carries the fill.
          fillHost = `${key}:__fill`
          wantedSeries.add(fillHost)
          seriesOf.set(fill.id, [fillHost])
          lines.push({
            key: fillHost,
            data: from.data,
            style: { color: 'rgba(0, 0, 0, 0)', lineWidth: 1, lineStyle: 0 },
            paneIndex,
            scale: overlay.scale,
            precision,
            scaleOptions: { format: overlay.format, priceScaleId }
          })
        }
        fills.push({
          key,
          hostKey: fillHost,
          fill: merged,
          from: from.data,
          to: to.data,
          ordered
        })
      }
      if (overlay.zOrder?.length) {
        zOrders.push({ paneIndex, keys: overlay.zOrder.flatMap((id) => seriesOf.get(id) ?? []) })
      }
      const hasMarkers = (overlay.markers?.length ?? 0) > 0
      const hasBackgrounds = (overlay.backgrounds?.length ?? 0) > 0
      const hasDrawings =
        (overlay.labels?.length ?? 0) +
          (overlay.lines?.length ?? 0) +
          (overlay.boxes?.length ?? 0) +
          (overlay.lineFills?.length ?? 0) +
          (overlay.polylines?.length ?? 0) >
        0
      const hasTables = (overlay.tables?.length ?? 0) > 0
      const hasCandles = (overlay.candles?.length ?? 0) > 0
      if (hasMarkers || hasBackgrounds || hasDrawings || hasTables || hasCandles) {
        // On the price pane the candles host them; elsewhere a line of the overlay, or a hidden line.
        let attachHost: string | null = overlay.pane === 'price' ? null : hostKey
        if (overlay.pane !== 'price' && !attachHost) {
          attachHost = `${overlay.id}:__host`
          wantedSeries.add(attachHost)
          const prices = new Map<number, number>()
          for (const marker of overlay.markers ?? []) {
            if (Number.isFinite(marker.price)) prices.set(marker.time, marker.price)
          }
          for (const background of overlay.backgrounds ?? []) {
            if (!prices.has(background.time)) prices.set(background.time, Number.NaN)
          }
          // Drawings alone: the price scale only autoscales a series with a value at or after the
          // visible range, so the host gets one on the last bar, inside the drawings' prices.
          const candles = rangeCandlesRef.current
          const last = candles[candles.length - 1]
          const range = hasDrawings && last ? drawingsPriceRange(overlay) : null
          if (last && range && ![...prices.values()].some(Number.isFinite)) {
            prices.set(last.time, (range.min + range.max) / 2)
          }
          // Candles alone: the same, inside the last candle.
          const candleAnchor = hasCandles && last ? candlePlotsAnchorPrice(overlay.candles) : null
          if (last && candleAnchor != null && ![...prices.values()].some(Number.isFinite)) {
            prices.set(last.time, candleAnchor)
          }
          lines.push({
            key: attachHost,
            data: [...prices.entries()].sort((a, b) => a[0] - b[0]).map(([time, value]) => ({ time, value })),
            style: { color: 'rgba(0, 0, 0, 0)', lineWidth: 1, lineStyle: 0 },
            paneIndex,
            scale: overlay.scale,
            oscillatorId: overlay.pane === 'oscillator' ? overlay.id : undefined,
            precision,
            scaleOptions: { format: overlay.format, priceScaleId }
          })
        }
        if (hasMarkers) {
          wantedMarkers.add(overlay.id)
          attachments.push({ key: overlay.id, hostKey: attachHost, markers: overlay.markers })
        }
        if (hasBackgrounds) {
          wantedBackgrounds.add(overlay.id)
          attachments.push({ key: overlay.id, hostKey: attachHost, backgrounds: overlay.backgrounds })
        }
        if (hasDrawings) {
          wantedDrawings.add(overlay.id)
          attachments.push({
            key: overlay.id,
            hostKey: attachHost,
            drawings: {
              labels: overlay.labels,
              lines: overlay.lines,
              boxes: overlay.boxes,
              lineFills: overlay.lineFills,
              polylines: overlay.polylines
            },
            drawingAutoscale: overlay.pane !== 'price'
          })
        }
        if (hasTables) {
          wantedTables.add(overlay.id)
          attachments.push({ key: overlay.id, hostKey: attachHost, tables: overlay.tables })
        }
        if (hasCandles) {
          wantedCandles.add(overlay.id)
          attachments.push({ key: overlay.id, hostKey: attachHost, candles: overlay.candles })
        }
      }
      if (overlay.pane === 'price' && overlay.barColors?.length) barColorOverlays.push(overlay)
      if (hostKey && overlay.levels.length) {
        wantedLevels.add(overlay.id)
        levels.push({
          key: overlay.id,
          hostKey,
          levels: overlay.levels.map((level) => mergedLevelStyle(indicatorStyles, overlay.id, level))
        })
      }
    }

    fixedScaleKeysRef.current = fixedScale

    const fillMap = bandFillRef.current
    for (const [key, entry] of fillMap.entries()) {
      if (wantedFills.has(key)) continue
      entry.host.detachPrimitive(entry.primitive)
      fillMap.delete(key)
    }

    const levelMap = levelLineRef.current
    for (const [key, entry] of levelMap.entries()) {
      if (wantedLevels.has(key)) continue
      for (const line of entry.lines) entry.host.removePriceLine(line)
      levelMap.delete(key)
    }

    const map = overlaySeriesRef.current
    const cursors = overlayCursorRef.current
    const dotMap = dotPlotRef.current
    const rangeBeforeRemoval = chart.timeScale().getVisibleLogicalRange()
    let removedSeries = false
    for (const [key, entry] of dotMap.entries()) {
      if (wantedDots.has(key)) continue
      entry.host.detachPrimitive(entry.primitive)
      dotMap.delete(key)
    }
    for (const [key, series] of map.entries()) {
      if (wantedSeries.has(key)) continue
      chart.removeSeries(series)
      removedSeries = true
      map.delete(key)
      cursors.delete(key)
    }
    const histogramMap = histogramSeriesRef.current
    for (const [key, series] of histogramMap.entries()) {
      if (wantedHistograms.has(key)) continue
      chart.removeSeries(series)
      removedSeries = true
      histogramMap.delete(key)
      cursors.delete(key)
    }
    if (removedSeries) restoreTimeScale(chart, rangeBeforeRemoval)

    for (const id of oscillatorSizedRef.current) {
      if (!liveOscillators.has(id)) oscillatorSizedRef.current.delete(id)
    }

    for (const line of lines) {
      const series = ensureLineSeries(
        chart,
        line.key,
        line.style,
        line.paneIndex,
        line.scale,
        line.step,
        line.precision,
        line.scaleOptions
      )
      if (line.gapRole && line.gapSource) applyGappedLine(series, line.gapSource, line.gapRole)
      else applyLineData(series, line.key, line.data)
      if (line.oscillatorId) sizeOscillatorPane(chart, series, line.oscillatorId)
    }

    for (const histogram of histograms) {
      const series = ensureHistogramSeries(
        chart,
        histogram.key,
        histogram.paneIndex,
        histogram.scale,
        histogram.visible,
        histogram.precision,
        histogram.scaleOptions
      )
      applyHistogramData(series, histogram.key, histogram.data, histogram.palette, histogram.columnColor)
      if (histogram.oscillatorId) sizeOscillatorPane(chart, series, histogram.oscillatorId)
    }

    for (const dot of dots) {
      const host = map.get(dot.key)
      if (!host) continue
      syncDots(dot.key, host, dot.data, dot.color, dot.visible, dot.shape, dot.size)
    }

    for (const fill of fills) {
      const host = map.get(fill.hostKey)
      if (!host) continue
      syncBandFill(fill.key, host, fill.fill, fill.from, fill.to, fill.ordered === true)
    }

    for (const order of zOrders) applyZOrder(chart, order.paneIndex, order.keys)
    if (usesLeftScale !== leftScaleRef.current) {
      leftScaleRef.current = usesLeftScale
      chart.applyOptions({
        leftPriceScale: {
          visible: priceScaleVisibility(hidePriceValuesRef.current, usesLeftScale).left,
          borderColor: paletteRef.current.scaleBorder
        }
      })
    }

    for (const level of levels) {
      const host = map.get(level.hostKey)
      if (!host) continue
      syncLevels(level.key, host, level.levels)
    }

    dropAttached(studyMarkerRef.current, wantedMarkers)
    dropAttached(backgroundRef.current, wantedBackgrounds)
    dropAttached(studyDrawingRef.current, wantedDrawings)
    dropAttached(studyTableRef.current, wantedTables)
    dropAttached(studyCandleRef.current, wantedCandles)
    for (const item of attachments) {
      const host = item.hostKey ? map.get(item.hostKey) : seriesRef.current
      if (!host) continue
      if (item.markers) {
        syncAttached(studyMarkerRef.current, item.key, host, () => new StudyMarkerPrimitive()).setMarkers(item.markers)
      }
      if (item.backgrounds) {
        syncAttached(backgroundRef.current, item.key, host, () => new BackgroundPrimitive()).setBars(item.backgrounds)
      }
      if (item.drawings) {
        const autoscale = item.drawingAutoscale === true
        syncAttached(
          studyDrawingRef.current,
          item.key,
          host,
          () => new StudyDrawingPrimitive({ timeline: drawingTimeline, autoscale })
        ).setDrawings(item.drawings)
      }
      if (item.tables) {
        syncAttached(studyTableRef.current, item.key, host, () => new StudyTablePrimitive()).setTables(item.tables)
      }
      if (item.candles) {
        syncAttached(
          studyCandleRef.current,
          item.key,
          host,
          () => new StudyCandlePrimitive({ timeline: drawingTimeline })
        ).setPlots(item.candles)
      }
    }
    syncBarColors(barColorOverlays)
  }

  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined

    const stored = chartStores.chartSettings.getState()
    const settings = {
      ...stored,
      crosshair: mergeCrosshairSettings(stored.crosshair, appearanceRef.current.crosshair)
    }
    const chart = createChart(container, {
      width: container.clientWidth,
      height: Math.max(container.clientHeight, 1),
      ...chartThemeOptions(palette, fontSizeRef.current),
      rightPriceScale: {
        visible: priceScaleVisibility(hidePriceValuesRef.current, false).right,
        borderColor: palette.scaleBorder,
        mode: settings.priceScale.mode,
        invertScale: settings.priceScale.invertScale,
        autoScale: settings.priceScale.autoScale
      },
      crosshair: {
        mode: settings.crosshair.mode,
        vertLine: {
          color: palette.crosshairColor,
          style: settings.crosshair.lineStyle,
          width: settings.crosshair.lineWidth,
          visible: settings.crosshair.visible,
          labelVisible: settings.crosshair.labelVisible
        },
        horzLine: {
          color: palette.crosshairColor,
          style: settings.crosshair.lineStyle,
          width: settings.crosshair.lineWidth,
          visible: settings.crosshair.visible,
          labelVisible: settings.crosshair.labelVisible
        }
      },
      timeScale: {
        borderColor: palette.scaleBorder,
        timeVisible: settings.timeScale.timeVisible,
        secondsVisible: settings.timeScale.secondsVisible,
        tickMarkFormatter: chartTickMarkFormatter(settings.timezone)
      },
      localization: chartLocalization(settings.timezone, settings.timeScale.secondsVisible)
    })

    const series = addSeries(chart, chartType, pricePrecisionRef.current, palette)
    seriesTypeRef.current = chartType

    markersRef.current = createSeriesMarkers(series, [])
    watermarkRef.current = createTextWatermark(chart.panes()[0], {
      horzAlign: 'center',
      vertAlign: 'center',
      lines: [
        {
          text: '',
          color: palette.watermark,
          fontSize: 72,
          fontFamily: UI_FONT_STACK,
          fontStyle: '600'
        }
      ]
    })
    const imageWatermark = new ImageWatermarkPrimitive()
    chart.panes()[0].attachPrimitive(imageWatermark)
    imageWatermarkRef.current = imageWatermark

    chartRef.current = chart
    seriesRef.current = series
    setChartReady({ chart, series })
    onChartReadyRef.current?.(chart)

    function getPriceScaleCell(): HTMLElement | null {
      const paneEl = chart.panes()[0]?.getHTMLElement()
      const cell = paneEl?.lastElementChild
      return cell instanceof HTMLElement ? cell : null
    }

    function reportPriceScaleWidth(): void {
      const cell = getPriceScaleCell()
      const width = cell ? cell.offsetWidth : 0
      if (width === priceScaleWidthRef.current) return
      priceScaleWidthRef.current = width
      onPriceScaleWidthChangeRef.current?.(width)
    }

    function attachPriceScaleObserver(): void {
      const cell = getPriceScaleCell()
      if (!cell) return
      if (priceScaleCellRef.current === cell) return
      priceScaleObserverRef.current?.disconnect()
      const observer = new ResizeObserver(() => reportPriceScaleWidth())
      observer.observe(cell)
      priceScaleObserverRef.current = observer
      priceScaleCellRef.current = cell
      reportPriceScaleWidth()
    }

    attachPriceScaleObserver()

    // Range-based loading hook: LWC reports the visible logical range on every
    // pan, zoom, resize, and data swap. We translate it into UTC bounds plus
    // edge flags so callers can page data in instead of holding a whole series.
    const handleVisibleLogicalRangeChange = (range: LogicalRange | null): void => {
      const candles = rangeCandlesRef.current
      const info = describeVisibleRange(
        range,
        candles,
        rangeIntervalRef.current,
        edgeThresholdRef.current
      )
      if (info?.fromTime != null && info.toTime != null) {
        onViewportChangeRef.current?.(info.fromTime, info.toTime)
        if (emitter.has('visibleRangeChange')) {
          emitter.emit('visibleRangeChange', {
            from: info.fromTime,
            to: info.toTime,
            source: eventSource.current()
          })
        }
      }

      const edgeKey = historyEdgeKey(info, candles)
      if (!edgeKey) {
        // Scrolled away from the oldest candle — re-arm the edge callback.
        if (info && !info.atStart) reportedEdgeKeyRef.current = null
        return
      }
      if (edgeKey === reportedEdgeKeyRef.current) return
      reportedEdgeKeyRef.current = edgeKey
      if (info) onReachHistoryEdgeRef.current?.(info)
    }

    chart.timeScale().subscribeVisibleLogicalRangeChange(handleVisibleLogicalRangeChange)

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) {
        chart.applyOptions({ width, height })
      }
      attachPriceScaleObserver()
    })

    observer.observe(container)

    return () => {
      observer.disconnect()
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(handleVisibleLogicalRangeChange)
      priceScaleObserverRef.current?.disconnect()
      priceScaleObserverRef.current = null
      priceScaleCellRef.current = null
      overlaySeriesRef.current.clear()
      overlayCursorRef.current.clear()
      bandFillRef.current.clear()
      leftScaleRef.current = false
      levelLineRef.current.clear()
      oscillatorSizedRef.current.clear()
      fixedScaleKeysRef.current.clear()
      histogramSeriesRef.current.clear()
      dotPlotRef.current.clear()
      studyDrawingRef.current.clear()
      studyTableRef.current.clear()
      studyCandleRef.current.clear()
      markersRef.current = null
      watermarkRef.current = null
      imageWatermarkRef.current = null
      setChartReady(null)
      chart.remove()
      onChartReadyRef.current?.(null)
      chartRef.current = null
      seriesRef.current = null
    }
  }, [])

  // Swap the series in place when the chart type changes so the crosshair,
  // price scale, markers, and drawing overlay all keep working.
  useEffect(() => {
    const chart = chartRef.current
    const previous = seriesRef.current
    if (!chart) return
    if (seriesTypeRef.current === chartType) return

    const data = candles

    const series = addSeries(chart, chartType, pricePrecisionRef.current, palette)
    seriesTypeRef.current = chartType
    seriesRef.current = series

    if (chartType === 'heikinashi') {
      const ha = toHeikinAshi(data)
      haLastRef.current = ha.length > 0 ? ha[ha.length - 1] : null
      haPrevRef.current = ha.length > 1 ? ha[ha.length - 2] : null
    } else {
      haLastRef.current = null
      haPrevRef.current = null
    }

    series.setData(applyBarColors(chartType, buildSeriesData(chartType, data), barColorsRef.current) as never)
    rangeCandlesRef.current = data
    reportedEdgeKeyRef.current = null

    markersRef.current = createSeriesMarkers(series, [])
    applyTradeMarkers()

    if (previous) {
      chart.removeSeries(previous)
    }

    setChartReady({ chart, series })

    if (data.length) {
      requestAnimationFrame(() => {
        if (chartRef.current !== chart || seriesRef.current !== series) return
        const autoScale = chartStores.chartSettings.getState().priceScale.autoScale
        series.priceScale().applyOptions({ autoScale })
        chart.priceScale('right').applyOptions({ autoScale })
        focusLatestCandle(chart, data.length)
      })
    }
  }, [chartType])

  // Keep the text watermark in sync with the selected symbol and theme.
  useEffect(() => {
    const watermark = watermarkRef.current
    if (!watermark) return
    watermark.applyOptions({
      lines: [
        {
          text: symbol || '',
          color: palette.watermark,
          fontSize: 72,
          fontFamily: UI_FONT_STACK,
          fontStyle: '600'
        }
      ]
    })
  }, [symbol, palette.watermark])

  useEffect(() => {
    imageWatermarkRef.current?.setImage(watermarkUrl ?? null)
  }, [watermarkUrl, chartReady])

  // Apply theme + chart settings to the chart, scales, and crosshair.
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const stored = chartStores.chartSettings.getState()
    const settings = {
      ...stored,
      crosshair: mergeCrosshairSettings(stored.crosshair, appearance.crosshair)
    }
    const scales = priceScaleVisibility(hidePriceValues, leftScaleRef.current)
    chart.applyOptions({
      ...chartThemeOptions(palette, fontSize),
      rightPriceScale: {
        visible: scales.right,
        borderColor: palette.scaleBorder,
        mode: settings.priceScale.mode,
        invertScale: settings.priceScale.invertScale,
        autoScale: settings.priceScale.autoScale
      },
      leftPriceScale: { visible: scales.left, borderColor: palette.scaleBorder },
      timeScale: {
        borderColor: palette.scaleBorder,
        timeVisible: settings.timeScale.timeVisible,
        secondsVisible: settings.timeScale.secondsVisible,
        tickMarkFormatter: chartTickMarkFormatter(settings.timezone)
      },
      localization: chartLocalization(settings.timezone, settings.timeScale.secondsVisible),
      crosshair: {
        mode: settings.crosshair.mode,
        vertLine: {
          color: palette.crosshairColor,
          style: settings.crosshair.lineStyle,
          width: settings.crosshair.lineWidth,
          visible: settings.crosshair.visible,
          labelVisible: settings.crosshair.labelVisible
        },
        horzLine: {
          color: palette.crosshairColor,
          style: settings.crosshair.lineStyle,
          width: settings.crosshair.lineWidth,
          visible: settings.crosshair.visible,
          labelVisible: settings.crosshair.labelVisible
        }
      }
    })
  }, [theme, chartSettings, palette, chartStores, appearance, fontSize, hidePriceValues])

  // Keep the main series colors in sync with the chart settings.
  useEffect(() => {
    const series = seriesRef.current
    if (!series) return
    series.applyOptions({
      upColor: palette.upColor,
      downColor: palette.downColor,
      borderUpColor: palette.borderUpColor,
      borderDownColor: palette.borderDownColor,
      wickUpColor: palette.wickUpColor,
      wickDownColor: palette.wickDownColor,
      color: palette.lineColor
    } as never)
  }, [palette])

  useEffect(() => {
    const format = toChartPriceFormat(pricePrecision)
    seriesRef.current?.applyOptions({ priceFormat: format })
    for (const [key, overlay] of overlaySeriesRef.current) {
      if (fixedScaleKeysRef.current.has(key)) continue
      overlay.applyOptions({ priceFormat: format })
    }
    for (const [key, overlay] of histogramSeriesRef.current) {
      if (fixedScaleKeysRef.current.has(key)) continue
      overlay.applyOptions({ priceFormat: format })
    }
  }, [pricePrecision])

  // `syncOn: 'revision'` drops data and tick from the deps so only an explicit
  // revision (or symbol) change re-applies the series.
  const dataKey = syncOn === 'data' ? candles : null
  const tickKey = syncOn === 'data' ? currentCandle : null
  useEffect(() => {
    if (sync?.kind === 'append' && currentCandle) {
      if (!append(currentCandle)) reset(candles, { fitContent: false })
      return
    }
    reset(candles, { fitContent: sync?.fitContent !== false })
  }, [syncOn, dataKey, tickKey, symbol, sync?.kind, sync?.revision])

  useEffect(() => {
    syncOverlays(overlays)
    // chartType: markers, backgrounds and bar colors live on the candle series, which a type change replaces.
  }, [overlays, indicatorStyles, chartType])

  // Keep the visible-range handler reading the series currently on the chart.
  useEffect(() => {
    rangeCandlesRef.current = candles
  }, [candles])

  useEffect(() => {
    rangeIntervalRef.current = TIMEFRAMES[timeframe]?.seconds ?? 60
  }, [timeframe])

  // Scroll a requested UTC time into view. Declared after the effects that keep
  // the range refs current so a focus arriving with new data uses that series.
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || !focus) return undefined

    const bars = rangeCandlesRef.current
    const interval = rangeIntervalRef.current
    const saved =
      focus.from != null && focus.to != null
        ? logicalRangeForVisibleTimes(focus.from, focus.to, bars, interval)
        : null
    const range = saved ?? focusRangeForTime(focus.time, bars, interval, currentFocusBars(chart))
    if (!range) return undefined

    const gen = ++viewportGenRef.current
    const apply = (): void => {
      if (viewportGenRef.current !== gen) return
      if (chartRef.current !== chart) return
      chart.timeScale().setVisibleLogicalRange(range)
    }
    // The series reset above also focuses on this commit. Run after it, then
    // again on the next frame so layout has a width.
    apply()
    const frame = requestAnimationFrame(apply)
    return () => cancelAnimationFrame(frame)
  }, [focus?.revision])

  function applyTradeMarkers(): void {
    const markersApi = markersRef.current
    if (!markersApi) return
    const knownTimes = new Set(candles.map((c) => c.time))
    const sorted = markers
      .filter((m) => knownTimes.has(m.time))
      .sort((a, b) => a.time - b.time) as SeriesMarker<Time>[]
    markersApi.setMarkers(sorted)
  }

  useEffect(() => {
    applyTradeMarkers()
  }, [markers, candles])

  const empty = candles.length === 0
  const lastCandleTime = candles[candles.length - 1]?.time ?? null
  const studyCursor = useMemo<StudyCursorValue>(
    () => ({
      overlays: overlays.filter((item): item is StudyOverlay => item.type === 'study'),
      pricePrecision,
      lastTime: currentCandle?.time ?? lastCandleTime,
      cursor: cursorStoreRef.current
    }),
    [overlays, pricePrecision, currentCandle?.time, lastCandleTime]
  )
  // The pane narrows when the price scale widens, so a time scale size change covers both.
  useEffect(() => {
    const chart = chartReady?.chart
    if (!chart) return
    const measure = (): void => {
      try {
        const width = chart.priceScale('right').width()
        setRightScaleWidth((prev) => (prev === width ? prev : width))
      } catch {
        // chart removed
      }
    }
    measure()
    const timeScale = chart.timeScale()
    timeScale.subscribeSizeChange(measure)
    return () => {
      try {
        timeScale.unsubscribeSizeChange(measure)
      } catch {
        // chart removed
      }
    }
  }, [chartReady])
  const smcOverlay = overlays.find((item) => item.type === 'smc')
  const smcScene = smcOverlay?.type === 'smc' ? smcOverlay.scene : null

  return (
    <div style={FILL}>
      <div ref={containerRef} style={FILL} />
      {chartReady && (
        <ChartAppearanceContext.Provider value={appearance}>
        <StudyCursorContext.Provider value={studyCursor}>
          {(showOhlcLegend || legend != null) && (
            <div style={legendStyle}>
              {showOhlcLegend && (
                <OhlcLegend
                  chart={chartReady.chart}
                  series={chartReady.series}
                  candles={candles}
                  pricePrecision={pricePrecision}
                  theme={theme}
                  hideValues={hidePriceValues}
                />
              )}
              <LegendPaneContext.Provider value={legendPane}>{legend}</LegendPaneContext.Provider>
            </div>
          )}
          {paneLegend != null && oscillatorIds.length > 0 && containerRef.current && (
            <PaneLegendSlots
              chart={chartReady.chart}
              container={containerRef.current}
              oscillatorIds={oscillatorIds}
              paneOf={legendPane.paneOf}
              content={paneLegend}
              scale={chartLegendScale(layout)}
            />
          )}
          {smcScene && (
            <SmcOverlay
              chart={chartReady.chart}
              series={chartReady.series}
              paneTimeframe={timeframe}
              paneCandles={candles}
              scene={smcScene}
            />
          )}
          <PointPickBanner store={chartStores.chartInteraction} container={containerRef.current} />
          <ChartLayers
            chart={chartReady.chart}
            series={chartReady.series}
            theme={theme}
            timeframe={timeframe}
            candles={candles}
            currentCandle={currentCandle}
            pricePrecision={pricePrecision}
          >
            {children}
          </ChartLayers>
        </StudyCursorContext.Provider>
        </ChartAppearanceContext.Provider>
      )}
      {empty && (
        <div style={{ ...EMPTY_STYLE, background: EMPTY_BACKGROUND[theme] }}>
          {emptyMessage}
        </div>
      )}
    </div>
  )
}

