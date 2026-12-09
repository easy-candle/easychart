import { memo, useMemo, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import type { DrawingStyle, VolumeProfileDrawing } from '@easy-candle/easychart-core/chart/drawingGeometry'
import { isCssColor } from '@easy-candle/easychart-core/cssColor'
import {
  computeVolumeProfile,
  volumeProfileRowValue,
  volumeProfileSourceBars,
  type LowerTimeframeBars,
  type VolumeProfile,
  type VolumeProfileSettings
} from '@easy-candle/easychart-core/chart/volumeProfile'
import { DRAW_STROKE, HANDLE_FILL, HandleDot, drawingDashArray } from './DrawingShapes'
import { interactive, PASSIVE, PASSIVE_TEXT, UI_FONT_STACK } from './svgStyles'
import { useChartDataVersion, useChartLayer } from '../layers/ChartLayers'

/** Where volume profiles read bars finer than the chart's, e.g. 1m bars for an H1 chart. */
export type VolumeProfileSource = {
  /**
   * Bars covering `[from, to)` in UTC seconds, oldest first. Return only bars the user
   * may see (in a replay, none past the playhead). Null or empty uses the chart bars.
   */
  lowerTimeframeBars?: LowerTimeframeBars
  /** Change it when `lowerTimeframeBars` would return different data, to recompute. */
  revision?: string | number
}

export type VolumeProfileHandle = 'start' | 'end' | 'anchor'

/** Narrowest histogram, so a profile over a few bars stays readable. */
const MIN_HISTOGRAM_W = 24
const EMPTY_CANDLES: Candle[] = []

function tickSizeOf(precision: number): number {
  return Math.pow(10, -Math.max(0, Math.min(12, precision)))
}

function settingsKey(s: VolumeProfileSettings): string {
  return `${s.rowsLayout}|${s.rowSize}|${s.valueAreaPct}|${s.volumeMode}`
}

function barKey(bar: Candle | undefined | null): string {
  if (!bar) return '-'
  return `${bar.time},${bar.open},${bar.high},${bar.low},${bar.close},${bar.volume ?? ''}`
}

type ShapeProps = {
  drawing: VolumeProfileDrawing
  settings: VolumeProfileSettings
  source?: VolumeProfileSource
  selected: boolean
  canSelect: boolean
  canDraw: boolean
  showHandles: boolean
  style?: DrawingStyle
  hintColor: string
  onSelect: (event: ReactMouseEvent) => void
  onMouseEnter: () => void
  onMouseLeave: () => void
  onDragHandle: (handle: VolumeProfileHandle, event: ReactMouseEvent) => void
  onDragBody: (event: ReactMouseEvent) => void
}

/**
 * A fixed-range or anchored volume profile. Computes from the pane's bars (plus the
 * host's lower-timeframe bars) and re-renders on new ticks as well as pan and zoom.
 */
export const VolumeProfileShape = memo(function VolumeProfileShape({
  drawing,
  settings,
  source,
  selected,
  canSelect,
  canDraw,
  showHandles,
  style,
  hintColor,
  onSelect,
  onMouseEnter,
  onMouseLeave,
  onDragHandle,
  onDragBody
}: ShapeProps): ReactNode {
  const { coords, candlesRef, currentCandleRef, intervalSeconds, pricePrecision } = useChartLayer()
  useChartDataVersion()

  const bars = candlesRef.current ?? EMPTY_CANDLES
  const playhead = currentCandleRef.current
  const lastBar =
    playhead && (bars.length === 0 || playhead.time >= bars[bars.length - 1].time)
      ? playhead
      : bars[bars.length - 1]

  const anchored = drawing.type === 'vpanchored'
  const from = anchored ? drawing.t : Math.min(drawing.t1, drawing.t2)
  const to = anchored ? Infinity : Math.max(drawing.t1, drawing.t2)
  const rangeTouchesEnd = lastBar != null && lastBar.time <= to
  const lastInRangeKey = rangeTouchesEnd ? barKey(lastBar) : `${bars.length > 0 ? 'x' : '-'}`

  // Recompute only when the inputs or the bars inside the range change.
  const key = [
    from,
    to,
    bars.length,
    bars[0]?.time ?? '',
    lastInRangeKey,
    intervalSeconds,
    pricePrecision,
    settingsKey(settings),
    source?.revision ?? '',
    source?.lowerTimeframeBars ? 1 : 0
  ].join('|')

  const profile: VolumeProfile | null = useMemo(() => {
    const inRange = volumeProfileSourceBars(
      candlesRef.current ?? EMPTY_CANDLES,
      from,
      to,
      intervalSeconds,
      source?.lowerTimeframeBars,
      currentCandleRef.current
    )
    if (inRange.length === 0) return null
    return computeVolumeProfile(inRange, settings, { tickSize: tickSizeOf(pricePrecision) })
  }, [key])

  const { plotRight } = coords.plotSize()
  const xStart = coords.timeToX(from, { clampFuture: false })
  const endTime = anchored ? lastBar?.time : to
  const xEnd = endTime == null ? null : coords.timeToX(endTime, { clampFuture: false })
  if (xStart == null || xEnd == null) return null

  const left = Math.min(xStart, xEnd)
  const right = Math.max(xStart, xEnd)
  const handles: { handle: VolumeProfileHandle; x: number; y: number }[] = []
  if (drawing.type === 'vpanchored') {
    const y = coords.priceToY(drawing.price)
    if (y != null) handles.push({ handle: 'anchor', x: xStart, y })
  } else {
    const a = coords.toXY(drawing.t1, drawing.p1)
    const b = coords.toXY(drawing.t2, drawing.p2)
    if (a) handles.push({ handle: 'start', x: a.x, y: a.y })
    if (b) handles.push({ handle: 'end', x: b.x, y: b.y })
  }

  const yHigh = profile ? coords.priceToY(profile.high) : null
  const yLow = profile ? coords.priceToY(profile.low) : null
  const pocColor = style?.color ?? DRAW_STROKE
  const handleEls =
    canDraw && showHandles
      ? handles.map((h) => (
          <HandleDot
            key={h.handle}
            x={h.x}
            y={h.y}
            selected={selected}
            cursor={h.handle === 'anchor' ? 'cursor-move' : 'cursor-ew-resize'}
            onMouseDown={(e) => onDragHandle(h.handle, e)}
            onClick={canSelect ? onSelect : undefined}
          />
        ))
      : null

  if (!profile || yHigh == null || yLow == null) {
    return <g onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>{handleEls}</g>
  }

  const top = Math.min(yHigh, yLow)
  const bottom = Math.max(yHigh, yLow)
  const rangeW = right - left
  const histW = Math.max(MIN_HISTOGRAM_W, (rangeW * settings.widthPct) / 100)
  const growsRight = settings.placement === 'left'
  const baseX = growsRight ? left : right
  const scale = profile.maxRowValue > 0 ? histW / profile.maxRowValue : 0
  const fill =
    drawing.type === 'vpfixed' && isCssColor(style?.fillColor) ? style.fillColor : undefined

  const rowEls: ReactNode[] = []
  if (settings.showHistogram && scale > 0) {
    profile.rows.forEach((row, i) => {
      const y1 = coords.priceToY(row.high)
      const y2 = coords.priceToY(row.low)
      if (y1 == null || y2 == null) return
      const rowTop = Math.min(y1, y2)
      const rawH = Math.abs(y2 - y1)
      const gap = rawH > 3 ? 1 : 0
      const h = Math.max(0.5, rawH - gap)
      const inVa = i >= profile.valueAreaLow && i <= profile.valueAreaHigh
      const upColor = inVa ? settings.valueAreaUpColor : settings.upColor
      const downColor = inVa ? settings.valueAreaDownColor : settings.downColor
      const segments: { w: number; color: string }[] =
        settings.volumeMode === 'updown'
          ? [
              { w: row.up * scale, color: upColor },
              { w: row.down * scale, color: downColor }
            ]
          : settings.volumeMode === 'total'
            ? [{ w: (row.up + row.down) * scale, color: upColor }]
            : [
                {
                  w: volumeProfileRowValue(row, 'delta') * scale,
                  color: row.up >= row.down ? upColor : downColor
                }
              ]
      let offset = 0
      segments.forEach((seg, k) => {
        if (!(seg.w > 0)) return
        const x = growsRight ? baseX + offset : baseX - offset - seg.w
        rowEls.push(
          <rect key={`${i}-${k}`} x={x} y={rowTop} width={seg.w} height={h} fill={seg.color} style={PASSIVE} />
        )
        offset += seg.w
      })
    })
  }

  const pocY = coords.priceToY(profile.poc)
  const vahY = coords.priceToY(profile.vah)
  const valY = coords.priceToY(profile.val)
  const lineRight = settings.extendPoc ? plotRight : right
  const bodyW = Math.max(rangeW, histW, 1)
  const bodyX = growsRight ? left : Math.min(left, right - bodyW)

  return (
    <g onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
      {fill && (
        <rect x={left} y={top} width={Math.max(rangeW, 1)} height={bottom - top} fill={fill} style={PASSIVE} />
      )}
      {rowEls}
      {settings.showValueArea && profile.total > 0 && (
        <>
          {vahY != null && (
            <line x1={left} x2={right} y1={vahY} y2={vahY} stroke={settings.valueAreaLineColor} strokeWidth={1} style={PASSIVE} />
          )}
          {valY != null && (
            <line x1={left} x2={right} y1={valY} y2={valY} stroke={settings.valueAreaLineColor} strokeWidth={1} style={PASSIVE} />
          )}
        </>
      )}
      {settings.showPoc && profile.total > 0 && pocY != null && (
        <line
          x1={left}
          x2={lineRight}
          y1={pocY}
          y2={pocY}
          stroke={pocColor}
          strokeWidth={style?.lineWidth ?? 2}
          strokeDasharray={drawingDashArray(style)}
          style={PASSIVE}
        />
      )}
      {profile.total === 0 && (
        <text
          x={left + 4}
          y={(top + bottom) / 2}
          fill={hintColor}
          fontSize={11}
          fontFamily={UI_FONT_STACK}
          style={PASSIVE_TEXT}
        >
          No volume data
        </text>
      )}
      {selected && (
        <rect
          x={left}
          y={top}
          width={Math.max(rangeW, 1)}
          height={bottom - top}
          fill="none"
          stroke={HANDLE_FILL}
          strokeWidth={1}
          strokeDasharray="4 3"
          style={PASSIVE}
        />
      )}
      {canDraw && (
        <rect
          data-testid="volume-profile-body"
          x={bodyX}
          y={top}
          width={bodyW}
          height={Math.max(bottom - top, 1)}
          fill="transparent"
          style={interactive('cursor-move')}
          onMouseDown={onDragBody}
          onClick={canSelect ? onSelect : undefined}
        />
      )}
      {handleEls}
    </g>
  )
})
