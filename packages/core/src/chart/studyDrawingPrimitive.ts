import type {
  AutoscaleInfo,
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  Logical,
  MouseEventParams,
  SeriesAttachedParameter,
  SeriesType,
  Time
} from 'lightweight-charts'
import { findIndexAtOrBefore, type Candle } from '../candleUtils'
import type {
  DrawingExtend,
  DrawingFont,
  DrawingLayer,
  DrawingLineStyleName,
  DrawingPoint,
  DrawingTextSize,
  StudyBox,
  StudyLabel,
  StudyLabelShape,
  StudyLine,
  StudyLineFill,
  StudyMarkerShape,
  StudyMarkerSize,
  StudyPolyline
} from '../indicators/studyTypes'
import { unixTimeToLogical } from './drawingTimeScale'
import { KeyedDrawingCache, type KeyedSyncResult } from './keyedDrawingCache'
import { MARKER_SIZE_PX, drawMarkerShape } from './studyMarkerPrimitive'
import {
  arrowHead,
  boxRect,
  curveSegments,
  extendedSegment,
  inflateRect,
  isBubbleShape,
  labelLayout,
  lineFillPolygon,
  wrapText,
  type LabelLayout,
  type PixelPoint,
  type PixelRect
} from './studyDrawingGeometry'

/** Drawings of one overlay, as `StudyOverlay` carries them. */
export type StudyDrawingSet = {
  labels?: StudyLabel[]
  lines?: StudyLine[]
  boxes?: StudyBox[]
  lineFills?: StudyLineFill[]
  polylines?: StudyPolyline[]
}

export type StudyDrawingSyncResult = Record<keyof StudyDrawingSet, KeyedSyncResult>

/** The candles behind the time scale, to place times between bars or past the last bar. */
export type DrawingTimeline = { candles: Candle[]; intervalSeconds: number }

export type StudyDrawingPrimitiveOptions = {
  timeline?: () => DrawingTimeline | null
  /** Let the drawings' prices widen the price scale (for panes without other data). */
  autoscale?: boolean
}

export const DRAWING_FONT_PX: Record<StudyMarkerSize, number> = {
  tiny: 8,
  small: 10,
  normal: 12,
  large: 16,
  huge: 24
}

const DEFAULT_COLOR = '#2962FF'
const DEFAULT_TEXT_COLOR = '#787B86'
const LINE_HEIGHT = 1.25
const BOX_PADDING = 4
/** Pixels past the pane edge a drawing is still projected for. */
const CULL_MARGIN = 64

function fontPxOf(size: DrawingTextSize | undefined, fallback: number): number {
  if (typeof size === 'number') return Number.isFinite(size) && size > 0 ? size : fallback
  if (size == null || size === 'auto') return fallback
  return DRAWING_FONT_PX[size] ?? fallback
}

function fontOf(px: number, font: DrawingFont | undefined): string {
  return `${px}px ${font === 'monospace' ? 'monospace' : 'sans-serif'}`
}

/** Lowest and highest price over all drawings, or null without any. */
export function drawingsPriceRange(set: StudyDrawingSet): { min: number; max: number } | null {
  let min = Infinity
  let max = -Infinity
  const add = (point: DrawingPoint): void => {
    if (!Number.isFinite(point.price)) return
    if (point.price < min) min = point.price
    if (point.price > max) max = point.price
  }
  for (const label of set.labels ?? []) add(label.point)
  for (const line of set.lines ?? []) {
    add(line.from)
    add(line.to)
  }
  for (const box of set.boxes ?? []) {
    add(box.from)
    add(box.to)
  }
  for (const polyline of set.polylines ?? []) for (const point of polyline.points) add(point)
  return min <= max ? { min, max } : null
}

let measureContext: CanvasRenderingContext2D | null | undefined

/** Text width in CSS pixels; an estimate where there is no canvas (tests, workers without one). */
export function measureDrawingText(text: string, font: string): number {
  if (measureContext === undefined) {
    measureContext = null
    try {
      if (typeof OffscreenCanvas !== 'undefined') {
        measureContext = new OffscreenCanvas(1, 1).getContext('2d') as unknown as CanvasRenderingContext2D | null
      } else if (typeof document !== 'undefined') {
        measureContext = document.createElement('canvas').getContext('2d')
      }
    } catch {
      measureContext = null
    }
  }
  if (measureContext) {
    measureContext.font = font
    return measureContext.measureText(text).width
  }
  const px = Number.parseFloat(font) || 12
  return text.length * px * 0.6
}

type PreparedText = {
  lines: string[]
  fontPx: number
  font: string
  lineHeight: number
  width: number
  height: number
}

function prepareText(text: string | undefined, fontPx: number, font: DrawingFont | undefined): PreparedText {
  const css = fontOf(fontPx, font)
  const lines = text ? text.split('\n') : []
  let width = 0
  for (const line of lines) width = Math.max(width, measureDrawingText(line, css))
  const lineHeight = Math.round(fontPx * LINE_HEIGHT)
  return { lines, fontPx, font: css, lineHeight, width, height: lines.length * lineHeight }
}

type PreparedBox = {
  /** Fixed font size, or null for `auto`. */
  fontPx: number | null
  /** Last wrap or fit, reused while the box keeps its size on screen. */
  layout: { width: number; height: number; text: PreparedText } | null
}

type LabelItem = { kind: 'label'; item: StudyLabel; text: PreparedText; layout: LabelLayout }
type LineItem = { kind: 'line'; item: StudyLine; a: PixelPoint; b: PixelPoint }
type BoxItem = { kind: 'box'; item: StudyBox; prepared: PreparedBox; a: PixelPoint; b: PixelPoint }
type FillItem = {
  kind: 'fill'
  item: StudyLineFill
  first: { a: PixelPoint; b: PixelPoint; extend?: DrawingExtend }
  second: { a: PixelPoint; b: PixelPoint; extend?: DrawingExtend }
}
type PolylineItem = { kind: 'polyline'; item: StudyPolyline; points: PixelPoint[] }
type DrawItem = LabelItem | LineItem | BoxItem | FillItem | PolylineItem

const LABEL_SHAPE_MARKER: Partial<Record<StudyLabelShape, StudyMarkerShape>> = {
  circle: 'circle',
  square: 'square',
  diamond: 'diamond',
  triangleUp: 'triangleUp',
  triangleDown: 'triangleDown',
  arrowUp: 'arrowUp',
  arrowDown: 'arrowDown',
  cross: 'cross',
  xcross: 'xcross',
  flag: 'flag'
}

function layerOf(item: { layer?: DrawingLayer }): DrawingLayer {
  return item.layer === 'below' ? 'below' : 'above'
}

function dashFor(style: DrawingLineStyleName | undefined, width: number): number[] {
  if (style === 'dotted') return [width, Math.max(2, width * 2)]
  if (style === 'dashed') return [width * 4 + 2, width * 3 + 2]
  return []
}

function roundRectPath(ctx: CanvasRenderingContext2D, rect: PixelRect, radius: number): void {
  const width = rect.right - rect.left
  const height = rect.bottom - rect.top
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  ctx.moveTo(rect.left + r, rect.top)
  ctx.lineTo(rect.right - r, rect.top)
  ctx.arcTo(rect.right, rect.top, rect.right, rect.top + r, r)
  ctx.lineTo(rect.right, rect.bottom - r)
  ctx.arcTo(rect.right, rect.bottom, rect.right - r, rect.bottom, r)
  ctx.lineTo(rect.left + r, rect.bottom)
  ctx.arcTo(rect.left, rect.bottom, rect.left, rect.bottom - r, r)
  ctx.lineTo(rect.left, rect.top + r)
  ctx.arcTo(rect.left, rect.top, rect.left + r, rect.top, r)
  ctx.closePath()
}

function drawTextLines(
  ctx: CanvasRenderingContext2D,
  text: PreparedText,
  rect: PixelRect,
  align: 'left' | 'center' | 'right' | undefined,
  verticalAlign: 'top' | 'middle' | 'bottom' = 'top',
  outline?: string
): void {
  if (!text.lines.length) return
  ctx.font = text.font
  ctx.textBaseline = 'middle'
  ctx.textAlign = align ?? 'center'
  const x = align === 'left' ? rect.left : align === 'right' ? rect.right : (rect.left + rect.right) / 2
  let top = rect.top
  const free = rect.bottom - rect.top - text.height
  if (verticalAlign === 'middle') top += free / 2
  else if (verticalAlign === 'bottom') top += free
  text.lines.forEach((line, index) => {
    const y = top + index * text.lineHeight + text.lineHeight / 2
    if (outline) {
      ctx.save()
      ctx.strokeStyle = outline
      ctx.lineWidth = Math.max(2, text.fontPx / 4)
      ctx.lineJoin = 'round'
      ctx.strokeText(line, x, y)
      ctx.restore()
    }
    ctx.fillText(line, x, y)
  })
}

/**
 * Labels, lines, boxes, line fills and polylines of one overlay, drawn under (`layer: 'below'`) or
 * over the host series. Items are kept by id: `setDrawings` prepares only new and changed items.
 */
export class StudyDrawingPrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null
  private _series: ISeriesApi<SeriesType, Time> | null = null
  private _requestUpdate: (() => void) | null = null
  private readonly _timeline: (() => DrawingTimeline | null) | undefined
  private readonly _autoscale: boolean
  private readonly _labels = new KeyedDrawingCache<StudyLabel, PreparedText>((label) =>
    prepareText(label.text, fontPxOf(label.size, DRAWING_FONT_PX.normal), label.font)
  )
  private readonly _lines = new KeyedDrawingCache<StudyLine, null>(() => null)
  private readonly _boxes = new KeyedDrawingCache<StudyBox, PreparedBox>((box) => ({
    fontPx: box.textSize === 'auto' ? null : fontPxOf(box.textSize, DRAWING_FONT_PX.normal),
    layout: null
  }))
  private readonly _fills = new KeyedDrawingCache<StudyLineFill, null>(() => null)
  private readonly _polylines = new KeyedDrawingCache<StudyPolyline, null>(() => null)
  private _below: DrawItem[] = []
  private _above: DrawItem[] = []
  private _hoverPoint: PixelPoint | null = null
  private _hovered: LabelItem | null = null
  private readonly _belowRenderer: IPrimitivePaneRenderer
  private readonly _aboveRenderer: IPrimitivePaneRenderer
  private readonly _tooltipRenderer: IPrimitivePaneRenderer
  private readonly _paneViews: readonly IPrimitivePaneView[]
  private readonly _onCrosshair = (param: MouseEventParams<Time>): void => this.onCrosshair(param)

  constructor(options: StudyDrawingPrimitiveOptions = {}) {
    this._timeline = options.timeline
    this._autoscale = options.autoscale === true
    this._belowRenderer = {
      draw: () => undefined,
      drawBackground: (target) => this.drawLayer(target, this._below)
    }
    this._aboveRenderer = { draw: (target) => this.drawLayer(target, this._above) }
    this._tooltipRenderer = { draw: (target) => this.drawTooltip(target) }
    this._paneViews = [
      { zOrder: () => 'bottom', renderer: () => (this._below.length ? this._belowRenderer : null) },
      { zOrder: () => 'normal', renderer: () => (this._above.length ? this._aboveRenderer : null) },
      { zOrder: () => 'top', renderer: () => (this._hovered ? this._tooltipRenderer : null) }
    ]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this._chart = param.chart
    this._series = param.series
    this._requestUpdate = param.requestUpdate
    param.chart.subscribeCrosshairMove(this._onCrosshair)
  }

  detached(): void {
    this._chart?.unsubscribeCrosshairMove(this._onCrosshair)
    this._chart = null
    this._series = null
    this._requestUpdate = null
    this._hovered = null
  }

  /** Replace the drawings. Items that are the same objects as last time are not prepared again. */
  setDrawings(set: StudyDrawingSet): StudyDrawingSyncResult {
    const result: StudyDrawingSyncResult = {
      labels: this._labels.sync(set.labels),
      lines: this._lines.sync(set.lines),
      boxes: this._boxes.sync(set.boxes),
      lineFills: this._fills.sync(set.lineFills),
      polylines: this._polylines.sync(set.polylines)
    }
    this._requestUpdate?.()
    return result
  }

  /** Number of drawings held, all kinds together. */
  get count(): number {
    return this._labels.size + this._lines.size + this._boxes.size + this._fills.size + this._polylines.size
  }

  private logicalOf(point: DrawingPoint, timeline: DrawingTimeline | null): number | null {
    if (point.index != null && Number.isFinite(point.index)) return point.index
    if (point.time == null || !Number.isFinite(point.time)) return null
    if (timeline && timeline.candles.length) {
      return unixTimeToLogical(point.time, timeline.candles, timeline.intervalSeconds)
    }
    return null
  }

  updateAllViews(): void {
    this._below = []
    this._above = []
    const chart = this._chart
    const series = this._series
    if (!chart || !series || this.count === 0) {
      this._hovered = null
      return
    }
    const timeScale = chart.timeScale()
    const timeline = this._timeline?.() ?? null
    const x0 = timeScale.logicalToCoordinate(0 as Logical)
    const x1 = timeScale.logicalToCoordinate(1 as Logical)
    const unit = x0 != null && x1 != null ? x1 - x0 : null
    const xOf = (point: DrawingPoint): number | null => {
      const logical = this.logicalOf(point, timeline)
      if (logical != null && x0 != null && unit) return x0 + unit * logical
      if (point.time != null && Number.isFinite(point.time)) return timeScale.timeToCoordinate(point.time as Time)
      return null
    }
    const project = (point: DrawingPoint, price = point.price): PixelPoint | null => {
      if (!Number.isFinite(price)) return null
      const x = xOf(point)
      if (x == null || !Number.isFinite(x)) return null
      const y = series.priceToCoordinate(price)
      if (y == null || !Number.isFinite(y)) return null
      return { x, y }
    }
    const width = timeScale.width()
    const push = (item: { layer?: DrawingLayer }, draw: DrawItem): void => {
      ;(layerOf(item) === 'below' ? this._below : this._above).push(draw)
    }

    const lineIndex = new Map<string, LineItem>()
    const projectedLines: LineItem[] = []
    for (const { item } of this._lines.entries()) {
      const a = project(item.from)
      const b = project(item.to)
      if (!a || !b) continue
      const line: LineItem = { kind: 'line', item, a, b }
      lineIndex.set(item.id, line)
      projectedLines.push(line)
    }

    for (const { item } of this._fills.entries()) {
      const first = lineIndex.get(item.line1)
      const second = lineIndex.get(item.line2)
      if (!first || !second) continue
      push(item, {
        kind: 'fill',
        item,
        first: { a: first.a, b: first.b, extend: first.item.extend },
        second: { a: second.a, b: second.b, extend: second.item.extend }
      })
    }

    for (const { item, prepared } of this._boxes.entries()) {
      const a = project(item.from)
      const b = project(item.to)
      if (!a || !b) continue
      const extend = item.extend ?? 'none'
      const offRight = Math.min(a.x, b.x) > width + CULL_MARGIN && extend !== 'left' && extend !== 'both'
      const offLeft = Math.max(a.x, b.x) < -CULL_MARGIN && extend !== 'right' && extend !== 'both'
      if (offLeft || offRight) continue
      push(item, { kind: 'box', item, prepared, a, b })
    }

    for (const { item } of this._polylines.entries()) {
      const points: PixelPoint[] = []
      for (const point of item.points) {
        const projected = project(point)
        if (projected) points.push(projected)
      }
      if (points.length < 2) continue
      let left = Infinity
      let right = -Infinity
      for (const point of points) {
        if (point.x < left) left = point.x
        if (point.x > right) right = point.x
      }
      if (right < -CULL_MARGIN || left > width + CULL_MARGIN) continue
      push(item, { kind: 'polyline', item, points })
    }

    for (const line of projectedLines) push(line.item, line)

    const candles = timeline?.candles ?? []
    for (const { item, prepared } of this._labels.entries()) {
      let price = item.point.price
      if (item.anchor === 'aboveBar' || item.anchor === 'belowBar') {
        const bar = this.barAt(item.point, candles)
        if (bar) price = item.anchor === 'aboveBar' ? bar.high : bar.low
      }
      const anchor = project(item.point, price)
      if (!anchor) continue
      const shape = item.shape ?? 'labelDown'
      const size = MARKER_SIZE_PX[typeof item.size === 'string' && item.size !== 'auto' ? item.size : 'normal']
      let y = anchor.y
      // Above and below a bar, the label keeps clear of it like a marker does.
      if (item.anchor === 'aboveBar') y -= isBubbleShape(shape) ? 0 : size / 2 + 3
      else if (item.anchor === 'belowBar') y += isBubbleShape(shape) ? 0 : size / 2 + 3
      const effectiveShape =
        isBubbleShape(shape) && item.anchor === 'aboveBar'
          ? 'labelDown'
          : isBubbleShape(shape) && item.anchor === 'belowBar'
            ? 'labelUp'
            : shape
      const layout = labelLayout(effectiveShape, anchor.x, y, prepared.width, prepared.height, {
        padding: Math.max(3, Math.round(prepared.fontPx / 3)),
        pointer: Math.max(4, Math.round(prepared.fontPx / 2)),
        shapeSize: size
      })
      if (layout.bounds.right < -CULL_MARGIN || layout.bounds.left > width + CULL_MARGIN) continue
      push(item, { kind: 'label', item: { ...item, shape: effectiveShape }, text: prepared, layout })
    }
    this._hovered = this.findHovered()
  }

  private barAt(point: DrawingPoint, candles: Candle[]): Candle | null {
    if (!candles.length) return null
    if (point.index != null && Number.isFinite(point.index)) return candles[Math.round(point.index)] ?? null
    if (point.time == null) return null
    const index = findIndexAtOrBefore(candles, point.time)
    const bar = candles[index]
    return bar && bar.time === point.time ? bar : null
  }

  private findHovered(): LabelItem | null {
    const point = this._hoverPoint
    if (!point) return null
    for (const list of [this._above, this._below]) {
      for (let index = list.length - 1; index >= 0; index -= 1) {
        const draw = list[index] as DrawItem
        if (draw.kind !== 'label' || !draw.item.tooltip) continue
        const { bounds } = draw.layout
        if (point.x >= bounds.left && point.x <= bounds.right && point.y >= bounds.top && point.y <= bounds.bottom) {
          return draw
        }
      }
    }
    return null
  }

  private onCrosshair(param: MouseEventParams<Time>): void {
    let point: PixelPoint | null = param.point ? { x: param.point.x, y: param.point.y } : null
    if (point && param.paneIndex != null && this._series) {
      try {
        if (this._series.getPane().paneIndex() !== param.paneIndex) point = null
      } catch {
        // Series being removed.
      }
    }
    const before = this._hovered
    this._hoverPoint = point
    const after = this.findHovered()
    if (before?.item.id !== after?.item.id) {
      this._hovered = after
      this._requestUpdate?.()
    }
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this._paneViews
  }

  autoscaleInfo(start: Logical, end: Logical): AutoscaleInfo | null {
    if (!this._autoscale || this.count === 0) return null
    const timeline = this._timeline?.() ?? null
    let min = Infinity
    let max = -Infinity
    const add = (price: number): void => {
      if (!Number.isFinite(price)) return
      if (price < min) min = price
      if (price > max) max = price
    }
    const inRange = (points: readonly DrawingPoint[]): boolean => {
      let lo = Infinity
      let hi = -Infinity
      for (const point of points) {
        const logical = this.logicalOf(point, timeline)
        if (logical == null) continue
        if (logical < lo) lo = logical
        if (logical > hi) hi = logical
      }
      return hi >= start && lo <= end
    }
    for (const { item } of this._labels.entries()) if (inRange([item.point])) add(item.point.price)
    for (const { item } of this._lines.entries()) {
      if (inRange([item.from, item.to])) {
        add(item.from.price)
        add(item.to.price)
      }
    }
    for (const { item } of this._boxes.entries()) {
      if (inRange([item.from, item.to])) {
        add(item.from.price)
        add(item.to.price)
      }
    }
    for (const { item } of this._polylines.entries()) {
      if (inRange(item.points)) for (const point of item.points) add(point.price)
    }
    if (min > max) return null
    return { priceRange: { minValue: min, maxValue: max } }
  }

  private drawLayer(target: Parameters<IPrimitivePaneRenderer['draw']>[0], items: readonly DrawItem[]): void {
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const pane: PixelRect = { left: 0, top: 0, right: mediaSize.width, bottom: mediaSize.height }
      for (const draw of items) {
        ctx.save()
        switch (draw.kind) {
          case 'fill':
            this.drawFill(ctx, draw, pane)
            break
          case 'box':
            this.drawBox(ctx, draw, pane)
            break
          case 'polyline':
            this.drawPolyline(ctx, draw)
            break
          case 'line':
            this.drawLine(ctx, draw, pane)
            break
          case 'label':
            this.drawLabel(ctx, draw)
            break
        }
        ctx.restore()
      }
    })
  }

  private drawFill(ctx: CanvasRenderingContext2D, draw: FillItem, pane: PixelRect): void {
    const polygon = lineFillPolygon(draw.first, draw.second, pane)
    if (!polygon) return
    ctx.fillStyle = draw.item.color
    ctx.beginPath()
    polygon.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)))
    ctx.closePath()
    ctx.fill()
  }

  private drawLine(ctx: CanvasRenderingContext2D, draw: LineItem, pane: PixelRect): void {
    const { item, a, b } = draw
    const width = Math.max(1, item.width ?? 1)
    const segment = extendedSegment(a, b, item.extend, inflateRect(pane, width + 2))
    if (!segment) return
    const color = item.color ?? DEFAULT_COLOR
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = width
    ctx.lineCap = 'butt'
    ctx.setLineDash(dashFor(item.style, width))
    ctx.beginPath()
    ctx.moveTo(segment[0].x, segment[0].y)
    ctx.lineTo(segment[1].x, segment[1].y)
    ctx.stroke()
    const style = item.style
    if (style !== 'arrowLeft' && style !== 'arrowRight' && style !== 'arrowBoth') return
    const length = 6 + width * 2
    const heads: [PixelPoint, PixelPoint][] = []
    if (style === 'arrowLeft' || style === 'arrowBoth') heads.push([b, a])
    if (style === 'arrowRight' || style === 'arrowBoth') heads.push([a, b])
    ctx.setLineDash([])
    for (const [from, tip] of heads) {
      const head = arrowHead(from, tip, length)
      if (!head) continue
      ctx.beginPath()
      head.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)))
      ctx.closePath()
      ctx.fill()
    }
  }

  private boxText(draw: BoxItem, visible: PixelRect): PreparedText | null {
    const { item, prepared } = draw
    if (!item.text) return null
    const width = Math.round(visible.right - visible.left - BOX_PADDING * 2)
    const height = Math.round(visible.bottom - visible.top - BOX_PADDING * 2)
    if (width <= 0 || height <= 0) return null
    const cached = prepared.layout
    const sizeMatters = prepared.fontPx == null || item.textWrap
    if (cached && (!sizeMatters || (cached.width === width && cached.height === height))) return cached.text
    let text: PreparedText
    if (prepared.fontPx == null) {
      // Fit: scale a 10px measurement to the box.
      const probe = prepareText(item.text, 10, item.font)
      const scale = Math.min(width / Math.max(1, probe.width), height / Math.max(1, probe.height))
      const px = Math.max(4, Math.min(72, Math.floor(10 * scale)))
      text = prepareText(item.text, px, item.font)
    } else {
      const css = fontOf(prepared.fontPx, item.font)
      const lines = item.textWrap
        ? wrapText(item.text, (value) => measureDrawingText(value, css), width)
        : item.text.split('\n')
      text = prepareText(lines.join('\n'), prepared.fontPx, item.font)
    }
    prepared.layout = { width, height, text }
    return text
  }

  private drawBox(ctx: CanvasRenderingContext2D, draw: BoxItem, pane: PixelRect): void {
    const { item } = draw
    const rect = boxRect(draw.a, draw.b, item.extend, pane)
    if (!rect) return
    const borderWidth = item.borderWidth ?? 1
    // Keep drawn edges near the pane so huge extended rects stay cheap.
    const drawn = {
      left: Math.max(rect.left, pane.left - borderWidth - 2),
      right: Math.min(rect.right, pane.right + borderWidth + 2),
      top: Math.max(rect.top, pane.top - borderWidth - 2),
      bottom: Math.min(rect.bottom, pane.bottom + borderWidth + 2)
    }
    const background = item.background ?? 'rgba(41, 98, 255, 0.2)'
    if (background) {
      ctx.fillStyle = background
      ctx.fillRect(drawn.left, drawn.top, drawn.right - drawn.left, drawn.bottom - drawn.top)
    }
    if (borderWidth > 0) {
      ctx.strokeStyle = item.borderColor ?? DEFAULT_COLOR
      ctx.lineWidth = borderWidth
      ctx.setLineDash(dashFor(item.borderStyle, borderWidth))
      ctx.strokeRect(drawn.left, drawn.top, drawn.right - drawn.left, drawn.bottom - drawn.top)
    }
    if (!item.text) return
    const visible = {
      left: Math.max(rect.left, pane.left),
      right: Math.min(rect.right, pane.right),
      top: Math.max(rect.top, pane.top),
      bottom: Math.min(rect.bottom, pane.bottom)
    }
    const text = this.boxText(draw, visible)
    if (!text) return
    ctx.beginPath()
    ctx.rect(visible.left, visible.top, visible.right - visible.left, visible.bottom - visible.top)
    ctx.clip()
    ctx.fillStyle = item.textColor ?? DEFAULT_TEXT_COLOR
    drawTextLines(ctx, text, inflateRect(visible, -BOX_PADDING), item.textAlign, item.textVerticalAlign ?? 'middle')
  }

  private drawPolyline(ctx: CanvasRenderingContext2D, draw: PolylineItem): void {
    const { item, points } = draw
    const first = points[0] as PixelPoint
    ctx.beginPath()
    ctx.moveTo(first.x, first.y)
    if (item.curved) {
      for (const segment of curveSegments(points, item.closed)) {
        ctx.bezierCurveTo(segment.cp1.x, segment.cp1.y, segment.cp2.x, segment.cp2.y, segment.to.x, segment.to.y)
      }
    } else {
      for (let index = 1; index < points.length; index += 1) {
        const point = points[index] as PixelPoint
        ctx.lineTo(point.x, point.y)
      }
    }
    if (item.closed) ctx.closePath()
    if (item.fillColor) {
      ctx.fillStyle = item.fillColor
      ctx.fill()
    }
    const width = item.width ?? 1
    if (width <= 0) return
    ctx.strokeStyle = item.color ?? DEFAULT_COLOR
    ctx.lineWidth = width
    ctx.lineJoin = 'round'
    ctx.setLineDash(dashFor(item.style, width))
    ctx.stroke()
    const style = item.style
    if (item.closed || (style !== 'arrowLeft' && style !== 'arrowRight' && style !== 'arrowBoth')) return
    ctx.setLineDash([])
    ctx.fillStyle = item.color ?? DEFAULT_COLOR
    const length = 6 + width * 2
    const ends: [PixelPoint, PixelPoint][] = []
    if (style === 'arrowLeft' || style === 'arrowBoth') ends.push([points[1] as PixelPoint, first])
    if (style === 'arrowRight' || style === 'arrowBoth') {
      ends.push([points[points.length - 2] as PixelPoint, points[points.length - 1] as PixelPoint])
    }
    for (const [from, tip] of ends) {
      const head = arrowHead(from, tip, length)
      if (!head) continue
      ctx.beginPath()
      head.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)))
      ctx.closePath()
      ctx.fill()
    }
  }

  private drawLabel(ctx: CanvasRenderingContext2D, draw: LabelItem): void {
    const { item, layout, text } = draw
    const shape = item.shape ?? 'labelDown'
    const color = item.color ?? DEFAULT_COLOR
    ctx.fillStyle = color
    ctx.strokeStyle = color
    if (layout.bubble) {
      ctx.beginPath()
      roundRectPath(ctx, layout.bubble, 3)
      ctx.fill()
      if (layout.pointer) {
        ctx.beginPath()
        layout.pointer.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)))
        ctx.closePath()
        ctx.fill()
      }
    }
    const marker = LABEL_SHAPE_MARKER[shape]
    if (layout.shape && marker) {
      ctx.lineWidth = 1.5
      drawMarkerShape(ctx, marker, layout.shape.x, layout.shape.y, layout.shape.size)
    }
    if (!text.lines.length) return
    const defaultText = layout.bubble || shape === 'textOutline' ? '#FFFFFF' : color
    ctx.fillStyle = item.textColor ?? defaultText
    drawTextLines(ctx, text, layout.text, item.textAlign, 'top', shape === 'textOutline' ? color : undefined)
  }

  private drawTooltip(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const hovered = this._hovered
    const tooltip = hovered?.item.tooltip
    if (!hovered || !tooltip) return
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const text = prepareText(tooltip, 12, 'sans')
      const pad = 6
      const width = text.width + pad * 2
      const height = text.height + pad * 2
      const bounds = hovered.layout.bounds
      let left = (bounds.left + bounds.right) / 2 - width / 2
      let top = bounds.top - height - 6
      if (top < 0) top = bounds.bottom + 6
      left = Math.max(2, Math.min(mediaSize.width - width - 2, left))
      const rect = { left, top, right: left + width, bottom: top + height }
      ctx.save()
      ctx.fillStyle = 'rgba(19, 23, 34, 0.92)'
      ctx.beginPath()
      roundRectPath(ctx, rect, 4)
      ctx.fill()
      ctx.fillStyle = '#FFFFFF'
      drawTextLines(ctx, text, inflateRect(rect, -pad), 'left')
      ctx.restore()
    })
  }
}
