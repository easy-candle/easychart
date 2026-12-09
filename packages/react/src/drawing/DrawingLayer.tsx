import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode
} from 'react'
import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import {
  defaultPositionLevels,
  drawingToolType,
  fibLevelsOf,
  isPositionDrawing,
  isPositionTool,
  isThreePointTool,
  isTwoPointTool,
  isValidPositionLevel,
  isVolumeProfileDrawing,
  mapDrawingAnchors,
  mirrorPositionLevel,
  POSITION_SPAN_MAX,
  POSITION_SPAN_MIN,
  translateDrawing,
  updateFibChannelHandle,
  updateRectHandle,
  updateTwoPointEndpoint,
  type Drawing,
  type DrawingStyle,
  type DrawingToolType,
  type Endpoint,
  type FibChannelHandle,
  type PositionDrawing,
  type PositionLevel,
  type RectHandle,
  type TrendPoint,
  type TwoPointTool
} from '@easy-candle/easychart-core/chart/drawingGeometry'
import { applyMagnetSnap } from '@easy-candle/easychart-core/chart/drawingMagnet'
import { shiftTimeByLogical, unixTimeToLogical } from '@easy-candle/easychart-core/chart/drawingTimeScale'
import { clampXToPlot, isInPlotX } from '@easy-candle/easychart-core/chart/drawingPlotBounds'
import { CHART_PALETTES } from '@easy-candle/easychart-core/palettes'
import {
  DRAW_STROKE,
  DRAW_WIDTH,
  FibChannelShape,
  FibShape,
  fibChannelLevelsAt,
  fibLevelsAt,
  HANDLE_FILL,
  HANDLE_STROKE,
  HLineShape,
  POS_BADGE_INSET,
  PositionShape,
  posBadgeWidth,
  positionLevelLabel,
  RectShape,
  TrendLineShape,
  VLineShape
} from './DrawingShapes'
import { VolumeProfileShape, type VolumeProfileHandle, type VolumeProfileSource } from './VolumeProfileShape'
import { useDrawings, useDrawingSettings, useEasyChartStores } from '../EasyChartProvider'
import type { WidgetFieldSet } from '../state/drawingSettings'
import {
  useChartLayer,
  useLayerContent,
  usePlacementCrosshair,
  type ChartCoords,
  type Point
} from '../layers/ChartLayers'
import { HaircrossLines, useHaircross } from '../layers/Haircross'

type BodyOrigin = { drawing: Drawing; time: number; price: number }

/** Ignore click-jitter so selecting a drawing does not start a magnet snap. */
const DRAWING_DRAG_THRESHOLD_PX = 4

type DragState =
  | { kind: 'hline'; id: string; moved: boolean; startX?: number; startY?: number }
  | { kind: 'vline'; id: string; moved: boolean; startX?: number; startY?: number }
  | {
      kind: 'trend' | 'fib'
      id: string
      end: Endpoint | 'body'
      moved: boolean
      startX?: number
      startY?: number
      origin?: BodyOrigin
    }
  | {
      kind: 'fibchannel'
      id: string
      end: FibChannelHandle | 'body'
      moved: boolean
      startX?: number
      startY?: number
      origin?: BodyOrigin
    }
  | {
      kind: 'rect'
      id: string
      handle: RectHandle | 'body'
      moved: boolean
      startX?: number
      startY?: number
      origin?: BodyOrigin
    }
  | {
      kind: 'pos'
      id: string
      end: 'body'
      moved: boolean
      startX?: number
      startY?: number
      origin?: BodyOrigin
    }
  | {
      kind: 'vp'
      id: string
      end: VolumeProfileHandle | 'body'
      moved: boolean
      startX?: number
      startY?: number
      origin?: BodyOrigin
    }
  | {
      kind: 'pos-level'
      id: string
      level: PositionLevel
      moved: boolean
      startX?: number
      startY?: number
    }
  | {
      kind: 'pos-entry'
      id: string
      moved: boolean
      /** Decided on first movement: horizontal → span, vertical → entry price. */
      axis: 'pending' | 'entry' | 'span'
      startX: number
      startY: number
    }
  | { kind: 'pos-place'; id: string; level: PositionLevel; moved: boolean }
  | {
      kind: 'place-two'
      tool: TwoPointTool | 'fibchannel'
      startX: number
      startY: number
      moved: boolean
    }

/** Live preview while placing a position level with its 1:1 mirrored opposite. */
export type PositionLevelPreview = {
  id: string
  level: PositionLevel
  price: number
  y: number
  mirrorPrice: number | null
  mirrorY: number | null
}

/** Position box spans this many bars right of the entry anchor. */
const POSITION_BOX_MIN_W = 140
/** Minimum visible box height (px) when no TP/SL is armed yet. */
const POSITION_BOX_MIN_H = 26

const EMPTY_CANDLES: Candle[] = []

function wantsClone(event: { ctrlKey: boolean; metaKey: boolean }): boolean {
  return event.ctrlKey || event.metaKey
}

export type PositionBox = {
  anchor: Point
  boxLeft: number
  boxRight: number
  boxRightTime: number
  topY: number
  bottomY: number
  targetY: number | null
  stopY: number | null
  targetPrice: number | null
  stopPrice: number | null
}

/** Screen box of a position drawing. Missing levels fall back to on-screen defaults. */
export function positionBox(
  drawing: PositionDrawing,
  coords: ChartCoords,
  intervalSeconds: number,
  pricePrecision: number,
  plotRight: number,
  preview: PositionLevelPreview | null = null
): PositionBox | null {
  const anchor = coords.toXY(drawing.t, drawing.entry)
  if (!anchor) return null

  let targetPrice: number | null = drawing.target
  let stopPrice: number | null = drawing.stop
  if (targetPrice == null || stopPrice == null) {
    const defaults = defaultPositionLevels(drawing.type, drawing.entry, coords.visiblePriceRange())
    if (targetPrice == null) targetPrice = defaults?.target ?? null
    if (stopPrice == null) stopPrice = defaults?.stop ?? null
  }
  let targetY = targetPrice == null ? null : coords.priceToY(targetPrice)
  let stopY = stopPrice == null ? null : coords.priceToY(stopPrice)

  if (preview) {
    if (preview.level === 'target') {
      targetY = preview.y
      targetPrice = preview.price
      if (preview.mirrorPrice != null && drawing.stop == null) {
        stopY = preview.mirrorY
        stopPrice = preview.mirrorPrice
      }
    } else {
      stopY = preview.y
      stopPrice = preview.price
      if (preview.mirrorPrice != null && drawing.target == null) {
        targetY = preview.mirrorY
        targetPrice = preview.mirrorPrice
      }
    }
  }

  // Horizontal extent: drawing.span bars right of the entry anchor, but never
  // narrower than the TP/SL badges so they can sit centered.
  const boxRightTime = drawing.t + intervalSeconds * drawing.span
  const boxLeft = anchor.x
  const tpLabel =
    targetPrice == null
      ? null
      : positionLevelLabel(targetPrice, drawing.entry, drawing.type, pricePrecision)
  const slLabel =
    stopPrice == null
      ? null
      : positionLevelLabel(stopPrice, drawing.entry, drawing.type, pricePrecision)
  const labelFitW = Math.max(
    tpLabel != null ? posBadgeWidth(tpLabel) : 0,
    slLabel != null ? posBadgeWidth(slLabel) : 0
  )
  const minBoxW = Math.max(POSITION_BOX_MIN_W, labelFitW + POS_BADGE_INSET)
  const spanRight = coords.timeToX(boxRightTime) ?? boxLeft + minBoxW
  const boxRight = Math.min(Math.max(spanRight, boxLeft + minBoxW), plotRight)

  // Vertical extent spans the present levels; keep a visible floor.
  const levelYs = [anchor.y, targetY, stopY].filter((y): y is number => y != null)
  let topY = Math.min(...levelYs)
  let bottomY = Math.max(...levelYs)
  if (bottomY - topY < POSITION_BOX_MIN_H) {
    const mid = (bottomY + topY) / 2
    topY = mid - POSITION_BOX_MIN_H / 2
    bottomY = mid + POSITION_BOX_MIN_H / 2
  }

  return {
    anchor,
    boxLeft,
    boxRight,
    boxRightTime,
    topY,
    bottomY,
    targetY,
    stopY,
    targetPrice,
    stopPrice
  }
}

/**
 * Live price line from the entry point to the position's status.
 *
 * The entry candle is the first candle inside the box whose range has seen the
 * entry price; without one there is no line. From there, the first candle that
 * crosses the stop or target ends the line on that level. Otherwise it ends on
 * the last candle still inside the box.
 */
function positionPriceLine(
  drawing: PositionDrawing,
  box: PositionBox,
  playhead: Candle | null,
  candles: Candle[],
  coords: ChartCoords,
  intervalSeconds: number
): { line: { x1: number; y1: number; x2: number; y2: number } | null; towardTp: boolean } {
  const none = { line: null, towardTp: true }
  if (!playhead || !Number.isFinite(playhead.close) || playhead.time < drawing.t) return none
  const { boxRightTime, targetY, stopY, anchor, boxRight } = box
  const inBox = playhead.time <= boxRightTime

  let entryIdx = -1
  let startX: number | null = null
  const entryLogical = unixTimeToLogical(drawing.t, candles, intervalSeconds)
  if (entryLogical != null) {
    for (let i = Math.max(0, Math.floor(entryLogical)); i < candles.length; i++) {
      const c = candles[i]
      if (c.time > boxRightTime) break
      if (c.low <= drawing.entry && drawing.entry <= c.high) {
        const cx = coords.timeToX(c.time)
        if (cx != null) {
          startX = cx
          entryIdx = i
        }
        break
      }
    }
  }
  if (entryIdx < 0 || startX == null) return none

  let resolution: { candle: Candle; atTarget: boolean } | null = null
  const effectiveTarget = targetY != null ? coords.yToPrice(targetY) : null
  const effectiveStop = stopY != null ? coords.yToPrice(stopY) : null
  const endLogical = unixTimeToLogical(
    Math.min(playhead.time, boxRightTime),
    candles,
    intervalSeconds
  )
  if (endLogical != null) {
    const endIdx = Math.min(Math.floor(endLogical), candles.length - 1)
    for (let i = entryIdx; i <= endIdx; i++) {
      const c = candles[i]
      if (!c) continue
      const hitStop =
        effectiveStop != null &&
        (drawing.type === 'long' ? c.low <= effectiveStop : c.high >= effectiveStop)
      const hitTarget =
        effectiveTarget != null &&
        (drawing.type === 'long' ? c.high >= effectiveTarget : c.low <= effectiveTarget)
      if (hitStop) {
        resolution = { candle: c, atTarget: false }
        break
      }
      if (hitTarget) {
        resolution = { candle: c, atTarget: true }
        break
      }
    }
  }

  let endX: number | null = null
  let endY: number | null = null
  let towardTp = true
  if (resolution) {
    endX = coords.timeToX(resolution.candle.time)
    endY = resolution.atTarget ? targetY : stopY
    towardTp = resolution.atTarget
  } else {
    const lastInBox = inBox ? playhead : coords.lastCandleAtOrBefore(boxRightTime)
    if (lastInBox && Number.isFinite(lastInBox.close)) {
      endX = coords.timeToX(lastInBox.time)
      endY = coords.priceToY(lastInBox.close)
      towardTp = isValidPositionLevel(drawing.type, 'target', drawing.entry, lastInBox.close)
    }
  }
  if (endX == null || endY == null) return { line: null, towardTp }
  const clampedX = Math.min(Math.max(endX, startX), boxRight)
  if (clampedX <= startX) return { line: null, towardTp }
  return { line: { x1: startX, y1: anchor.y, x2: clampedX, y2: endY }, towardTp }
}

export type PositionAccessoryContext = {
  drawing: PositionDrawing
  /** Top-center of the position box. */
  boxTop: Point
  visiblePriceRange: { from: number; to: number } | null
}

export type SelectionWidgetContext = {
  drawing: Drawing
  tool: DrawingToolType
  /** Screen point near the drawing to place a widget at. */
  anchor: Point
  style: DrawingStyle
  fields: WidgetFieldSet
  showZoneColors: boolean
  onStyleChange(patch: Partial<DrawingStyle>): void
  onApplyPreset(presetId: string): void
  onOpenSettings(): void
  onDelete(): void
}

export type DrawingLayerProps = {
  /** Blocks placing and editing; drawings still render. */
  disabled?: boolean
  /** Another layer owns the pointer for now; drawings ignore input. */
  suspended?: boolean
  /** Rendered above a selected Long/Short drawing, e.g. an order button. */
  renderPositionAccessory?: (ctx: PositionAccessoryContext) => ReactNode
  /** Rendered while a drawing is selected with the select tool. */
  renderSelectionWidget?: (ctx: SelectionWidgetContext) => ReactNode
  /** Lower-timeframe bars for volume profiles. Without it they use the chart's bars. */
  volumeProfileSource?: VolumeProfileSource
}

/** SVG drawing tools synced to the chart's pan and zoom. Must sit inside `<ChartLayers>`. */
export const DrawingLayer = memo(function DrawingLayer({
  disabled = false,
  suspended = false,
  renderPositionAccessory,
  renderSelectionWidget,
  volumeProfileSource
}: DrawingLayerProps) {
  const { chart, theme, pricePrecision, intervalSeconds, candlesRef, currentCandleRef, coords } =
    useChartLayer()
  const stores = useEasyChartStores()
  const drawings = useDrawings((s) => s.drawings)
  const drawTool = useDrawings((s) => s.drawTool)
  const pendingTrend = useDrawings((s) => s.pendingTrend)
  const pendingTrendEnd = useDrawings((s) => s.pendingTrendEnd)
  const selectedDrawingId = useDrawings((s) => s.selectedDrawingId)
  const addHorizontalLine = useDrawings((s) => s.addHorizontalLine)
  const addVerticalLine = useDrawings((s) => s.addVerticalLine)
  const addTwoPoint = useDrawings((s) => s.addTwoPoint)
  const addFibChannelPoint = useDrawings((s) => s.addFibChannelPoint)
  const addPosition = useDrawings((s) => s.addPosition)
  const addAnchoredVolumeProfile = useDrawings((s) => s.addAnchoredVolumeProfile)
  const updatePositionLevel = useDrawings((s) => s.updatePositionLevel)
  const cloneDrawing = useDrawings((s) => s.cloneDrawing)
  const replaceDrawing = useDrawings((s) => s.replaceDrawing)
  const updateDrawingStyle = useDrawings((s) => s.updateDrawingStyle)
  const deleteDrawing = useDrawings((s) => s.deleteDrawing)
  const setDrawTool = useDrawings((s) => s.setDrawTool)
  const selectDrawing = useDrawings((s) => s.selectDrawing)
  const toolDefaults = useDrawingSettings((s) => s.toolDefaults)
  const widgetFields = useDrawingSettings((s) => s.widgetFields)
  const fibLevelDefaults = useDrawingSettings((s) => s.fibLevels)
  const volumeProfileDefaults = useDrawingSettings((s) => s.volumeProfile)
  const setDrawingDialogOpen = useDrawingSettings((s) => s.setDrawingDialogOpen)
  const chrome = CHART_PALETTES[theme]

  useLayerContent(() => {
    const s = stores.drawings.getState()
    return s.drawings.length > 0 || s.pendingTrend != null
  })

  const onSelectedStyleChange = useCallback(
    (patch: Partial<DrawingStyle>) => {
      const id = stores.drawings.getState().selectedDrawingId
      if (!id) return
      updateDrawingStyle(id, patch)
    },
    [updateDrawingStyle, stores]
  )

  const onSelectedPreset = useCallback(
    (presetId: string) => {
      const state = stores.drawings.getState()
      const drawing = state.drawings.find((d) => d.id === state.selectedDrawingId)
      if (!drawing) return
      const tool = drawingToolType(drawing)
      const preset = stores.drawingSettings
        .getState()
        .presets[tool].find((p) => p.id === presetId)
      if (!preset) return
      updateDrawingStyle(drawing.id, {
        color: preset.color,
        lineWidth: preset.lineWidth,
        lineStyle: preset.lineStyle,
        fillColor: preset.fillColor,
        tpColor: preset.tpColor,
        slColor: preset.slColor
      })
    },
    [updateDrawingStyle, stores]
  )

  const onOpenDrawingSettings = useCallback(() => {
    setDrawingDialogOpen(true, 'widget')
  }, [setDrawingDialogOpen])

  const onDeleteSelectedDrawing = useCallback(() => {
    const id = stores.drawings.getState().selectedDrawingId
    if (!id) return
    deleteDrawing(id)
  }, [deleteDrawing, stores])

  const candles = (): Candle[] => candlesRef.current ?? EMPTY_CANDLES

  function magnetOn(): boolean {
    return stores.drawingSettings.getState().magnetMode
  }

  /** Pointer as a drawing point. Magnet only snaps individual handles, not body moves. */
  function chartPointAt(x: number, y: number, snapMagnet: boolean): TrendPoint | null {
    const price = coords.yToPrice(y)
    const time = coords.xToTime(x)
    if (price == null || time == null) return null
    return applyMagnetSnap(snapMagnet && magnetOn(), candles(), time, price, intervalSeconds)
  }

  function magnetPointAt(x: number, y: number): TrendPoint | null {
    return chartPointAt(x, y, true)
  }

  function magnetScreenAt(x: number, y: number): Point {
    if (!magnetOn()) return { x, y }
    const point = magnetPointAt(x, y)
    if (!point) return { x, y }
    const sx = coords.timeToX(point.time, { clampFuture: false })
    const sy = coords.priceToY(point.price)
    return { x: sx ?? x, y: sy ?? y }
  }

  const [hover, setHover] = useState<Point | null>(null)
  const [hoveredDrawingId, setHoveredDrawingId] = useState<string | null>(null)
  const [draggingKey, setDraggingKey] = useState<string | null>(null)
  const [posPreview, setPosPreview] = useState<PositionLevelPreview | null>(null)
  const [draftDrawing, setDraftDrawing] = useState<Drawing | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const suppressClickRef = useRef(false)

  // preventDefault on mousedown cancels the click that would clear this flag.
  function suppressFollowingClick(): void {
    suppressClickRef.current = true
    window.setTimeout(() => {
      suppressClickRef.current = false
    }, 0)
  }
  const posPreviewRef = useRef(posPreview)
  const draftDrawingRef = useRef<Drawing | null>(null)
  const hoverRef = useRef<Point | null>(null)
  const draftRafRef = useRef(0)
  const hoverRafRef = useRef(0)
  const haircross = useHaircross()

  useEffect(() => {
    posPreviewRef.current = posPreview
  })

  useEffect(
    () => () => {
      cancelAnimationFrame(draftRafRef.current)
      cancelAnimationFrame(hoverRafRef.current)
    },
    []
  )

  function publishDraft(next: Drawing | null): void {
    draftDrawingRef.current = next
    if (draftRafRef.current) return
    draftRafRef.current = requestAnimationFrame(() => {
      draftRafRef.current = 0
      setDraftDrawing(draftDrawingRef.current)
    })
  }

  function drawingDragPassedThreshold(
    drag: { startX?: number; startY?: number; moved: boolean },
    event: MouseEvent
  ): boolean {
    if (drag.moved) return true
    if (drag.startX == null || drag.startY == null) return true
    return (
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >=
      DRAWING_DRAG_THRESHOLD_PX
    )
  }

  /** Rigid body move in bar-index space so the visual slope does not change. */
  function publishBodyShift(origin: BodyOrigin, timeSec: number, price: number): void {
    const bars = candles()
    const fromLogical = unixTimeToLogical(origin.time, bars, intervalSeconds)
    const toLogical = unixTimeToLogical(timeSec, bars, intervalSeconds)
    if (fromLogical == null || toLogical == null) {
      publishDraft(translateDrawing(origin.drawing, timeSec - origin.time, price - origin.price))
      return
    }
    const dLogical = toLogical - fromLogical
    publishDraft(
      mapDrawingAnchors(
        origin.drawing,
        (time) => shiftTimeByLogical(time, dLogical, bars, intervalSeconds),
        price - origin.price
      )
    )
  }

  function publishHover(point: Point | null, forRubberBand: boolean): void {
    hoverRef.current = point
    haircross.apply(point)
    if (!forRubberBand) return
    if (hoverRafRef.current) return
    hoverRafRef.current = requestAnimationFrame(() => {
      hoverRafRef.current = 0
      setHover(hoverRef.current)
    })
  }

  function drawingById(id: string): Drawing | null {
    if (draftDrawingRef.current?.id === id) return draftDrawingRef.current
    return stores.drawings.getState().drawings.find((d) => d.id === id) ?? null
  }

  const canDraw = !disabled
  const canSelect = canDraw && drawTool === 'select'

  // Clicks that reach the chart canvas (empty space) clear the current selection.
  // Clicks on drawing elements stop propagation, so they never hit the canvas.
  useEffect(() => {
    if (!canSelect || suspended) return undefined
    const handler = (): void => {
      selectDrawing(null)
    }
    chart.subscribeClick(handler)
    return () => chart.unsubscribeClick(handler)
  }, [chart, canSelect, suspended, selectDrawing])

  const placing =
    canDraw &&
    !suspended &&
    (drawTool === 'hline' ||
      drawTool === 'vline' ||
      drawTool === 'vpanchored' ||
      isTwoPointTool(drawTool) ||
      isThreePointTool(drawTool) ||
      isPositionTool(drawTool))

  usePlacementCrosshair('drawing', placing)

  // Document-level drag so handles stay under the cursor outside the SVG.
  useEffect(() => {
    if (!draggingKey) return undefined

    function onMove(event: MouseEvent): void {
      const drag = dragRef.current
      const local = coords.clientToLocal(event.clientX, event.clientY)
      if (!drag || !local) return
      const x = clampXToPlot(local.x, coords.plotSize().plotRight)
      const y = local.y
      const snapHair =
        drag.kind === 'place-two' ||
        drag.kind === 'hline' ||
        drag.kind === 'vline' ||
        drag.kind === 'pos-entry' ||
        ((drag.kind === 'trend' ||
          drag.kind === 'fib' ||
          drag.kind === 'fibchannel' ||
          drag.kind === 'vp') &&
          drag.end !== 'body') ||
        (drag.kind === 'rect' && drag.handle !== 'body')
      const screen = snapHair ? magnetScreenAt(x, y) : { x, y }
      coords.syncCrosshair(screen.x, screen.y)

      if (drag.kind === 'place-two') {
        publishHover(screen, true)
        if (Math.hypot(x - drag.startX, y - drag.startY) >= 4) drag.moved = true
        return
      }

      if (drag.kind === 'vline') {
        if (!drawingDragPassedThreshold(drag, event)) return
        drag.moved = true
        const current = drawingById(drag.id)
        const time = magnetPointAt(x, y)?.time ?? coords.xToTime(x)
        if (time != null && current?.type === 'vline') publishDraft({ ...current, time })
        return
      }

      const price = coords.yToPrice(y)
      if (price == null) return

      if (drag.kind === 'hline') {
        if (!drawingDragPassedThreshold(drag, event)) return
        drag.moved = true
        const current = drawingById(drag.id)
        const snapped = magnetPointAt(x, y)
        if (current?.type === 'hline') publishDraft({ ...current, price: snapped?.price ?? price })
        return
      }

      if (drag.kind === 'pos') {
        if (!drawingDragPassedThreshold(drag, event)) return
        const timeSec = coords.xToTime(x)
        if (timeSec == null) return
        const origin = drag.origin
        if (!origin) return
        drag.moved = true
        publishBodyShift(origin, timeSec, price)
        return
      }

      if (drag.kind === 'pos-level') {
        if (!drawingDragPassedThreshold(drag, event)) return
        const current = drawingById(drag.id)
        if (!current || !isPositionDrawing(current)) return
        if (!isValidPositionLevel(current.type, drag.level, current.entry, price)) return
        drag.moved = true
        publishDraft(
          drag.level === 'target' ? { ...current, target: price } : { ...current, stop: price }
        )
        return
      }

      if (drag.kind === 'pos-entry') {
        // First few pixels decide the drag axis from the entry circle:
        // horizontal → resize span, vertical → move the entry price.
        if (drag.axis === 'pending') {
          const dx = event.clientX - drag.startX
          const dy = event.clientY - drag.startY
          if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return
          drag.axis = Math.abs(dx) > Math.abs(dy) ? 'span' : 'entry'
          drag.moved = true
        }
        const current = drawingById(drag.id)
        if (!current || !isPositionDrawing(current)) return
        if (drag.axis === 'span') {
          const timeSec = coords.xToTime(x)
          if (timeSec == null) return
          const span = (timeSec - current.t) / intervalSeconds
          const clamped = Math.max(POSITION_SPAN_MIN, Math.min(POSITION_SPAN_MAX, Math.round(span)))
          publishDraft({ ...current, span: clamped })
          return
        }
        publishDraft({ ...current, entry: magnetPointAt(x, y)?.price ?? price })
        return
      }

      if (drag.kind === 'pos-place') {
        drag.moved = true
        const drawing = stores.drawings.getState().drawings.find((d) => d.id === drag.id)
        if (!drawing || !isPositionDrawing(drawing)) return
        if (!isValidPositionLevel(drawing.type, drag.level, drawing.entry, price)) return
        const opposite: PositionLevel = drag.level === 'target' ? 'stop' : 'target'
        const mirror =
          drawing[opposite] == null
            ? mirrorPositionLevel(drawing.type, drawing.entry, drag.level, price)
            : null
        const preview = {
          id: drag.id,
          level: drag.level,
          price,
          y,
          mirrorPrice: mirror,
          mirrorY: mirror == null ? null : coords.priceToY(mirror)
        }
        posPreviewRef.current = preview
        setPosPreview(preview)
        return
      }

      if (!drawingDragPassedThreshold(drag, event)) return
      const timeSec = coords.xToTime(x)
      if (timeSec == null) return
      const current = drawingById(drag.id)
      if (!current) return
      drag.moved = true

      if (drag.kind === 'rect') {
        if (drag.handle === 'body') {
          if (drag.origin) publishBodyShift(drag.origin, timeSec, price)
          return
        }
        // Resize from the drawing as it was at drag start: the opposite corner stays fixed
        // even after the pointer crosses it (the draft's corners swap roles then).
        const start = stores.drawings.getState().drawings.find((d) => d.id === drag.id)
        const base = start?.type === 'rect' ? start : current
        if (base.type !== 'rect') return
        publishDraft(
          updateRectHandle(base, drag.handle, magnetPointAt(x, y) ?? { time: timeSec, price })
        )
        return
      }

      if (drag.end === 'body') {
        if (drag.origin) publishBodyShift(drag.origin, timeSec, price)
        return
      }

      const point: TrendPoint = magnetPointAt(x, y) ?? { time: timeSec, price }

      if (drag.kind === 'vp') {
        if (drag.end === 'anchor') {
          if (current.type === 'vpanchored') {
            publishDraft({ ...current, t: point.time, price: point.price })
          }
          return
        }
        if (current.type === 'vpfixed') publishDraft(updateTwoPointEndpoint(current, drag.end, point))
        return
      }

      if (drag.kind === 'fibchannel') {
        if (current.type !== 'fibchannel') return
        publishDraft(updateFibChannelHandle(current, drag.end, point))
        return
      }

      if (current.type !== 'trendline' && current.type !== 'fib') return
      publishDraft(updateTwoPointEndpoint(current, drag.end, point))
    }

    function onUp(event: MouseEvent): void {
      const drag = dragRef.current
      if (drag?.moved) suppressFollowingClick()

      if (drag?.kind === 'place-two') {
        suppressFollowingClick()
        if (drag.moved) {
          const local = coords.clientToLocal(event.clientX, event.clientY)
          if (local) {
            const x = clampXToPlot(local.x, coords.plotSize().plotRight)
            const point = magnetPointAt(x, local.y)
            if (point) {
              if (drag.tool === 'fibchannel') addFibChannelPoint(point)
              else addTwoPoint(point)
            } else {
              setDrawTool(drag.tool)
            }
          }
        }
        // A click without a drag keeps the first point: the next click finishes the
        // drawing (click-move-click), and the rubber band follows the pointer meanwhile.
        if (drag.moved) {
          haircross.apply(null)
          hoverRef.current = null
          setHover(null)
        }
      }

      if (drag?.kind === 'pos-place') {
        suppressFollowingClick()
        const preview = posPreviewRef.current
        if (preview && preview.id === drag.id) {
          updatePositionLevel(drag.id, drag.level, preview.price)
          if (preview.mirrorPrice != null) {
            updatePositionLevel(
              drag.id,
              drag.level === 'target' ? 'stop' : 'target',
              preview.mirrorPrice
            )
          }
        }
      }

      if (
        drag &&
        drag.kind !== 'place-two' &&
        drag.kind !== 'pos-place' &&
        drag.moved &&
        draftDrawingRef.current
      ) {
        replaceDrawing(draftDrawingRef.current)
      }

      draftDrawingRef.current = null
      setDraftDrawing(null)
      dragRef.current = null
      setDraggingKey(null)
      setPosPreview(null)
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [
    draggingKey,
    coords,
    updatePositionLevel,
    addTwoPoint,
    addFibChannelPoint,
    setDrawTool,
    replaceDrawing,
    intervalSeconds
  ])

  function localPoint(event: ReactMouseEvent): Point | null {
    return coords.clientToLocal(event.clientX, event.clientY)
  }

  function onClick(event: ReactMouseEvent<SVGSVGElement>): void {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    if (!placing) return
    const local = localPoint(event)
    if (!local || !isInPlotX(local.x, coords.plotSize().plotRight)) return
    if (coords.yToPrice(local.y) == null) return

    if (
      drawTool !== 'hline' &&
      drawTool !== 'vline' &&
      drawTool !== 'vpanchored' &&
      !isPositionTool(drawTool)
    ) {
      return
    }
    const point = magnetPointAt(local.x, local.y)
    if (!point) return
    if (drawTool === 'vpanchored') {
      addAnchoredVolumeProfile(point)
      return
    }
    if (isPositionTool(drawTool)) {
      addPosition(
        point,
        defaultPositionLevels(drawTool, point.price, coords.visiblePriceRange()) ?? undefined
      )
      return
    }
    if (drawTool === 'vline') {
      addVerticalLine(point.time)
      return
    }
    addHorizontalLine(point.price)
  }

  function pointerAtEvent(event: ReactMouseEvent, snapMagnet = true): TrendPoint | null {
    const local = localPoint(event)
    if (!local) return null
    const plotRight = coords.plotSize().plotRight
    if (!isInPlotX(local.x, plotRight)) return null
    return chartPointAt(clampXToPlot(local.x, plotRight), local.y, snapMagnet)
  }

  function onSvgMouseDown(event: ReactMouseEvent<SVGSVGElement>): void {
    if (suspended) return
    const placingPoints = isTwoPointTool(drawTool) || isThreePointTool(drawTool)
    if (!canDraw || !placingPoints || event.button !== 0) return
    const local = localPoint(event)
    if (!local || !isInPlotX(local.x, coords.plotSize().plotRight)) return
    const point = pointerAtEvent(event)
    if (!point) return
    event.preventDefault()
    if (drawTool === 'fibchannel') addFibChannelPoint(point)
    else addTwoPoint(point)
    // That click finished the drawing (the tool went back to select): no drag to track.
    if (stores.drawings.getState().drawTool !== drawTool) {
      suppressFollowingClick()
      haircross.apply(null)
      hoverRef.current = null
      setHover(null)
      return
    }
    dragRef.current = {
      kind: 'place-two',
      tool: drawTool,
      startX: local.x,
      startY: local.y,
      moved: false
    }
    const screen = magnetScreenAt(local.x, local.y)
    publishHover(screen, true)
    coords.syncCrosshair(screen.x, screen.y)
    setDraggingKey('place-two')
  }

  function onMove(event: ReactMouseEvent<SVGSVGElement>): void {
    if (!placing) {
      haircross.apply(null)
      return
    }
    const local = localPoint(event)
    if (!local) return
    const x = clampXToPlot(local.x, coords.plotSize().plotRight)
    const screen = magnetScreenAt(x, local.y)
    const rubber =
      Boolean(stores.drawings.getState().pendingTrend) || dragRef.current?.kind === 'place-two'
    publishHover(screen, rubber)
    coords.syncCrosshair(screen.x, screen.y)
  }

  function startDrag(event: ReactMouseEvent, next: DragState): void {
    if (suspended || !canDraw) return
    event.preventDefault()
    event.stopPropagation()

    const isBody =
      next.kind === 'hline' ||
      next.kind === 'vline' ||
      (next.kind === 'rect' && next.handle === 'body') ||
      ((next.kind === 'trend' ||
        next.kind === 'fib' ||
        next.kind === 'fibchannel' ||
        next.kind === 'vp' ||
        next.kind === 'pos') &&
        next.end === 'body')

    let drag: DragState = next
    if (next.kind !== 'place-two') {
      let id = next.id
      if (isBody && wantsClone(event)) {
        id = cloneDrawing(id) ?? id
      }

      if (isBody && next.kind !== 'hline' && next.kind !== 'vline') {
        const originPt = pointerAtEvent(event, false)
        const drawing = stores.drawings.getState().drawings.find((d) => d.id === id)
        if (!originPt || !drawing) return
        drag = {
          ...next,
          id,
          startX: event.clientX,
          startY: event.clientY,
          origin: { drawing, time: originPt.time, price: originPt.price }
        } as DragState
      } else if (
        next.kind === 'trend' ||
        next.kind === 'fib' ||
        next.kind === 'fibchannel' ||
        next.kind === 'vp' ||
        next.kind === 'rect' ||
        next.kind === 'pos' ||
        next.kind === 'hline' ||
        next.kind === 'vline' ||
        next.kind === 'pos-level'
      ) {
        drag = { ...next, id, startX: event.clientX, startY: event.clientY }
      } else {
        drag = { ...next, id }
      }
    }

    dragRef.current = drag
    if (drag.kind !== 'place-two' && drag.kind !== 'pos-place') {
      const seeded = stores.drawings.getState().drawings.find((d) => d.id === drag.id)
      if (seeded) {
        draftDrawingRef.current = seeded
        setDraftDrawing(seeded)
      }
    }

    switch (drag.kind) {
      case 'hline':
      case 'vline':
      case 'pos-entry':
        setDraggingKey(`${drag.kind}:${drag.id}`)
        break
      case 'trend':
      case 'fib':
      case 'fibchannel':
      case 'vp':
      case 'pos':
        setDraggingKey(`${drag.kind}:${drag.id}:${drag.end}`)
        break
      case 'rect':
        setDraggingKey(`rect:${drag.id}:${drag.handle}`)
        break
      case 'pos-level':
        setDraggingKey(`pos-level:${drag.id}:${drag.level}`)
        break
      case 'pos-place': {
        setDraggingKey(`pos-place:${drag.id}:${drag.level}`)
        // Seed the preview at the entry so the guide appears on drag start.
        const drawing = stores.drawings.getState().drawings.find((d) => d.id === drag.id)
        if (drawing && isPositionDrawing(drawing)) {
          const entryY = coords.priceToY(drawing.entry)
          if (entryY != null) {
            setPosPreview({
              id: drag.id,
              level: drag.level,
              price: drawing.entry,
              y: entryY,
              mirrorPrice: null,
              mirrorY: null
            })
          }
        }
        break
      }
      case 'place-two':
        setDraggingKey('place-two')
        break
    }
  }

  function selectDrawingOnClick(event: ReactMouseEvent, id: string): void {
    if (suspended) return
    // A finished drag on a handle also emits a click — ignore those.
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    event.stopPropagation()
    selectDrawing(id)
  }

  const shownDrawings = draftDrawing
    ? drawings.map((d) => (d.id === draftDrawing.id ? draftDrawing : d))
    : drawings

  const { height, plotRight, plotBottom } = coords.plotSize()
  const midX = plotRight / 2
  const midY = plotBottom / 2
  const playheadCandle = currentCandleRef.current ?? candles()[candles().length - 1] ?? null

  /** Anchor point used to place the floating style widget near a drawing. */
  function drawingAnchor(drawing: Drawing): Point | null {
    if (drawing.type === 'hline') {
      const y = coords.priceToY(drawing.price)
      return y == null ? null : { x: midX, y }
    }
    if (drawing.type === 'vline') {
      const x = coords.timeToX(drawing.time, { clampFuture: false })
      return x == null ? null : { x, y: midY }
    }
    if (isPositionDrawing(drawing)) return coords.toXY(drawing.t, drawing.entry)
    if (drawing.type === 'vpanchored') return coords.toXY(drawing.t, drawing.price)
    const a = coords.toXY(drawing.t1, drawing.p1)
    const b = coords.toXY(drawing.t2, drawing.p2)
    if (!a || !b) return null
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }

  const selectedDrawing = shownDrawings.find((d) => d.id === selectedDrawingId) ?? null

  function renderSelection(): ReactNode {
    if (!renderSelectionWidget || !canSelect || !selectedDrawing) return null
    const anchor = drawingAnchor(selectedDrawing)
    if (!anchor) return null
    const tool = drawingToolType(selectedDrawing)
    return renderSelectionWidget({
      drawing: selectedDrawing,
      tool,
      anchor,
      style: selectedDrawing.style ?? toolDefaults[tool],
      fields: widgetFields[tool],
      showZoneColors: isPositionDrawing(selectedDrawing),
      onStyleChange: onSelectedStyleChange,
      onApplyPreset: onSelectedPreset,
      onOpenSettings: onOpenDrawingSettings,
      onDelete: onDeleteSelectedDrawing
    })
  }

  function renderAccessory(): ReactNode {
    if (!renderPositionAccessory || !selectedDrawing || !isPositionDrawing(selectedDrawing)) {
      return null
    }
    const box = positionBox(selectedDrawing, coords, intervalSeconds, pricePrecision, plotRight)
    if (!box) return null
    return renderPositionAccessory({
      drawing: selectedDrawing,
      boxTop: { x: (box.boxLeft + box.boxRight) / 2, y: box.topY },
      visiblePriceRange: coords.visiblePriceRange()
    })
  }

  function renderDrawing(drawing: Drawing): ReactNode {
    const selected = drawing.id === selectedDrawingId
    const hovered = drawing.id === hoveredDrawingId
    const dragging = draggingKey?.includes(drawing.id) ?? false
    const common = {
      selected,
      canSelect,
      canDraw,
      showHandles: selected || hovered || dragging,
      style: drawing.style,
      onSelect: (e: ReactMouseEvent) => selectDrawingOnClick(e, drawing.id),
      onMouseEnter: (): void => setHoveredDrawingId(drawing.id),
      onMouseLeave: (): void =>
        setHoveredDrawingId((current) => (current === drawing.id ? null : current))
    }

    if (drawing.type === 'hline') {
      const y = coords.priceToY(drawing.price)
      if (y == null) return null
      return (
        <HLineShape
          key={drawing.id}
          {...common}
          y={y}
          width={plotRight}
          midX={midX}
          onDrag={(e) => startDrag(e, { kind: 'hline', id: drawing.id, moved: false })}
        />
      )
    }

    if (drawing.type === 'vline') {
      const x = coords.timeToX(drawing.time, { clampFuture: false })
      if (x == null) return null
      return (
        <VLineShape
          key={drawing.id}
          {...common}
          x={x}
          height={plotBottom}
          midY={midY}
          onDrag={(e) => startDrag(e, { kind: 'vline', id: drawing.id, moved: false })}
        />
      )
    }

    if (isVolumeProfileDrawing(drawing)) {
      return (
        <VolumeProfileShape
          key={drawing.id}
          {...common}
          drawing={drawing}
          settings={drawing.vp ?? volumeProfileDefaults}
          source={volumeProfileSource}
          hintColor={chrome.hintText}
          onDragHandle={(end, e) => startDrag(e, { kind: 'vp', id: drawing.id, end, moved: false })}
          onDragBody={(e) => startDrag(e, { kind: 'vp', id: drawing.id, end: 'body', moved: false })}
        />
      )
    }

    if (drawing.type === 'trendline') {
      const a = coords.toXY(drawing.t1, drawing.p1)
      const b = coords.toXY(drawing.t2, drawing.p2)
      if (!a || !b) return null
      return (
        <TrendLineShape
          key={drawing.id}
          {...common}
          a={a}
          b={b}
          onDragEnd={(end, e) => startDrag(e, { kind: 'trend', id: drawing.id, end, moved: false })}
          onDragBody={(e) =>
            startDrag(e, { kind: 'trend', id: drawing.id, end: 'body', moved: false })
          }
        />
      )
    }

    if (drawing.type === 'fib') {
      const a = coords.toXY(drawing.t1, drawing.p1)
      const b = coords.toXY(drawing.t2, drawing.p2)
      if (!a || !b) return null
      return (
        <FibShape
          key={drawing.id}
          {...common}
          a={a}
          b={b}
          levels={fibLevelsAt(
            drawing.p1,
            drawing.p2,
            (price) => coords.priceToY(price),
            fibLevelsOf(drawing, fibLevelDefaults)
          )}
          labelColor={chrome.hintText}
          pricePrecision={pricePrecision}
          plotRight={plotRight}
          onDragEnd={(end, e) => startDrag(e, { kind: 'fib', id: drawing.id, end, moved: false })}
          onDragBody={(e) =>
            startDrag(e, { kind: 'fib', id: drawing.id, end: 'body', moved: false })
          }
        />
      )
    }

    if (drawing.type === 'fibchannel') {
      const a = coords.toXY(drawing.t1, drawing.p1)
      const b = coords.toXY(drawing.t2, drawing.p2)
      const c = coords.toXY(drawing.t3, drawing.p3)
      if (!a || !b || !c) return null
      return (
        <FibChannelShape
          key={drawing.id}
          {...common}
          p1={a}
          p2={b}
          p3={c}
          levels={fibChannelLevelsAt(
            { time: drawing.t1, price: drawing.p1 },
            { time: drawing.t2, price: drawing.p2 },
            { time: drawing.t3, price: drawing.p3 },
            coords.toXY,
            fibLevelsOf(drawing, fibLevelDefaults)
          )}
          labelColor={chrome.hintText}
          pricePrecision={pricePrecision}
          plotRight={plotRight}
          onDragHandle={(handle, e) =>
            startDrag(e, { kind: 'fibchannel', id: drawing.id, end: handle, moved: false })
          }
          onDragBody={(e) =>
            startDrag(e, { kind: 'fibchannel', id: drawing.id, end: 'body', moved: false })
          }
        />
      )
    }

    if (drawing.type === 'rect') {
      const a = coords.toXY(drawing.t1, drawing.p1)
      const b = coords.toXY(drawing.t2, drawing.p2)
      if (!a || !b) return null
      return (
        <RectShape
          key={drawing.id}
          {...common}
          a={a}
          b={b}
          onDragHandle={(handle, e) =>
            startDrag(e, { kind: 'rect', id: drawing.id, handle, moved: false })
          }
          onDragBody={(e) =>
            startDrag(e, { kind: 'rect', id: drawing.id, handle: 'body', moved: false })
          }
        />
      )
    }

    if (isPositionDrawing(drawing)) {
      const preview = posPreview?.id === drawing.id ? posPreview : null
      const box = positionBox(drawing, coords, intervalSeconds, pricePrecision, plotRight, preview)
      if (!box) return null
      const priceLine = positionPriceLine(
        drawing,
        box,
        playheadCandle,
        candles(),
        coords,
        intervalSeconds
      )
      return (
        <PositionShape
          key={drawing.id}
          {...common}
          side={drawing.type}
          x={box.boxLeft}
          x2={box.boxRight}
          entryY={box.anchor.y}
          targetY={box.targetY}
          stopY={box.stopY}
          entryPrice={drawing.entry}
          targetPrice={box.targetPrice}
          stopPrice={box.stopPrice}
          topY={box.topY}
          bottomY={box.bottomY}
          pricePrecision={pricePrecision}
          priceLine={priceLine.line}
          priceLineTowardTp={priceLine.towardTp}
          onDragBox={(e) => startDrag(e, { kind: 'pos', id: drawing.id, end: 'body', moved: false })}
          onDragEntry={(e) =>
            startDrag(e, {
              kind: 'pos-entry',
              id: drawing.id,
              moved: false,
              axis: 'pending',
              startX: e.clientX,
              startY: e.clientY
            })
          }
          onDragTarget={(e) =>
            startDrag(e, { kind: 'pos-level', id: drawing.id, level: 'target', moved: false })
          }
          onDragStop={(e) =>
            startDrag(e, { kind: 'pos-level', id: drawing.id, level: 'stop', moved: false })
          }
        />
      )
    }

    return null
  }

  function renderPending(): ReactNode {
    if (!pendingTrend) return null
    const a = coords.toXY(pendingTrend.time, pendingTrend.price)
    if (!a) return null

    const firstHandle = (
      <circle cx={a.x} cy={a.y} r={4.5} fill={HANDLE_FILL} stroke={HANDLE_STROKE} strokeWidth={1.25} />
    )
    const rubberBand = hover && (
      <line
        x1={a.x}
        y1={a.y}
        x2={hover.x}
        y2={hover.y}
        stroke={DRAW_STROKE}
        strokeWidth={DRAW_WIDTH}
        strokeDasharray="4 3"
      />
    )

    if (drawTool === 'fib' && hover) {
      const hoverPrice = coords.yToPrice(hover.y)
      const levels =
        hoverPrice != null
          ? fibLevelsAt(pendingTrend.price, hoverPrice, (price) => coords.priceToY(price), fibLevelDefaults)
          : []
      return (
        <g key="pending">
          <FibShape
            a={a}
            b={hover}
            levels={levels}
            selected={false}
            labelColor={chrome.hintText}
            canSelect={false}
            canDraw={false}
            showHandles={false}
            pricePrecision={pricePrecision}
            plotRight={plotRight}
          />
          {firstHandle}
        </g>
      )
    }

    if (drawTool === 'fibchannel' && hover) {
      const hoverTime = coords.xToTime(hover.x)
      const hoverPrice = coords.yToPrice(hover.y)
      if (pendingTrendEnd) {
        const b = coords.toXY(pendingTrendEnd.time, pendingTrendEnd.price)
        if (b && hoverTime != null && hoverPrice != null) {
          const levels = fibChannelLevelsAt(
            pendingTrend,
            pendingTrendEnd,
            { time: hoverTime, price: hoverPrice },
            coords.toXY,
            fibLevelDefaults
          )
          return (
            <g key="pending">
              <FibChannelShape
                p1={a}
                p2={b}
                p3={hover}
                levels={levels}
                selected={false}
                labelColor={chrome.hintText}
                canSelect={false}
                canDraw={false}
                showHandles={false}
                pricePrecision={pricePrecision}
                plotRight={plotRight}
              />
              {firstHandle}
              <circle
                cx={b.x}
                cy={b.y}
                r={4.5}
                fill={HANDLE_FILL}
                stroke={HANDLE_STROKE}
                strokeWidth={1.25}
              />
            </g>
          )
        }
      }
      return (
        <g key="pending">
          {firstHandle}
          {rubberBand}
        </g>
      )
    }

    if (drawTool === 'vpfixed' && hover) {
      return (
        <g key="pending">
          <rect
            x={Math.min(a.x, hover.x)}
            y={0}
            width={Math.abs(hover.x - a.x)}
            height={plotBottom}
            fill={toolDefaults.vpfixed.fillColor ?? 'none'}
            stroke={HANDLE_FILL}
            strokeWidth={1}
            strokeDasharray="4 3"
          />
          {firstHandle}
        </g>
      )
    }

    if (drawTool === 'rect' && hover) {
      return (
        <g key="pending">
          <RectShape
            a={a}
            b={hover}
            selected={false}
            canSelect={false}
            canDraw={false}
            showHandles={false}
            style={toolDefaults.rect}
          />
          {firstHandle}
        </g>
      )
    }

    return (
      <g key="pending">
        {firstHandle}
        {rubberBand}
      </g>
    )
  }

  return (
    <>
      <svg
        data-snapshot-layer
        width={plotRight || 0}
        height={height || '100%'}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          zIndex: 2,
          height: '100%',
          width: plotRight,
          overflow: 'hidden',
          pointerEvents: placing ? 'auto' : 'none',
          cursor: placing ? 'crosshair' : undefined
        }}
        onClick={onClick}
        onMouseDown={onSvgMouseDown}
        onMouseMove={onMove}
        onMouseLeave={() => {
          if (dragRef.current?.kind === 'place-two') return
          haircross.apply(null)
          hoverRef.current = null
          setHover(null)
          if (placing) chart.clearCrosshairPosition()
        }}
      >
        {shownDrawings.map(renderDrawing)}
        {renderPending()}
        {placing && <HaircrossLines haircross={haircross} />}
      </svg>
      {renderAccessory()}
      {renderSelection()}
    </>
  )
})
