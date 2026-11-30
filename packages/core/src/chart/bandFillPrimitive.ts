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

export type BandFillBar = {
  time: number
  upper: number
  lower: number
  color: string
}

export type BandFillPoint = {
  time: number
  value: number
}

export type BandFillSegment = {
  time: number
  color: string
}

type ViewPoint = {
  x: number
  upperY: number
  lowerY: number
  color: string
}

/** Pair two plots by time. Per-bar `segments` override the fill color. */
export function alignBandBars(
  from: readonly BandFillPoint[],
  to: readonly BandFillPoint[],
  color: string,
  segments?: readonly BandFillSegment[]
): BandFillBar[] {
  const toByTime = new Map<number, number>()
  for (const point of to) toByTime.set(point.time, point.value)
  const colorByTime = new Map<number, string>()
  if (segments) {
    for (const segment of segments) colorByTime.set(segment.time, segment.color)
  }
  const bars: BandFillBar[] = []
  for (const point of from) {
    const other = toByTime.get(point.time)
    if (other == null || !Number.isFinite(point.value) || !Number.isFinite(other)) continue
    bars.push({
      time: point.time,
      upper: Math.max(point.value, other),
      lower: Math.min(point.value, other),
      color: colorByTime.get(point.time) ?? color
    })
  }
  return bars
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

  constructor() {
    this._renderer = {
      draw: (target) => this.draw(target)
    }
    this._paneViews = [
      {
        zOrder: () => 'bottom',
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
      points.push({
        x,
        upperY: Math.min(yUpper, yLower),
        lowerY: Math.max(yUpper, yLower),
        color: bar.color
      })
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
        ctx.fillStyle = last.color
        ctx.fill()
      }
      const seed = points[0]
      if (!seed) return
      let run: ViewPoint[] = [seed]
      for (let i = 1; i < points.length; i += 1) {
        const point = points[i]
        const previous = points[i - 1]
        if (!point || !previous) continue
        if (point.color !== previous.color) {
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
