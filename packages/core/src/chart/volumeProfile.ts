import type { Candle } from '../candleUtils'
import { sanitizeCssColor } from '../cssColor'

/** `rows`: split the range into a fixed row count. `ticks`: each row spans `rowSize` ticks. */
export type VolumeProfileRowsLayout = 'rows' | 'ticks'
/** `updown`: stacked buy/sell. `total`: one bar per row. `delta`: up minus down. */
export type VolumeProfileVolumeMode = 'updown' | 'total' | 'delta'
/** Side of the range the histogram grows from. */
export type VolumeProfilePlacement = 'left' | 'right'

export type VolumeProfileSettings = {
  rowsLayout: VolumeProfileRowsLayout
  /** Row count (`rows` layout) or ticks per row (`ticks` layout). */
  rowSize: number
  volumeMode: VolumeProfileVolumeMode
  /** Share of the total volume the value area holds, in percent. */
  valueAreaPct: number
  placement: VolumeProfilePlacement
  /** Histogram width as a percent of the range width. */
  widthPct: number
  showHistogram: boolean
  showPoc: boolean
  /** Draw the VAH and VAL lines. */
  showValueArea: boolean
  /** Extend the POC line to the right edge of the chart. */
  extendPoc: boolean
  upColor: string
  downColor: string
  valueAreaUpColor: string
  valueAreaDownColor: string
  valueAreaLineColor: string
}

export const VOLUME_PROFILE_ROWS_MIN = 1
export const VOLUME_PROFILE_ROWS_MAX = 1000
export const VOLUME_PROFILE_TICKS_MAX = 100000
/** Hard ceiling on rows so a tiny tick size cannot build a huge histogram. */
export const VOLUME_PROFILE_MAX_ROWS = 2000

export const DEFAULT_VOLUME_PROFILE_SETTINGS: Readonly<VolumeProfileSettings> = {
  rowsLayout: 'rows',
  rowSize: 24,
  volumeMode: 'updown',
  valueAreaPct: 70,
  placement: 'left',
  widthPct: 30,
  showHistogram: true,
  showPoc: true,
  showValueArea: true,
  extendPoc: false,
  upColor: 'rgba(41, 98, 255, 0.3)',
  downColor: 'rgba(251, 192, 45, 0.3)',
  valueAreaUpColor: 'rgba(41, 98, 255, 0.7)',
  valueAreaDownColor: 'rgba(251, 192, 45, 0.7)',
  valueAreaLineColor: '#2962FF'
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.max(min, Math.min(max, Math.round(value)))
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/** Known settings with valid values; anything else falls back to `fallback`. */
export function sanitizeVolumeProfileSettings(
  raw: unknown,
  fallback: Readonly<VolumeProfileSettings> = DEFAULT_VOLUME_PROFILE_SETTINGS
): VolumeProfileSettings {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const rowsLayout: VolumeProfileRowsLayout =
    rec.rowsLayout === 'rows' || rec.rowsLayout === 'ticks' ? rec.rowsLayout : fallback.rowsLayout
  const rowSizeMax = rowsLayout === 'rows' ? VOLUME_PROFILE_ROWS_MAX : VOLUME_PROFILE_TICKS_MAX
  const rowSizeFallback =
    rowsLayout === fallback.rowsLayout
      ? fallback.rowSize
      : DEFAULT_VOLUME_PROFILE_SETTINGS.rowSize
  return {
    rowsLayout,
    rowSize: clampInt(rec.rowSize, VOLUME_PROFILE_ROWS_MIN, rowSizeMax, rowSizeFallback),
    volumeMode:
      rec.volumeMode === 'updown' || rec.volumeMode === 'total' || rec.volumeMode === 'delta'
        ? rec.volumeMode
        : fallback.volumeMode,
    valueAreaPct: clampInt(rec.valueAreaPct, 1, 100, fallback.valueAreaPct),
    placement: rec.placement === 'left' || rec.placement === 'right' ? rec.placement : fallback.placement,
    widthPct: clampInt(rec.widthPct, 5, 100, fallback.widthPct),
    showHistogram: bool(rec.showHistogram, fallback.showHistogram),
    showPoc: bool(rec.showPoc, fallback.showPoc),
    showValueArea: bool(rec.showValueArea, fallback.showValueArea),
    extendPoc: bool(rec.extendPoc, fallback.extendPoc),
    upColor: sanitizeCssColor(rec.upColor, fallback.upColor),
    downColor: sanitizeCssColor(rec.downColor, fallback.downColor),
    valueAreaUpColor: sanitizeCssColor(rec.valueAreaUpColor, fallback.valueAreaUpColor),
    valueAreaDownColor: sanitizeCssColor(rec.valueAreaDownColor, fallback.valueAreaDownColor),
    valueAreaLineColor: sanitizeCssColor(rec.valueAreaLineColor, fallback.valueAreaLineColor)
  }
}

/** Bars from a lower timeframe, oldest first, covering `[from, to)` in UTC seconds. */
export type LowerTimeframeBars = (from: number, to: number) => readonly Candle[] | null | undefined

/**
 * Chart bars from the one containing `from` through `to` (inclusive), each replaced by its lower-timeframe
 * bars when `lowerTimeframe` has any for that bar. A bar ends where the next one starts,
 * or `intervalSeconds` after it for the last one. Bars without lower-timeframe data
 * (gaps, the forming bar) keep their own range and volume. `playhead` patches or
 * extends the last bar, as the chart does with the forming candle.
 */
export function volumeProfileSourceBars(
  bars: readonly Candle[],
  from: number,
  to: number,
  intervalSeconds: number,
  lowerTimeframe?: LowerTimeframeBars | null,
  playhead?: Candle | null
): Candle[] {
  const lo = Math.min(from, to)
  const hi = Math.max(from, to)
  let start = 0
  let end = bars.length
  while (start < end) {
    const mid = (start + end) >> 1
    if (bars[mid].time < lo) start = mid + 1
    else end = mid
  }
  // An anchor between bar opens belongs to the bar it falls in.
  const prev = bars[start - 1]
  if (prev && bars[start]?.time !== lo && lo - prev.time < Math.max(1, intervalSeconds)) start -= 1
  const inRange: Candle[] = []
  for (let i = start; i < bars.length && bars[i].time <= hi; i++) inRange.push(bars[i])
  if (playhead && Number.isFinite(playhead.time) && playhead.time >= lo && playhead.time <= hi) {
    const last = inRange[inRange.length - 1]
    if (last && last.time === playhead.time) inRange[inRange.length - 1] = playhead
    else if (!last || playhead.time > last.time) {
      const next = bars[start + inRange.length]
      if (!next || next.time > playhead.time) inRange.push(playhead)
    }
  }
  const ends: number[] = []
  for (let i = 0; i < inRange.length; i++) {
    const next = inRange[i + 1] ?? bars[start + i + 1]
    const fallback = inRange[i].time + Math.max(1, intervalSeconds)
    ends.push(next && next.time > inRange[i].time ? next.time : fallback)
  }
  if (inRange.length === 0 || !lowerTimeframe) return inRange

  const ltf = lowerTimeframe(inRange[0].time, ends[ends.length - 1])
  if (!ltf || ltf.length === 0) return inRange

  const out: Candle[] = []
  let j = 0
  for (let i = 0; i < inRange.length; i++) {
    const bar = inRange[i]
    const end = ends[i]
    while (j < ltf.length && ltf[j].time < bar.time) j++
    const before = out.length
    while (j < ltf.length && ltf[j].time < end) {
      out.push(ltf[j])
      j++
    }
    if (out.length === before) out.push(bar)
  }
  return out
}

export type VolumeProfileRow = {
  low: number
  high: number
  up: number
  down: number
}

export type VolumeProfile = {
  rows: VolumeProfileRow[]
  low: number
  high: number
  rowHeight: number
  /** Sum of every row's volume. Zero when the bars carry no volume. */
  total: number
  /** Largest row value in the chosen volume mode (|delta| for delta). */
  maxRowValue: number
  pocIndex: number
  /** Value area as inclusive row indexes. */
  valueAreaLow: number
  valueAreaHigh: number
  /** Middle price of the POC row. */
  poc: number
  vah: number
  val: number
}

function rowTotal(row: VolumeProfileRow): number {
  return row.up + row.down
}

/** Bar size of `row` in `mode`; delta is unsigned. */
export function volumeProfileRowValue(row: VolumeProfileRow, mode: VolumeProfileVolumeMode): number {
  return mode === 'delta' ? Math.abs(row.up - row.down) : row.up + row.down
}

export type VolumeProfileOptions = {
  /** Smallest price step, used by the `ticks` layout and flat ranges. */
  tickSize?: number
}

/** Profile of `bars`, or null when none has a finite price range. */
export function computeVolumeProfile(
  bars: readonly Candle[],
  settings: Pick<VolumeProfileSettings, 'rowsLayout' | 'rowSize' | 'valueAreaPct' | 'volumeMode'>,
  options: VolumeProfileOptions = {}
): VolumeProfile | null {
  let low = Infinity
  let high = -Infinity
  for (const bar of bars) {
    if (!Number.isFinite(bar.low) || !Number.isFinite(bar.high)) continue
    if (bar.low < low) low = bar.low
    if (bar.high > high) high = bar.high
  }
  if (!Number.isFinite(low) || !Number.isFinite(high)) return null

  const tick = options.tickSize && options.tickSize > 0 ? options.tickSize : 0
  let rowCount: number
  let rowHeight: number
  if (settings.rowsLayout === 'ticks' && tick > 0) {
    rowHeight = Math.max(1, settings.rowSize) * tick
    rowCount = Math.max(1, Math.ceil((high - low) / rowHeight - 1e-9))
    if (rowCount > VOLUME_PROFILE_MAX_ROWS) {
      rowCount = VOLUME_PROFILE_MAX_ROWS
      rowHeight = (high - low) / rowCount
    }
  } else {
    rowCount = Math.max(1, Math.min(VOLUME_PROFILE_MAX_ROWS, Math.round(settings.rowSize)))
    rowHeight = (high - low) / rowCount
  }
  if (!(rowHeight > 0)) {
    // Flat range: one row around the price.
    rowCount = 1
    rowHeight = tick > 0 ? tick : Math.max(Math.abs(low) * 1e-6, 1e-9)
    low -= rowHeight / 2
    high = low + rowHeight
  }

  const rows: VolumeProfileRow[] = []
  for (let i = 0; i < rowCount; i++) {
    rows.push({ low: low + i * rowHeight, high: low + (i + 1) * rowHeight, up: 0, down: 0 })
  }

  const rowOf = (price: number): number =>
    Math.max(0, Math.min(rowCount - 1, Math.floor((price - low) / rowHeight)))

  for (const bar of bars) {
    const volume = bar.volume
    if (volume == null || !(volume > 0)) continue
    if (!Number.isFinite(bar.low) || !Number.isFinite(bar.high)) continue
    const isUp = !(bar.close < bar.open)
    const span = bar.high - bar.low
    const first = rowOf(bar.low)
    const last = rowOf(bar.high)
    if (!(span > 0) || first === last) {
      const row = rows[rowOf((bar.low + bar.high) / 2)]
      if (isUp) row.up += volume
      else row.down += volume
      continue
    }
    for (let i = first; i <= last; i++) {
      const row = rows[i]
      const overlap = Math.min(bar.high, row.high) - Math.max(bar.low, row.low)
      if (!(overlap > 0)) continue
      const share = (volume * overlap) / span
      if (isUp) row.up += share
      else row.down += share
    }
  }

  let total = 0
  let pocIndex = 0
  let pocVolume = -1
  const mid = (rowCount - 1) / 2
  for (let i = 0; i < rowCount; i++) {
    const v = rowTotal(rows[i])
    total += v
    // Ties go to the row nearest the middle of the range.
    if (v > pocVolume || (v === pocVolume && Math.abs(i - mid) < Math.abs(pocIndex - mid))) {
      pocVolume = v
      pocIndex = i
    }
  }

  let maxRowValue = 0
  for (const row of rows) {
    const value = volumeProfileRowValue(row, settings.volumeMode)
    if (value > maxRowValue) maxRowValue = value
  }

  let vaLow = pocIndex
  let vaHigh = pocIndex
  if (total > 0) {
    const target = (total * Math.max(0, Math.min(100, settings.valueAreaPct))) / 100
    let acc = rowTotal(rows[pocIndex])
    while (acc < target && (vaLow > 0 || vaHigh < rowCount - 1)) {
      const above = vaHigh < rowCount - 1 ? rowTotal(rows[vaHigh + 1]) : -1
      const below = vaLow > 0 ? rowTotal(rows[vaLow - 1]) : -1
      if (above >= below) {
        vaHigh += 1
        acc += above
      } else {
        vaLow -= 1
        acc += below
      }
    }
  }

  return {
    rows,
    low,
    high,
    rowHeight,
    total,
    maxRowValue,
    pocIndex,
    valueAreaLow: vaLow,
    valueAreaHigh: vaHigh,
    poc: (rows[pocIndex].low + rows[pocIndex].high) / 2,
    vah: rows[vaHigh].high,
    val: rows[vaLow].low
  }
}
