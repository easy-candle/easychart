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

function prefixSum(data: OverlayPoint[]): number {
  let sum = 0
  for (let index = 0; index < data.length - 1; index += 1) {
    sum += data[index]?.value ?? 0
  }
  return sum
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
  if (!first || !last || first.time !== previous.firstTime || first.value !== previous.firstValue) return false
  const nextPrefix = prefixSum(data)
  if (data.length === previous.length) {
    return last.time === previous.lastTime && nextPrefix === previous.prefixSum
  }
  if (data.length !== previous.length + 1) return false
  const beforeLast = data[data.length - 2]
  return Boolean(
    beforeLast &&
      beforeLast.time === previous.lastTime &&
      beforeLast.value === previous.lastValue &&
      last.time >= previous.lastTime &&
      nextPrefix === previous.prefixSum + previous.lastValue
  )
}
