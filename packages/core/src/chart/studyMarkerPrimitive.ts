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
import type { StudyMarker, StudyMarkerShape, StudyMarkerSize } from '../indicators/studyTypes'

/** Shape height in CSS pixels. */
export const MARKER_SIZE_PX: Record<StudyMarkerSize, number> = {
  tiny: 6,
  small: 9,
  normal: 12,
  large: 18,
  huge: 26
}

/** Space between the bar (or the previous mark) and a mark. */
const GAP = 3
const FONT_PX = 11
const LINE_PX = 13

export type PlacedMarker = {
  marker: StudyMarker
  /** Centre of the shape, CSS pixels. */
  x: number
  y: number
  size: number
  /** Top of the first text line (text is centred on `x`), or null without text. */
  textY: number | null
}

/**
 * Place marks on screen. `above` marks stack upward from their anchor, `below` marks downward; marks
 * on the same bar and side do not overlap. Text sits on the outer side of the shape.
 */
export function placeMarkers(
  markers: readonly StudyMarker[],
  project: (marker: StudyMarker) => { x: number; y: number } | null
): PlacedMarker[] {
  const placed: PlacedMarker[] = []
  /** Outer edge reached so far, per bar and side. */
  const edges = new Map<string, number>()
  for (const marker of markers) {
    if (!Number.isFinite(marker.price)) continue
    const point = project(marker)
    if (!point) continue
    const hasShape = marker.shape !== 'none'
    const size = hasShape ? MARKER_SIZE_PX[marker.size ?? 'normal'] : 0
    const lines = marker.text ? marker.text.split('\n').length : 0
    const textHeight = lines * LINE_PX
    if (marker.position === 'absolute') {
      placed.push({ marker, x: point.x, y: point.y, size, textY: lines ? point.y + size / 2 + GAP : null })
      continue
    }
    const key = `${marker.time}:${marker.position}`
    const up = marker.position === 'above'
    const start = edges.get(key) ?? (up ? point.y - GAP : point.y + GAP)
    const total = size + (lines ? (hasShape ? GAP : 0) + textHeight : 0)
    // Shape nearest the bar, text beyond it.
    const shapeCentre = up ? start - size / 2 : start + size / 2
    let textY: number | null = null
    if (lines) textY = up ? start - total : start + size + (hasShape ? GAP : 0)
    placed.push({ marker, x: point.x, y: shapeCentre, size, textY })
    edges.set(key, up ? start - total - GAP : start + total + GAP)
  }
  return placed
}

/** Draw a marker shape centred on (x, y), `s` pixels tall, with the current fill and stroke. */
export function drawMarkerShape(ctx: CanvasRenderingContext2D, shape: StudyMarkerShape, x: number, y: number, s: number): void {
  const h = s / 2
  ctx.beginPath()
  switch (shape) {
    case 'circle':
      ctx.arc(x, y, h, 0, Math.PI * 2)
      ctx.fill()
      return
    case 'square':
      ctx.fillRect(x - h, y - h, s, s)
      return
    case 'diamond':
      ctx.moveTo(x, y - h)
      ctx.lineTo(x + h, y)
      ctx.lineTo(x, y + h)
      ctx.lineTo(x - h, y)
      ctx.closePath()
      ctx.fill()
      return
    case 'triangleUp':
      ctx.moveTo(x, y - h)
      ctx.lineTo(x + h, y + h)
      ctx.lineTo(x - h, y + h)
      ctx.closePath()
      ctx.fill()
      return
    case 'triangleDown':
      ctx.moveTo(x - h, y - h)
      ctx.lineTo(x + h, y - h)
      ctx.lineTo(x, y + h)
      ctx.closePath()
      ctx.fill()
      return
    case 'arrowUp':
    case 'arrowDown': {
      const d = shape === 'arrowUp' ? -1 : 1
      const shaft = s * 0.18
      ctx.moveTo(x, y + d * h)
      ctx.lineTo(x + h, y)
      ctx.lineTo(x + shaft, y)
      ctx.lineTo(x + shaft, y - d * h)
      ctx.lineTo(x - shaft, y - d * h)
      ctx.lineTo(x - shaft, y)
      ctx.lineTo(x - h, y)
      ctx.closePath()
      ctx.fill()
      return
    }
    case 'cross':
    case 'xcross': {
      const r = shape === 'cross' ? h : h * 0.8
      if (shape === 'cross') {
        ctx.moveTo(x - r, y)
        ctx.lineTo(x + r, y)
        ctx.moveTo(x, y - r)
        ctx.lineTo(x, y + r)
      } else {
        ctx.moveTo(x - r, y - r)
        ctx.lineTo(x + r, y + r)
        ctx.moveTo(x + r, y - r)
        ctx.lineTo(x - r, y + r)
      }
      ctx.stroke()
      return
    }
    case 'flag':
      ctx.moveTo(x - h * 0.6, y + h)
      ctx.lineTo(x - h * 0.6, y - h)
      ctx.lineTo(x + h, y - h * 0.5)
      ctx.lineTo(x - h * 0.6, y)
      ctx.closePath()
      ctx.fill()
      return
    case 'labelUp':
    case 'labelDown': {
      // A small tag pointing at the bar.
      const d = shape === 'labelUp' ? -1 : 1
      ctx.moveTo(x, y + d * h)
      ctx.lineTo(x + h * 0.4, y + d * h * 0.5)
      ctx.lineTo(x + h, y + d * h * 0.5)
      ctx.lineTo(x + h, y - d * h)
      ctx.lineTo(x - h, y - d * h)
      ctx.lineTo(x - h, y + d * h * 0.5)
      ctx.lineTo(x - h * 0.4, y + d * h * 0.5)
      ctx.closePath()
      ctx.fill()
      return
    }
    case 'none':
      return
  }
}

/** Shapes and characters on bars (Pine `plotshape`, `plotchar`, `plotarrow`). */
export class StudyMarkerPrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null
  private _series: ISeriesApi<SeriesType, Time> | null = null
  private _requestUpdate: (() => void) | null = null
  private _markers: StudyMarker[] = []
  private _placed: PlacedMarker[] = []
  private _visible = true
  private readonly _renderer: IPrimitivePaneRenderer
  private readonly _paneViews: readonly IPrimitivePaneView[]

  constructor() {
    this._renderer = { draw: (target) => this.draw(target) }
    this._paneViews = [
      {
        zOrder: () => 'top',
        renderer: () => (this._placed.length ? this._renderer : null)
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

  setMarkers(markers: StudyMarker[], visible = true): void {
    this._markers = markers
    this._visible = visible
    this._requestUpdate?.()
  }

  updateAllViews(): void {
    const chart = this._chart
    const series = this._series
    if (!chart || !series || !this._visible) {
      this._placed = []
      return
    }
    const timeScale = chart.timeScale()
    const width = timeScale.width()
    this._placed = placeMarkers(this._markers, (marker) => {
      const x = timeScale.timeToCoordinate(marker.time as Time)
      const y = series.priceToCoordinate(marker.price)
      if (x == null || y == null || x < -20 || x > width + 20) return null
      return { x, y }
    })
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this._paneViews
  }

  private draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context
      const hr = scope.horizontalPixelRatio
      const vr = scope.verticalPixelRatio
      ctx.lineWidth = Math.max(1, hr * 1.5)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.font = `${Math.round(FONT_PX * vr)}px sans-serif`
      for (const item of this._placed) {
        const { marker } = item
        ctx.fillStyle = marker.color
        ctx.strokeStyle = marker.color
        if (item.size) drawMarkerShape(ctx, marker.shape, item.x * hr, item.y * vr, item.size * vr)
        if (marker.text && item.textY != null) {
          ctx.fillStyle = marker.textColor ?? marker.color
          marker.text.split('\n').forEach((line, index) => {
            ctx.fillText(line, item.x * hr, (item.textY as number) * vr + index * LINE_PX * vr)
          })
        }
      }
    })
  }
}
