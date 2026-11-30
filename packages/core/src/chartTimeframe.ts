import { TIMEFRAME_IDS } from './timeframes'

const KNOWN = new Set(TIMEFRAME_IDS)

/** Same ids the API accepts on ingest. A blank or unknown value is omitted. */
export function isChartTimeframe(value: string | null | undefined): value is string {
  return typeof value === 'string' && KNOWN.has(value.trim())
}

/**
 * Default session names are `SYMBOL 15m · 4 Nov 2026`. The timeframe is its
 * own token, so a symbol cannot be mistaken for one.
 */
export function timeframeFromSessionName(name: string | null | undefined): string | null {
  if (typeof name !== 'string' || name.trim() === '') return null
  for (const token of name.split(/[\s·|,;/]+/)) {
    const trimmed = token.trim()
    if (KNOWN.has(trimmed)) return trimmed
  }
  return null
}
