import type {
  AutoscaleInfo,
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  Logical,
  SeriesAttachedParameter,
  SeriesType,
  Time
} from 'lightweight-charts'
import type { Candle } from '../candleUtils'
import type { StudyCandlePlot, StudyOhlcPoint } from '../indicators/studyTypes'
import { KeyedDrawingCache, type KeyedSyncResult } from './keyedDrawingCache'

export const STUDY_CANDLE_UP_COLOR = '#26A69A'
export const STUDY_CANDLE_DOWN_COLOR = '#EF5350'

export type StudyCandlePrimitiveOptions = {
  /** The chart's candles: study points are drawn on the bar with the same time. */
  timeline?: () => { candles: Candle[] } | null
  /** Let the plots widen the price scale. Default true. */
  autoscale?: boolean
}

/** Points of one plot by bar time, built once and extended as bars are added. */
export type CandleTimeIndex = {
  data: readonly StudyOhlcPoint[]
  byTime: Map<number, StudyOhlcPoint>
  /** Points indexed by the last update (the rest were reused). */
  indexed: number
}

function isDrawable(point: StudyOhlcPoint | undefined): point is StudyOhlcPoint {
  return (
    point != null &&
    Number.isFinite(point.open) &&
    Number.isFinite(point.high) &&
    Number.isFinite(point.low) &&
    Number.isFinite(point.close)
  )
}

/**
 * Index `data` by time, reusing `previous` when `data` keeps its points as the same objects: only
 * points after the last unchanged one are indexed again (a replay step that adds or changes the
 * last bar costs one point). `previous` must not be used afterwards.
 */
export function indexCandlePoints(
  data: readonly StudyOhlcPoint[],
  previous?: CandleTimeIndex
): CandleTimeIndex {
  if (previous && previous.data === data) return { ...previous, indexed: 0 }
  let reuse = 0
  if (previous && previous.data.length && data.length && previous.data[0] === data[0]) {
    let at = Math.min(previous.data.length, data.length) - 1
    while (at > 0 && previous.data[at] !== data[at]) at -= 1
    reuse = at + 1
  }
  if (!previous || reuse === 0) {
    const byTime = new Map<number, StudyOhlcPoint>()
    for (const point of data) byTime.set(point.time, point)
    return { data, byTime, indexed: data.length }
  }
  const byTime = previous.byTime
  for (let index = reuse; index < previous.data.length; index += 1) {
    const old = previous.data[index] as StudyOhlcPoint
    if (byTime.get(old.time) === old) byTime.delete(old.time)
  }
  // An earlier point with the same time as a removed one shows again.
  for (let index = previous.data.length - 1; index >= reuse; index -= 1) {
    const old = previous.data[index] as StudyOhlcPoint
    if (byTime.has(old.time)) continue
    for (let back = reuse - 1; back >= 0; back -= 1) {
      const point = data[back] as StudyOhlcPoint
      if (point.time === old.time) {
        byTime.set(point.time, point)
        break
      }
    }
  }
  for (let index = reuse; index < data.length; index += 1) {
    const point = data[index] as StudyOhlcPoint
    byTime.set(point.time, point)
  }
  return { data, byTime, indexed: data.length - reuse }
}

/** A price inside the last drawable bar of the first visible plot (for a host series value). */
export function candlePlotsAnchorPrice(plots: readonly StudyCandlePlot[] | undefined): number | null {
  for (const plot of plots ?? []) {
    if (plot.visible === false) continue
    for (let index = plot.data.length - 1; index >= 0; index -= 1) {
      const point = plot.data[index]
      if (isDrawable(point)) return (point.high + point.low) / 2
    }
  }
  return null
}

/** Body width in device pixels for a bar spacing, as wide as Lightweight Charts draws candles. */
export function candleBodyWidth(spacingPx: number, wickPx: number): number {
  let width = Math.max(1, Math.floor(spacingPx * 0.8))
  if (spacingPx >= 2.5 && width >= spacingPx) width = Math.floor(spacingPx) - 1
  width = Math.max(wickPx, width)
  // Same parity as the wick, so the wick sits in the middle.
  if ((width - wickPx) % 2 !== 0) width -= 1
  return Math.max(wickPx, width)
}

type DrawnBar = {
  x: number
  open: number
  high: number
  low: number
  close: number
  body: string
  wick: string
  border: string
}

type DrawnPlot = { style: StudyCandlePlot['style']; bars: DrawnBar[] }

/**
 * Candles and OHLC bars of one overlay on the bars of the chart, under (`layer: 'below'`) or over
 * the host series. Plots are kept by id; a plot whose `data` keeps its earlier points as the same
 * objects is indexed only from the first changed point.
 */
export class StudyCandlePrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null
  private _series: ISeriesApi<SeriesType, Time> | null = null
  private _requestUpdate: (() => void) | null = null
  private readonly _timeline: StudyCandlePrimitiveOptions['timeline']
  private readonly _autoscale: boolean
  private readonly _plots = new KeyedDrawingCache<StudyCandlePlot, CandleTimeIndex>((plot, previous) =>
    indexCandlePoints(plot.data, previous)
  )
  private _below: DrawnPlot[] = []
  private _above: DrawnPlot[] = []
  private _spacing = 0
  private readonly _belowRenderer: IPrimitivePaneRenderer
  private readonly _aboveRenderer: IPrimitivePaneRenderer
  private readonly _paneViews: readonly IPrimitivePaneView[]

  constructor(options: StudyCandlePrimitiveOptions = {}) {
    this._timeline = options.timeline
    this._autoscale = options.autoscale !== false
    this._belowRenderer = { draw: () => undefined, drawBackground: (target) => this.drawLayer(target, this._below) }
    this._aboveRenderer = { draw: (target) => this.drawLayer(target, this._above) }
    this._paneViews = [
      { zOrder: () => 'bottom', renderer: () => (this._below.length ? this._belowRenderer : null) },
      { zOrder: () => 'normal', renderer: () => (this._above.length ? this._aboveRenderer : null) }
    ]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this._chart = param.chart
    this._series = param.series
    this._requestUpdate = param.requestUpdate
  }

  detached(): void {
    this._chart = null
    this._series = null
    this._requestUpdate = null
  }

  /** Replace the plots. Returns what changed; a redraw is asked for only when something did. */
  setPlots(plots: readonly StudyCandlePlot[] | null | undefined): KeyedSyncResult {
    const result = this._plots.sync(plots)
    if (result.added || result.updated || result.removed) this._requestUpdate?.()
    return result
  }

  get count(): number {
    return this._plots.size
  }

  /** Points indexed by the last update of a plot (0 when it was unchanged or is unknown). */
  indexedPoints(id: string): number {
    return this._plots.get(id)?.prepared.indexed ?? 0
  }

  private candles(): Candle[] {
    return this._timeline?.()?.candles ?? []
  }

  updateAllViews(): void {
    this._below = []
    this._above = []
    const chart = this._chart
    const series = this._series
    if (!chart || !series || this._plots.size === 0) return
    const candles = this.candles()
    const timeScale = chart.timeScale()
    const range = timeScale.getVisibleLogicalRange()
    if (!candles.length || !range) return
    const x0 = timeScale.logicalToCoordinate(0 as Logical)
    const x1 = timeScale.logicalToCoordinate(1 as Logical)
    if (x0 == null || x1 == null) return
    const unit = x1 - x0
    this._spacing = unit
    const from = Math.max(0, Math.floor(range.from) - 1)
    const to = Math.min(candles.length - 1, Math.ceil(range.to) + 1)
    for (const { item, prepared } of this._plots.entries()) {
      if (item.visible === false) continue
      const up = item.upColor ?? STUDY_CANDLE_UP_COLOR
      const down = item.downColor ?? STUDY_CANDLE_DOWN_COLOR
      const bars: DrawnBar[] = []
      for (let index = from; index <= to; index += 1) {
        const candle = candles[index] as Candle
        const point = prepared.byTime.get(candle.time)
        if (!isDrawable(point)) continue
        const open = series.priceToCoordinate(point.open)
        const high = series.priceToCoordinate(point.high)
        const low = series.priceToCoordinate(point.low)
        const close = series.priceToCoordinate(point.close)
        if (open == null || high == null || low == null || close == null) continue
        const body = point.color ?? (point.close >= point.open ? up : down)
        bars.push({
          x: x0 + unit * index,
          open,
          high,
          low,
          close,
          body,
          wick: point.wickColor ?? item.wickColor ?? body,
          border: point.borderColor ?? item.borderColor ?? body
        })
      }
      if (!bars.length) continue
      ;(item.layer === 'below' ? this._below : this._above).push({ style: item.style, bars })
    }
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this._paneViews
  }

  autoscaleInfo(start: Logical, end: Logical): AutoscaleInfo | null {
    if (!this._autoscale || this._plots.size === 0) return null
    const candles = this.candles()
    const from = Math.max(0, Math.floor(start))
    const to = Math.min(candles.length - 1, Math.ceil(end))
    let min = Infinity
    let max = -Infinity
    for (const { item, prepared } of this._plots.entries()) {
      if (item.visible === false) continue
      for (let index = from; index <= to; index += 1) {
        const point = prepared.byTime.get((candles[index] as Candle).time)
        if (!isDrawable(point)) continue
        const lo = Math.min(point.low, point.open, point.close, point.high)
        const hi = Math.max(point.low, point.open, point.close, point.high)
        if (lo < min) min = lo
        if (hi > max) max = hi
      }
    }
    return min <= max ? { priceRange: { minValue: min, maxValue: max } } : null
  }

  private drawLayer(target: Parameters<IPrimitivePaneRenderer['draw']>[0], plots: readonly DrawnPlot[]): void {
    target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio: hpr, verticalPixelRatio: vpr }) => {
      const spacing = this._spacing * hpr
      for (const plot of plots) {
        if (plot.style === 'bar') drawBars(ctx, plot.bars, spacing, hpr, vpr)
        else drawCandles(ctx, plot.bars, spacing, hpr, vpr)
      }
    })
  }
}

function setFill(ctx: CanvasRenderingContext2D, color: string): void {
  if (ctx.fillStyle !== color) ctx.fillStyle = color
}

function drawCandles(
  ctx: CanvasRenderingContext2D,
  bars: readonly DrawnBar[],
  spacing: number,
  hpr: number,
  vpr: number
): void {
  const wickWidth = Math.max(1, Math.floor(hpr))
  const bodyWidth = candleBodyWidth(spacing, wickWidth)
  const borderWidth = Math.max(1, Math.floor(hpr))
  const showWicks = spacing >= 1
  for (const bar of bars) {
    const wickLeft = Math.round(bar.x * hpr) - Math.floor(wickWidth / 2)
    const top = Math.round(Math.min(bar.open, bar.close) * vpr)
    const bottom = Math.max(top + 1, Math.round(Math.max(bar.open, bar.close) * vpr))
    if (showWicks) {
      const high = Math.round(bar.high * vpr)
      const low = Math.max(high + 1, Math.round(bar.low * vpr))
      setFill(ctx, bar.wick)
      ctx.fillRect(wickLeft, high, wickWidth, low - high)
    }
    const left = wickLeft - (bodyWidth - wickWidth) / 2
    const hasBorder = bar.border !== bar.body && bodyWidth > borderWidth * 2
    setFill(ctx, hasBorder ? bar.border : bar.body)
    ctx.fillRect(left, top, bodyWidth, bottom - top)
    if (hasBorder && bottom - top > borderWidth * 2) {
      setFill(ctx, bar.body)
      ctx.fillRect(left + borderWidth, top + borderWidth, bodyWidth - borderWidth * 2, bottom - top - borderWidth * 2)
    }
  }
}

function drawBars(
  ctx: CanvasRenderingContext2D,
  bars: readonly DrawnBar[],
  spacing: number,
  hpr: number,
  vpr: number
): void {
  const lineWidth = Math.max(1, Math.min(Math.floor(hpr * 2), Math.floor(spacing / 6)))
  const tick = Math.max(lineWidth, Math.floor(spacing * 0.4))
  for (const bar of bars) {
    const left = Math.round(bar.x * hpr) - Math.floor(lineWidth / 2)
    const high = Math.round(bar.high * vpr)
    const low = Math.max(high + 1, Math.round(bar.low * vpr))
    setFill(ctx, bar.body)
    ctx.fillRect(left, high, lineWidth, low - high)
    if (spacing < 3) continue
    const open = Math.round(bar.open * vpr - lineWidth / 2)
    const close = Math.round(bar.close * vpr - lineWidth / 2)
    ctx.fillRect(left - tick, open, tick, lineWidth)
    ctx.fillRect(left + lineWidth, close, tick, lineWidth)
  }
}
