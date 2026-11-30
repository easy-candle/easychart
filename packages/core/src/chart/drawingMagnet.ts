import { findIndexAtOrBefore, type Candle } from '../candleUtils'
import type { TrendPoint } from './drawingGeometry'

/**
 * Bar that owns `time`, or null when the pointer is outside the series.
 * The last bar is centered on its open, so anything past its right edge
 * (half an interval) is the blank margin and must not snap.
 */
export function candleAtTime(
  candles: Candle[],
  time: number,
  intervalSeconds: number
): Candle | null {
  if (!candles.length || !Number.isFinite(time) || !(intervalSeconds > 0)) return null
  const index = findIndexAtOrBefore(candles, time)
  if (index < 0) return null
  const candle = candles[index]
  if (!candle) return null
  const ownsUntil =
    index === candles.length - 1 ? intervalSeconds / 2 : intervalSeconds
  if (time >= candle.time + ownsUntil) return null
  return candle
}

/** Closer of the bar high/low. Equal distance prefers high. */
export function closerCandleHighLow(candle: Candle, price: number): number | null {
  const high = candle.high
  const low = candle.low
  if (!Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(price)) return null
  return Math.abs(price - high) <= Math.abs(price - low) ? high : low
}

/**
 * TradingView-style strong magnet: stick a drawing point to the candle under
 * the pointer, using that bar's high or low (whichever is closer).
 */
export function snapToCandleHighLow(
  candles: Candle[],
  time: number,
  price: number,
  intervalSeconds: number
): TrendPoint | null {
  const candle = candleAtTime(candles, time, intervalSeconds)
  if (!candle) return null
  const snappedPrice = closerCandleHighLow(candle, price)
  if (snappedPrice == null) return null
  return { time: candle.time, price: snappedPrice }
}

export function applyMagnetSnap(
  magnetOn: boolean,
  candles: Candle[],
  time: number,
  price: number,
  intervalSeconds: number
): TrendPoint {
  if (!magnetOn) return { time, price }
  return snapToCandleHighLow(candles, time, price, intervalSeconds) ?? { time, price }
}
