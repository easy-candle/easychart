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

export type DotPlotPoint = {
  time: number
  value: number
  /** Overrides the plot color for this dot. */
  color?: string
}

/** `circle` is a filled dot, `cross` a plus sign. */
export type DotShape = 'circle' | 'cross'

export type DotPlotOptions = {
  shape?: DotShape
  /** Line width of the plot; scales the mark. Defaults to 1. */
  size?: number
}

type ViewDot = {
  x: number
  y: number
  color: string
}

/** Radius in CSS pixels for a plot line width: 1 -> 2.5, growing with width. */
export function dotRadius(size = 1): number {
  return 1.5 + Math.max(1, size)
}

/** Draws dots or crosses on the series price scale (Parabolic SAR, Pine circles and cross plots). */
export class DotPlotPrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null
  private _series: ISeriesApi<SeriesType, Time> | null = null
  private _requestUpdate: (() => void) | null = null
  private _points: DotPlotPoint[] = []
  private _dots: ViewDot[] = []
  private _color = '#2962FF'
  private _visible = true
  private _shape: DotShape = 'circle'
  private _size = 1
  private readonly _renderer: IPrimitivePaneRenderer
  private readonly _paneViews: readonly IPrimitivePaneView[]

  constructor() {
    this._renderer = {
      draw: (target) => this.draw(target)
    }
    this._paneViews = [
      {
        zOrder: () => 'top',
        renderer: () => (this._dots.length ? this._renderer : null)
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

  setDots(points: DotPlotPoint[], color: string, visible = true, options: DotPlotOptions = {}): void {
    this._points = points
    this._color = color
    this._visible = visible
    this._shape = options.shape ?? 'circle'
    this._size = options.size ?? 1
    this._requestUpdate?.()
  }

  updateAllViews(): void {
    this._dots = this._visible ? this.project() : []
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this._paneViews
  }

  private project(): ViewDot[] {
    const chart = this._chart
    const series = this._series
    if (!chart || !series) return []
    const timeScale = chart.timeScale()
    const dots: ViewDot[] = []
    for (const point of this._points) {
      if (!Number.isFinite(point.value)) continue
      const x = timeScale.timeToCoordinate(point.time as Time)
      const y = series.priceToCoordinate(point.value)
      if (x == null || y == null) continue
      dots.push({ x, y, color: point.color ?? this._color })
    }
    return dots
  }

  private draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const dots = this._dots
    if (!dots.length) return
    const shape = this._shape
    const size = this._size
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context
      const horizontal = scope.horizontalPixelRatio
      const vertical = scope.verticalPixelRatio
      const radius = dotRadius(size) * horizontal
      ctx.lineWidth = Math.max(1, size) * horizontal
      for (const dot of dots) {
        const x = dot.x * horizontal
        const y = dot.y * vertical
        if (shape === 'cross') {
          ctx.strokeStyle = dot.color
          ctx.beginPath()
          ctx.moveTo(x - radius, y)
          ctx.lineTo(x + radius, y)
          ctx.moveTo(x, y - radius)
          ctx.lineTo(x, y + radius)
          ctx.stroke()
          continue
        }
        ctx.fillStyle = dot.color
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, Math.PI * 2)
        ctx.fill()
      }
    })
  }
}
