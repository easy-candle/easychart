import type {
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time
} from 'lightweight-charts'

export type BackgroundBar = {
  time: number
  color: string
}

export type BackgroundSpan = {
  /** Left edge in CSS pixels. */
  left: number
  width: number
  color: string
}

/**
 * Turn bar centres into spans that cover each bar's slot. Neighbouring bars of the same color merge
 * into one span, so translucent colors do not show seams.
 */
export function backgroundSpans(bars: readonly { x: number; color: string }[], barSpacing: number): BackgroundSpan[] {
  const spans: BackgroundSpan[] = []
  const half = barSpacing / 2
  for (const bar of bars) {
    const left = bar.x - half
    const last = spans[spans.length - 1]
    if (last && last.color === bar.color && Math.abs(last.left + last.width - left) < 0.5) {
      last.width = bar.x + half - last.left
      continue
    }
    spans.push({ left, width: barSpacing, color: bar.color })
  }
  return spans
}

/** Per-bar background colors behind the series, the full height of its pane (Pine `bgcolor`). */
export class BackgroundPrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null
  private _requestUpdate: (() => void) | null = null
  private _bars: BackgroundBar[] = []
  private _spans: BackgroundSpan[] = []
  private readonly _renderer: IPrimitivePaneRenderer
  private readonly _paneViews: readonly IPrimitivePaneView[]

  constructor() {
    this._renderer = {
      draw: () => undefined,
      drawBackground: (target) => this.draw(target)
    }
    this._paneViews = [
      {
        zOrder: () => 'bottom',
        renderer: () => (this._spans.length ? this._renderer : null)
      }
    ]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this._chart = param.chart
    this._requestUpdate = param.requestUpdate
  }

  detached(): void {
    this._chart = null
    this._requestUpdate = null
  }

  setBars(bars: BackgroundBar[]): void {
    this._bars = bars
    this._requestUpdate?.()
  }

  updateAllViews(): void {
    const chart = this._chart
    if (!chart || !this._bars.length) {
      this._spans = []
      return
    }
    const timeScale = chart.timeScale()
    const positioned: { x: number; color: string }[] = []
    for (const bar of this._bars) {
      const x = timeScale.timeToCoordinate(bar.time as Time)
      if (x != null) positioned.push({ x, color: bar.color })
    }
    this._spans = backgroundSpans(positioned, timeScale.options().barSpacing)
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this._paneViews
  }

  private draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context
      const ratio = scope.horizontalPixelRatio
      const height = scope.bitmapSize.height
      for (const span of this._spans) {
        ctx.fillStyle = span.color
        const left = Math.round(span.left * ratio)
        const right = Math.round((span.left + span.width) * ratio)
        ctx.fillRect(left, 0, right - left, height)
      }
    })
  }
}
