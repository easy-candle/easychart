export type TimeframeConfig = {
  id: string
  label: string
  binanceInterval: string
  seconds: number
}

export const TIMEFRAMES: Record<string, TimeframeConfig> = {
  '1m': { id: '1m', label: '1m', binanceInterval: '1m', seconds: 60 },
  '3m': { id: '3m', label: '3m', binanceInterval: '3m', seconds: 180 },
  '5m': { id: '5m', label: '5m', binanceInterval: '5m', seconds: 300 },
  '15m': { id: '15m', label: '15m', binanceInterval: '15m', seconds: 900 },
  '30m': { id: '30m', label: '30m', binanceInterval: '30m', seconds: 1800 },
  '1h': { id: '1h', label: '1h', binanceInterval: '1h', seconds: 3600 },
  '2h': { id: '2h', label: '2h', binanceInterval: '2h', seconds: 7200 },
  '4h': { id: '4h', label: '4h', binanceInterval: '4h', seconds: 14400 },
  '6h': { id: '6h', label: '6h', binanceInterval: '6h', seconds: 21600 },
  '8h': { id: '8h', label: '8h', binanceInterval: '8h', seconds: 28800 },
  '12h': { id: '12h', label: '12h', binanceInterval: '12h', seconds: 43200 },
  '1d': { id: '1d', label: '1d', binanceInterval: '1d', seconds: 86400 },
  '3d': { id: '3d', label: '3d', binanceInterval: '3d', seconds: 259200 },
  '1w': { id: '1w', label: '1w', binanceInterval: '1w', seconds: 604800 },
  /** Nominal 30 days. Ordering and open-bar checks only; boundaries are calendar UTC. */
  '1M': { id: '1M', label: '1M', binanceInterval: '1M', seconds: 30 * 86400 }
}

export const TIMEFRAME_IDS: string[] = Object.keys(TIMEFRAMES)

export const TIMEFRAME_GROUPS = [
  { id: 'minutes', label: 'Minutes', ids: ['1m', '3m', '5m', '15m', '30m'] },
  { id: 'hours', label: 'Hours', ids: ['1h', '2h', '4h', '6h', '8h', '12h'] },
  { id: 'days', label: 'Days', ids: ['1d', '3d', '1w', '1M'] }
] as const

export const DEFAULT_TIMEFRAME = '15m'

export const MINUTE_SECONDS = TIMEFRAMES['1m'].seconds

/** Allowlisted Binance intervals. */
export const ALLOWED_INTERVALS = new Set(
  TIMEFRAME_IDS.map((id) => TIMEFRAMES[id].binanceInterval)
)

export function isAllowedInterval(interval: string): boolean {
  return ALLOWED_INTERVALS.has(String(interval || ''))
}

const DAY_SECONDS = 86400
/**
 * Monday-aligned week. Unix epoch is Thursday, so the previous Monday is
 * 3 days earlier (t ≡ -3 days). Adding 3 days lands on Sunday.
 */
const WEEK_SECONDS = 604800
const WEEK_MONDAY_OFFSET_SECONDS = -3 * DAY_SECONDS
/** Nominal month length. Real 1M buckets use calendar UTC months. */
const MONTH_NOMINAL_SECONDS = 30 * DAY_SECONDS

/**
 * Floor `timeSeconds` onto the candle open for `intervalSeconds`.
 * Fixed steps use the UTC epoch grid. Weeks floor to Monday 00:00 UTC.
 * The nominal month length floors to the UTC calendar month start.
 * Non-finite input returns 0.
 */
export function bucketOpenSeconds(timeSeconds: number, intervalSeconds: number): number {
  const t = Math.floor(Number(timeSeconds))
  const step = Math.max(1, Math.floor(Number(intervalSeconds)) || 1)
  if (!Number.isFinite(t)) return 0

  if (step === WEEK_SECONDS) {
    return (
      Math.floor((t - WEEK_MONDAY_OFFSET_SECONDS) / WEEK_SECONDS) * WEEK_SECONDS +
      WEEK_MONDAY_OFFSET_SECONDS
    )
  }

  if (step === MONTH_NOMINAL_SECONDS) {
    const date = new Date(t * 1000)
    const monthStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000
    return Number.isFinite(monthStart) ? monthStart : 0
  }

  return Math.floor(t / step) * step
}

/**
 * Last UTC second covered by the bucket that opens at `openSeconds`.
 * Fixed steps, and Monday-aligned weeks, cover `open + step - 1`.
 * Nominal months cover through the last UTC second before the next calendar month.
 * Non-finite input returns 0.
 */
export function bucketCoverEnd(openSeconds: number, intervalSeconds: number): number {
  const open = Math.floor(Number(openSeconds))
  const step = Math.max(1, Math.floor(Number(intervalSeconds)) || 1)
  if (!Number.isFinite(open)) return 0

  if (step === MONTH_NOMINAL_SECONDS) {
    const date = new Date(open * 1000)
    const nextMonth = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / 1000
    if (!Number.isFinite(nextMonth)) return 0
    return nextMonth - 1
  }

  return open + step - 1
}

/**
 * Floor a UTC open time onto the candle open for `intervalSeconds`.
 * Used when remapping the replay playhead across timeframes.
 */
export function alignTimeToInterval(timeSeconds: number, intervalSeconds: number): number {
  return bucketOpenSeconds(timeSeconds, intervalSeconds)
}

/**
 * Last UTC second covered by the candle that opens at `openTimeSeconds`.
 * Used to sync a follower pane so that e.g. one 5m step reveals five 1m bars.
 */
export function playheadCoverEnd(openTimeSeconds: number, intervalSeconds: number): number {
  return bucketCoverEnd(openTimeSeconds, intervalSeconds)
}

/**
 * UTC second the follower pane should seek to so its visible bars stay in
 * lockstep with the driver's current candle.
 *
 * Finer or equal follower: reveal every follower bar covered by the driver
 * candle (one 5m step shows five 1m bars).
 * Coarser follower: reveal the HTF bar as soon as any driver bar in that
 * period plays. Published OHLC for that bar is formed from driver bars so
 * far (live-style), not the completed bucket.
 */
export function followerPlayheadCover(
  driverOpenSeconds: number,
  driverIntervalSeconds: number,
  followerIntervalSeconds: number,
  clockSeconds?: number
): number {
  const driverCover = playheadCoverEnd(driverOpenSeconds, driverIntervalSeconds)
  const driverStep = Math.max(1, Math.floor(Number(driverIntervalSeconds)) || 1)
  const followerStep = Math.max(1, Math.floor(Number(followerIntervalSeconds)) || 1)
  const clock =
    clockSeconds != null && Number.isFinite(Number(clockSeconds))
      ? Math.floor(Number(clockSeconds))
      : null

  if (followerStep <= driverStep) {
    if (clock != null) return Math.min(driverCover, clock)
    return driverCover
  }

  const htfOpen = alignTimeToInterval(driverOpenSeconds, followerStep)
  return playheadCoverEnd(htfOpen, followerStep)
}

/**
 * UTC second to seek a coarser pane to after a waiting price is touched on a
 * finer bar. Reveals the HTF candle whose period contains the touch.
 */
export function coarserTouchedCover(
  touchOpenSeconds: number,
  coarserIntervalSeconds: number
): number {
  const htfOpen = alignTimeToInterval(touchOpenSeconds, coarserIntervalSeconds)
  return playheadCoverEnd(htfOpen, coarserIntervalSeconds)
}

/**
 * UTC second used to seek after a timeframe switch. Pass the replay clock
 * (last revealed second). The caller floors that onto the new grid
 * (UTC align, or imported 4h/1d NY-close). Chart timezone is display-only
 * and must not be applied here.
 */
export function timeframeSwitchAnchor(clockSeconds: number): number {
  const clock = Math.floor(Number(clockSeconds))
  return Number.isFinite(clock) ? clock : 0
}

/** Advance or rewind the UTC replay clock by one 1m bar. */
export function stepReplayClock(clockSeconds: number, direction: 1 | -1): number {
  const clock = Math.floor(Number(clockSeconds))
  if (!Number.isFinite(clock)) return 0
  return clock + direction * MINUTE_SECONDS
}

/** Prefer a different TF so split view is useful out of the box. */
export function defaultSecondaryTimeframe(primaryTimeframe: string): string {
  if (primaryTimeframe === '1m') return '5m'
  if (TIMEFRAMES['1m']) return '1m'
  return DEFAULT_TIMEFRAME
}
