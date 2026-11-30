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
}

type ViewDot = {
  x: number
  y: number
}

/** Draws Parabolic SAR as dots on the series price scale. */
export class DotPlotPrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null
  private _series: ISeriesApi<SeriesType, Time> | null = null
  private _requestUpdate: (() => void) | null = null
  private _points: DotPlotPoint[] = []
  private _dots: ViewDot[] = []
  private _color = '#2962FF'
  private _visible = true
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

  setDots(points: DotPlotPoint[], color: string, visible = true): void {
    this._points = points
    this._color = color
    this._visible = visible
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
      const x = timeScale.timeToCoordinate(point.time as Time)
      const y = series.priceToCoordinate(point.value)
      if (x == null || y == null || !Number.isFinite(point.value)) continue
      dots.push({ x, y })
    }
    return dots
  }

  private draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const dots = this._dots
    if (!dots.length) return
    const color = this._color
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context
      const horizontal = scope.horizontalPixelRatio
      const vertical = scope.verticalPixelRatio
      const radius = 2.5 * horizontal
      ctx.fillStyle = color
      for (const dot of dots) {
        ctx.beginPath()
        ctx.arc(dot.x * horizontal, dot.y * vertical, radius, 0, Math.PI * 2)
        ctx.fill()
      }
    })
  }
}
