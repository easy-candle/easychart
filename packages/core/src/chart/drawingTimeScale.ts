import type { IChartApi, Logical } from 'lightweight-charts'
import { findIndexAtOrBefore, type Candle } from '../candleUtils'
import { TIMEFRAMES } from '../timeframes'

/** Longest candle we ship. A fill happened inside some bar no wider than this. */
const MAX_FILL_SPAN_SECONDS = TIMEFRAMES['1d'].seconds

const touchCache = new WeakMap<Candle[], Map<string, number | null>>()

const INDEX_ZERO = 0 as Logical
const INDEX_ONE = 1 as Logical

/** LWC returns 0 for non-integer logicals; sample two integer indexes instead. */
function indexUnitX(chart: IChartApi): { x0: number; unit: number } | null {
  const x0 = chart.timeScale().logicalToCoordinate(INDEX_ZERO)
  const x1 = chart.timeScale().logicalToCoordinate(INDEX_ONE)
  if (x0 == null || x1 == null) return null
  const unit = x1 - x0
  if (!Number.isFinite(unit) || unit === 0) return null
  return { x0, unit }
}

/** Map a logical index to unix seconds, including empty space past the last bar. */
export function logicalToUnixTime(
  logical: number,
  candles: Candle[],
  intervalSeconds: number
): number | null {
  if (!candles.length || !Number.isFinite(logical) || intervalSeconds <= 0) return null
  const lastIndex = candles.length - 1
  if (logical > lastIndex) {
    return candles[lastIndex].time + (logical - lastIndex) * intervalSeconds
  }
  if (logical < 0) {
    return candles[0].time + logical * intervalSeconds
  }
  const lo = Math.floor(logical)
  const hi = Math.min(lastIndex, Math.ceil(logical))
  const a = candles[lo]
  const b = candles[hi]
  if (!a) return null
  if (!b || hi === lo) return a.time
  return a.time + (b.time - a.time) * (logical - lo)
}

/** Inverse of logicalToUnixTime for overlay rendering outside the series. */
export function unixTimeToLogical(
  time: number,
  candles: Candle[],
  intervalSeconds: number
): number | null {
  if (!candles.length || !Number.isFinite(time) || intervalSeconds <= 0) return null
  const lastIndex = candles.length - 1
  const first = candles[0].time
  const last = candles[lastIndex].time
  if (time >= last) return lastIndex + (time - last) / intervalSeconds
  if (time <= first) return (time - first) / intervalSeconds

  let lo = 0
  let hi = lastIndex
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (candles[mid].time < time) lo = mid + 1
    else hi = mid
  }
  if (candles[lo].time === time) return lo
  const prev = Math.max(0, lo - 1)
  const a = candles[prev]
  const b = candles[lo]
  if (!a || !b || b.time === a.time) return prev
  return prev + (time - a.time) / (b.time - a.time)
}

export function logicalToX(chart: IChartApi, logical: number): number | null {
  if (!Number.isFinite(logical)) return null
  const unit = indexUnitX(chart)
  if (!unit) return null
  return unit.x0 + unit.unit * logical
}

export function xToUnixTime(
  chart: IChartApi,
  x: number,
  candles: Candle[],
  intervalSeconds: number
): number | null {
  const unit = indexUnitX(chart)
  if (!unit) return null
  const logical = (x - unit.x0) / unit.unit
  return logicalToUnixTime(logical, candles, intervalSeconds)
}

/** Move a timestamp by a logical (bar-index) delta so visual slope stays constant. */
export function shiftTimeByLogical(
  time: number,
  dLogical: number,
  candles: Candle[],
  intervalSeconds: number
): number {
  if (!Number.isFinite(dLogical) || dLogical === 0) return time
  const logical = unixTimeToLogical(time, candles, intervalSeconds)
  if (logical == null) return time
  return logicalToUnixTime(logical + dLogical, candles, intervalSeconds) ?? time
}

function priceInCandle(candle: Candle, price: number): boolean {
  return (
    Number.isFinite(candle.low) &&
    Number.isFinite(candle.high) &&
    candle.low <= price &&
    price <= candle.high
  )
}

/**
 * First bar at `time` or after it whose high/low trades `price`.
 * Starts on the bar that contains `time`, then walks forward at most one day.
 * One binary search plus a short scan; repeat lookups on the same series are cached.
 */
export function firstCandleTouchingPrice(
  candles: Candle[],
  time: number,
  price: number,
  intervalSeconds: number
): Candle | null {
  if (!candles.length || !Number.isFinite(time) || !Number.isFinite(price)) return null

  let bucket = touchCache.get(candles)
  if (!bucket) {
    bucket = new Map()
    touchCache.set(candles, bucket)
  }
  const key = `${time}|${price}|${intervalSeconds}`
  if (bucket.has(key)) {
    const cached = bucket.get(key)
    return cached == null ? null : (candles[cached] ?? null)
  }

  const step = Math.max(0, Math.floor(Number(intervalSeconds)) || 0)
  let index = findIndexAtOrBefore(candles, time)
  if (index < 0) index = 0
  else if (candles[index].time < time) {
    const contains = step > 0 && time < candles[index].time + step
    if (!contains) index += 1
  }

  const end = time + MAX_FILL_SPAN_SECONDS
  let found: number | null = null
  for (let i = index; i < candles.length; i += 1) {
    const candle = candles[i]
    if (candle.time > end) break
    if (priceInCandle(candle, price)) {
      found = i
      break
    }
  }
  bucket.set(key, found)
  return found == null ? null : candles[found]
}

export function isTimeInSeriesRange(
  time: number,
  candles: Candle[],
  intervalSeconds = 0
): boolean {
  if (!candles.length || !Number.isFinite(time)) return false
  const first = candles[0].time
  const last = candles[candles.length - 1].time
  if (time < first) return false
  const step = Math.max(0, Math.floor(Number(intervalSeconds)) || 0)
  if (step > 0) return time < last + step
  return time <= last
}
