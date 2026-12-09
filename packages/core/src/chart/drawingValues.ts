import {
  DEFAULT_FIB_LEVELS,
  fibChannelSegment,
  fibLevelsOf,
  fibPriceAtLevel,
  resolvedPositionLevels,
  type Drawing,
  type FibLevelConfig,
  type TrendPoint,
  type VisiblePriceRange
} from './drawingGeometry'

export type FibLevelValue = { ratio: number; price: number }
export type FibChannelLevelValue = { ratio: number; start: TrendPoint; end: TrendPoint }

/** Prices and measurements a drawing represents, by drawing type. */
export type DrawingValues =
  | { type: 'hline'; price: number }
  | { type: 'vline'; time: number }
  | { type: 'trendline'; start: TrendPoint; end: TrendPoint }
  | { type: 'fib'; levels: FibLevelValue[] }
  | { type: 'fibchannel'; levels: FibChannelLevelValue[] }
  | { type: 'rect'; top: number; bottom: number; from: number; to: number }
  | {
      type: 'long' | 'short'
      entry: number
      /** Explicit level, or the default placement for `priceRange` when unset. */
      target: number | null
      stop: number | null
      /** Distance from entry to stop, positive when the stop is on the losing side. */
      risk: number | null
      /** Distance from entry to target, positive when the target is on the winning side. */
      reward: number | null
      /** reward / risk; null when either side is missing or risk is not positive. */
      riskReward: number | null
    }
  /** Time span the profile covers. `to` is null for an anchored profile (open to the latest bar). */
  | { type: 'vpfixed' | 'vpanchored'; from: number; to: number | null }

export type DrawingValueOptions = {
  /** Levels for fib drawings without their own. Defaults to the standard set. */
  fibLevels?: readonly FibLevelConfig[]
  /** Visible price range, used to place unset position levels like the chart does. */
  priceRange?: VisiblePriceRange | null
}

export function drawingValues(drawing: Drawing, options: DrawingValueOptions = {}): DrawingValues {
  const defaults = options.fibLevels ?? DEFAULT_FIB_LEVELS
  switch (drawing.type) {
    case 'hline':
      return { type: 'hline', price: drawing.price }
    case 'vline':
      return { type: 'vline', time: drawing.time }
    case 'trendline':
      return {
        type: 'trendline',
        start: { time: drawing.t1, price: drawing.p1 },
        end: { time: drawing.t2, price: drawing.p2 }
      }
    case 'fib':
      return {
        type: 'fib',
        levels: fibLevelsOf(drawing, defaults).map((level) => ({
          ratio: level.ratio,
          price: fibPriceAtLevel(drawing.p1, drawing.p2, level.ratio)
        }))
      }
    case 'fibchannel': {
      const p1 = { time: drawing.t1, price: drawing.p1 }
      const p2 = { time: drawing.t2, price: drawing.p2 }
      const p3 = { time: drawing.t3, price: drawing.p3 }
      return {
        type: 'fibchannel',
        levels: fibLevelsOf(drawing, defaults).map((level) => {
          const { a, b } = fibChannelSegment(p1, p2, p3, level.ratio)
          return { ratio: level.ratio, start: a, end: b }
        })
      }
    }
    case 'rect':
      return {
        type: 'rect',
        top: Math.max(drawing.p1, drawing.p2),
        bottom: Math.min(drawing.p1, drawing.p2),
        from: Math.min(drawing.t1, drawing.t2),
        to: Math.max(drawing.t1, drawing.t2)
      }
    case 'long':
    case 'short': {
      const { target, stop } = resolvedPositionLevels(drawing, options.priceRange)
      const sign = drawing.type === 'long' ? 1 : -1
      const risk = stop == null ? null : (drawing.entry - stop) * sign
      const reward = target == null ? null : (target - drawing.entry) * sign
      const riskReward = risk != null && reward != null && risk > 0 ? reward / risk : null
      return { type: drawing.type, entry: drawing.entry, target, stop, risk, reward, riskReward }
    }
    case 'vpfixed':
      return {
        type: 'vpfixed',
        from: Math.min(drawing.t1, drawing.t2),
        to: Math.max(drawing.t1, drawing.t2)
      }
    case 'vpanchored':
      return { type: 'vpanchored', from: drawing.t, to: null }
  }
}

/**
 * Price on a line drawing at `time`: the level of a horizontal line, or the point on the
 * infinite line through a trendline's anchors. Null for other drawing types.
 *
 * `toIndex` maps a time to a bar index (fractional allowed). The chart draws trendlines
 * straight in bar space, so pass it to match what is on screen across session gaps.
 * Without it the line is straight in time.
 */
export function drawingPriceAt(
  drawing: Drawing,
  time: number,
  toIndex: (time: number) => number | null = (t) => t
): number | null {
  if (drawing.type === 'hline') return drawing.price
  if (drawing.type !== 'trendline') return null
  const x1 = toIndex(drawing.t1)
  const x2 = toIndex(drawing.t2)
  const x = toIndex(time)
  if (x1 == null || x2 == null || x == null) return null
  if (x1 === x2) return x === x1 ? drawing.p1 : null
  return drawing.p1 + ((drawing.p2 - drawing.p1) * (x - x1)) / (x2 - x1)
}
