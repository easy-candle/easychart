import { clampPricePrecision } from '../pricePrecision'
import type { StudyOverlay, StudyValueFormat } from './studyTypes'

/** Text of a value that has none on a bar (TradingView's legend sign for na). */
export const NO_VALUE = '∅'

/** Where the values are shown: the legend, or a data window (each item has its own flag). */
export type StudyValueTarget = 'legend' | 'dataWindow'

/** One value of a study at a bar. Candle plots give four rows, `label` O, H, L and C. */
export type StudyValueRow = {
  /** Plot or candle plot id. */
  id: string
  title: string
  /** `O`, `H`, `L`, `C` for candle plots. */
  label?: string
  color: string
  value: number
  text: string
}

const VOLUME_UNITS: Array<[number, string]> = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K']
]

/**
 * Write a value the way the price scale does. `price` (default) uses `precision` decimals;
 * `percent` adds `%`; `volume` abbreviates thousands (`K`), millions (`M`), billions (`B`) and
 * trillions (`T`) with up to `precision` decimals (default 2, trailing zeros dropped).
 * A non-finite value is `∅`.
 */
export function formatStudyValue(value: number, format: StudyValueFormat | undefined, fallbackPrecision: number): string {
  if (!Number.isFinite(value)) return NO_VALUE
  const type = format?.type ?? 'price'
  const precision = clampPricePrecision(format?.precision ?? fallbackPrecision)
  if (type === 'volume') {
    const digits = format?.precision != null ? precision : 2
    const size = Math.abs(value)
    for (const [unit, suffix] of VOLUME_UNITS) {
      if (size >= unit) return `${trimZeros((value / unit).toFixed(digits))}${suffix}`
    }
    return trimZeros(value.toFixed(digits))
  }
  const text = value.toFixed(precision)
  return type === 'percent' ? `${text}%` : text
}

function trimZeros(text: string): string {
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text
}

/** Index of the item with this time in a list sorted by time, or -1. */
export function indexAtTime<T extends { time: number }>(items: readonly T[], time: number): number {
  let low = 0
  let high = items.length - 1
  while (low <= high) {
    const middle = (low + high) >> 1
    const at = items[middle].time
    if (at === time) return middle
    if (at < time) low = middle + 1
    else high = middle - 1
  }
  return -1
}

/**
 * The values of a study overlay on the bar at `time` (UNIX seconds), in plot order then candle
 * plots, for a legend or a data window. Plots hidden from that target (`legendValue` /
 * `dataWindowValue` false) are left out; hidden plots (`style.visible` false) still give their
 * value, as a chart's data window does. A bar without a value gives `∅`.
 */
export function studyValuesAt(
  overlay: StudyOverlay,
  time: number,
  target: StudyValueTarget,
  chartPrecision: number
): StudyValueRow[] {
  const shown = (item: { legendValue?: boolean; dataWindowValue?: boolean }): boolean =>
    (target === 'legend' ? item.legendValue : item.dataWindowValue) !== false
  const fallback = overlay.format?.precision ?? overlay.precision ?? (overlay.scale ? 2 : chartPrecision)
  const rows: StudyValueRow[] = []
  for (const plot of overlay.plots) {
    if (!shown(plot)) continue
    const at = indexAtTime(plot.data, time)
    const point = at >= 0 ? plot.data[at] : undefined
    const value = point ? point.value : Number.NaN
    const format = plot.format ?? overlay.format
    rows.push({
      id: plot.id,
      title: plot.title,
      color: point?.color ?? plot.style.color,
      value,
      text: formatStudyValue(value, format, fallback)
    })
  }
  for (const candles of overlay.candles ?? []) {
    if (!shown(candles)) continue
    const at = indexAtTime(candles.data, time)
    const point = at >= 0 ? candles.data[at] : undefined
    const format = candles.format ?? overlay.format
    const up = point ? point.close >= point.open : true
    const color = point?.color ?? (up ? (candles.upColor ?? '#26A69A') : (candles.downColor ?? '#EF5350'))
    const prices: Array<[string, number]> = [
      ['O', point?.open ?? Number.NaN],
      ['H', point?.high ?? Number.NaN],
      ['L', point?.low ?? Number.NaN],
      ['C', point?.close ?? Number.NaN]
    ]
    for (const [label, value] of prices) {
      rows.push({
        id: candles.id,
        title: candles.title ?? '',
        label,
        color,
        value,
        text: formatStudyValue(value, format, fallback)
      })
    }
  }
  return rows
}
