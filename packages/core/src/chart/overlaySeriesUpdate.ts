import type { OverlayPoint } from '../indicators'

export type LineOverlayCursor = {
  length: number
  firstTime: number
  lastTime: number
  firstValue: number
  lastValue: number
  /** Sum of every value except the last. A forming bar leaves this unchanged. */
  prefixSum: number
}

/** Gaps (non-finite values) count as 0, so a gapped line can still be patched. */
function prefixSum(data: OverlayPoint[]): number {
  let sum = 0
  for (let index = 0; index < data.length - 1; index += 1) {
    const value = data[index]?.value ?? 0
    if (Number.isFinite(value)) sum += value
  }
  return sum
}

/** Equal values, with two gaps (NaN) counting as equal. */
function same(a: number, b: number): boolean {
  return a === b || (Number.isNaN(a) && Number.isNaN(b))
}

export function lineOverlayCursor(data: OverlayPoint[]): LineOverlayCursor | null {
  if (!data.length) return null
  const first = data[0]
  const last = data[data.length - 1]
  if (!first || !last) return null
  return {
    length: data.length,
    firstTime: first.time,
    lastTime: last.time,
    firstValue: first.value,
    lastValue: last.value,
    prefixSum: prefixSum(data)
  }
}

/**
 * A forming bar keeps the same earlier points and last time. A new bar appends
 * one point. A settings change that rewrites values on the same times replaces
 * the line. Jumps, prepends, and timeframe changes replace it too.
 */
export function lineOverlayCanPatch(
  previous: LineOverlayCursor | null,
  data: OverlayPoint[]
): boolean {
  if (!previous || data.length === 0) return false
  const first = data[0]
  const last = data[data.length - 1]
  if (!first || !last || first.time !== previous.firstTime || !same(first.value, previous.firstValue)) return false
  const nextPrefix = prefixSum(data)
  if (data.length === previous.length) {
    return last.time === previous.lastTime && nextPrefix === previous.prefixSum
  }
  if (data.length !== previous.length + 1) return false
  const beforeLast = data[data.length - 2]
  return Boolean(
    beforeLast &&
      beforeLast.time === previous.lastTime &&
      same(beforeLast.value, previous.lastValue) &&
      last.time >= previous.lastTime &&
      nextPrefix === previous.prefixSum + (Number.isFinite(previous.lastValue) ? previous.lastValue : 0)
  )
}

export type LineRow = { time: number; value?: number; color?: string }

const TRANSPARENT = 'rgba(0, 0, 0, 0)'

/**
 * Line series rows that really break at gaps. lightweight-charts draws a line straight across
 * whitespace points and colors each segment by its starting point, so the last point before a gap
 * is made transparent: the segment that would bridge the gap is not drawn.
 */
export function gapAwareRows(points: readonly { time: number; value: number; color?: string }[]): LineRow[] {
  const rows: LineRow[] = new Array(points.length)
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]
    if (!Number.isFinite(point.value)) {
      rows[index] = { time: point.time }
      continue
    }
    const next = points[index + 1]
    const color = next && !Number.isFinite(next.value) ? TRANSPARENT : point.color
    rows[index] = color ? { time: point.time, value: point.value, color } : { time: point.time, value: point.value }
  }
  return rows
}

/** A patch keeps gaps right only when neither of the last two points is a gap. */
export function tailHasGap(points: readonly { value: number }[]): boolean {
  const last = points[points.length - 1]
  const before = points[points.length - 2]
  return (last != null && !Number.isFinite(last.value)) || (before != null && !Number.isFinite(before.value))
}
