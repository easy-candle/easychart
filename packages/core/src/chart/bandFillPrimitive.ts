import type {
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  SeriesType,
  Time
} from 'lightweight-charts'

/** A vertical gradient: `topColor` at `topValue`, `bottomColor` at `bottomValue`. */
export type BandFillGradient = {
  topValue: number
  bottomValue: number
  topColor: string
  bottomColor: string
}

export type BandFillBar = {
  time: number
  upper: number
  lower: number
  color: string
  /** Paint instead of `color`. */
  gradient?: BandFillGradient
  /** The bar before had no value on one of the plots: the fill stops there. */
  breakBefore?: boolean
}

export type BandFillPoint = {
  time: number
  value: number
}

export type BandFillSegment = {
  time: number
  color: string
  gradient?: BandFillGradient
}

export type BandFillOptions = {
  /** Paint of bars without a segment, instead of the color. */
  gradient?: BandFillGradient
  /** Stop the fill where either plot has no value, instead of joining across. */
  breakAtGaps?: boolean
}

type ViewGradient = { topY: number; bottomY: number; topColor: string; bottomColor: string }

type ViewPoint = {
  x: number
  upperY: number
  lowerY: number
  color: string
  gradient?: ViewGradient
  breakBefore?: boolean
}

/** Pair two plots by time. Per-bar `segments` override the fill color (or gradient). */
export function alignBandBars(
  from: readonly BandFillPoint[],
  to: readonly BandFillPoint[],
  color: string,
  segments?: readonly BandFillSegment[],
  options: BandFillOptions = {}
): BandFillBar[] {
  const toByTime = new Map<number, number>()
  for (const point of to) toByTime.set(point.time, point.value)
  const segmentByTime = new Map<number, BandFillSegment>()
  if (segments) {
    for (const segment of segments) segmentByTime.set(segment.time, segment)
  }
  const bars: BandFillBar[] = []
  let gap = false
  for (const point of from) {
    const other = toByTime.get(point.time)
    if (other == null || !Number.isFinite(point.value) || !Number.isFinite(other)) {
      gap = bars.length > 0
      continue
    }
    const segment = segmentByTime.get(point.time)
    const gradient = segment ? segment.gradient : options.gradient
    const bar: BandFillBar = {
      time: point.time,
      upper: Math.max(point.value, other),
      lower: Math.min(point.value, other),
      color: segment?.color ?? color
    }
    if (gradient) bar.gradient = gradient
    if (gap && options.breakAtGaps) bar.breakBefore = true
    gap = false
    bars.push(bar)
  }
  return bars
}

function sameGradient(a: ViewGradient | undefined, b: ViewGradient | undefined): boolean {
  if (!a || !b) return a === b
  return a.topY === b.topY && a.bottomY === b.bottomY && a.topColor === b.topColor && a.bottomColor === b.bottomColor
}

/**
 * Fills the area between two price plots. Attach it to one of those line series
 * so the fill shares that series' price scale.
 */
export class BandFillPrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null
  private _series: ISeriesApi<SeriesType, Time> | null = null
  private _requestUpdate: (() => void) | null = null
  private _bars: BandFillBar[] = []
  private _visible = true
  private _points: ViewPoint[] = []
  private readonly _renderer: IPrimitivePaneRenderer
  private readonly _paneViews: readonly IPrimitivePaneView[]

  /** `bottom` draws under every series of the pane; `normal` with its host series. */
  constructor(zOrder: 'bottom' | 'normal' = 'bottom') {
    this._renderer = {
      draw: (target) => this.draw(target)
    }
    this._paneViews = [
      {
        zOrder: () => zOrder,
        renderer: () => (this._points.length >= 2 ? this._renderer : null)
      }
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

  setBars(bars: BandFillBar[], visible = true): void {
    this._bars = bars
    this._visible = visible
    this._requestUpdate?.()
  }

  updateAllViews(): void {
    this._points = this._visible ? this.project() : []
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this._paneViews
  }

  private project(): ViewPoint[] {
    const chart = this._chart
    const series = this._series
    if (!chart || !series) return []
    const timeScale = chart.timeScale()
    const points: ViewPoint[] = []
    for (const bar of this._bars) {
      const x = timeScale.timeToCoordinate(bar.time as Time)
      const yUpper = series.priceToCoordinate(bar.upper)
      const yLower = series.priceToCoordinate(bar.lower)
      if (x == null || yUpper == null || yLower == null) continue
      const point: ViewPoint = {
        x,
        upperY: Math.min(yUpper, yLower),
        lowerY: Math.max(yUpper, yLower),
        color: bar.color
      }
      if (bar.breakBefore) point.breakBefore = true
      const gradient = bar.gradient
      if (gradient) {
        const topY = series.priceToCoordinate(gradient.topValue)
        const bottomY = series.priceToCoordinate(gradient.bottomValue)
        if (topY != null && bottomY != null) {
          point.gradient = { topY, bottomY, topColor: gradient.topColor, bottomColor: gradient.bottomColor }
        }
      }
      points.push(point)
    }
    return points
  }

  private draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const points = this._points
    if (points.length < 2) return
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context
      const horizontal = scope.horizontalPixelRatio
      const vertical = scope.verticalPixelRatio
      const paint = (run: ViewPoint[]): void => {
        const first = run[0]
        const last = run[run.length - 1]
        if (!first || !last || run.length < 2) return
        ctx.beginPath()
        ctx.moveTo(first.x * horizontal, first.upperY * vertical)
        for (let i = 1; i < run.length; i += 1) {
          const point = run[i]
          if (!point) continue
          ctx.lineTo(point.x * horizontal, point.upperY * vertical)
        }
        for (let i = run.length - 1; i >= 0; i -= 1) {
          const point = run[i]
          if (!point) continue
          ctx.lineTo(point.x * horizontal, point.lowerY * vertical)
        }
        ctx.closePath()
        const gradient = last.gradient
        if (gradient && gradient.topY !== gradient.bottomY) {
          const paint = ctx.createLinearGradient(0, gradient.topY * vertical, 0, gradient.bottomY * vertical)
          paint.addColorStop(0, gradient.topColor)
          paint.addColorStop(1, gradient.bottomColor)
          ctx.fillStyle = paint
        } else {
          ctx.fillStyle = gradient ? gradient.topColor : last.color
        }
        ctx.fill()
      }
      const seed = points[0]
      if (!seed) return
      let run: ViewPoint[] = [seed]
      for (let i = 1; i < points.length; i += 1) {
        const point = points[i]
        const previous = points[i - 1]
        if (!point || !previous) continue
        if (point.breakBefore) {
          paint(run)
          run = [point]
        } else if (point.color !== previous.color || !sameGradient(point.gradient, previous.gradient)) {
          paint(run)
          run = [previous, point]
        } else {
          run.push(point)
        }
      }
      paint(run)
    })
  }
}
