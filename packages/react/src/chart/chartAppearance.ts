import { createContext, useContext } from 'react'
import type { ColorOverrides, CrosshairSettings } from '../state/chartSettings'

/** lightweight-charts' own default `layout.fontSize`. */
export const DEFAULT_CHART_FONT_SIZE = 12
const MIN_CHART_FONT_SIZE = 6
const MAX_CHART_FONT_SIZE = 48

/** Chart text options passed through to lightweight-charts' `layout`. */
export type EasyChartLayoutOptions = {
  /**
   * Font size in px for the axis labels, price labels and crosshair labels (lightweight-charts'
   * `layout.fontSize`). The legends scale by the same ratio. Defaults to 12.
   */
  fontSize?: number
}

/** The font size to apply: the given one, clamped to 6–48 px, or the default. */
export function resolveChartFontSize(layout?: EasyChartLayoutOptions | null): number {
  const value = layout?.fontSize
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return DEFAULT_CHART_FONT_SIZE
  return Math.min(MAX_CHART_FONT_SIZE, Math.max(MIN_CHART_FONT_SIZE, value))
}

/** How much the DOM legends grow with the chart font size (1 at the default size). */
export function chartLegendScale(layout?: EasyChartLayoutOptions | null): number {
  return resolveChartFontSize(layout) / DEFAULT_CHART_FONT_SIZE
}

/** Gap between the top-left legend and the right price scale, in CSS px. */
export const LEGEND_SCALE_GAP = 4

/**
 * The legend's `right` offset, so it wraps before the right price scale instead of running over
 * it (a big legend font on a narrow chart). The legend is zoomed by `scale`, and CSS zoom scales
 * its own offsets too, so the offset is divided by it.
 */
export function legendRightInset(priceScaleWidth: number | null | undefined, scale: number): number {
  const width = Number.isFinite(priceScaleWidth) && (priceScaleWidth as number) > 0 ? (priceScaleWidth as number) : 0
  const zoom = Number.isFinite(scale) && scale > 0 ? scale : 1
  return (width + LEGEND_SCALE_GAP) / zoom
}

/** Host overrides on top of the stored chart settings. They are never written to storage. */
export type ChartAppearanceOverrides = {
  colors?: ColorOverrides
  crosshair?: Partial<CrosshairSettings>
}

/** Stored crosshair settings with the host's overrides on top (undefined values are ignored). */
export function mergeCrosshairSettings(
  stored: CrosshairSettings,
  override?: Partial<CrosshairSettings> | null
): CrosshairSettings {
  if (!override) return stored
  const merged = { ...stored }
  for (const key of Object.keys(override) as (keyof CrosshairSettings)[]) {
    const value = override[key]
    if (value !== undefined) (merged as Record<string, unknown>)[key] = value
  }
  return merged
}

/** Stored color overrides with the host's on top (undefined values are ignored). */
export function mergeColorOverrides(
  stored: ColorOverrides,
  override?: ColorOverrides | null
): ColorOverrides {
  if (!override) return stored
  const merged = { ...stored }
  for (const key of Object.keys(override) as (keyof ColorOverrides)[]) {
    const value = override[key]
    if (value !== undefined) merged[key] = value
  }
  return merged
}

const EMPTY_OVERRIDES: ChartAppearanceOverrides = {}

/** The `colors` and `crosshair` props of the nearest `<EasyChart>`, for its layers. */
export const ChartAppearanceContext = createContext<ChartAppearanceOverrides>(EMPTY_OVERRIDES)

export function useChartAppearanceOverrides(): ChartAppearanceOverrides {
  return useContext(ChartAppearanceContext)
}

/** What the OHLC legend shows in place of a value while `hidePriceValues` is on. */
export const HIDDEN_PRICE_TEXT = '•••'

/**
 * Price scale visibility for `hidePriceValues`. Hiding the scales takes their tick marks, the
 * last-value and price-line labels and the crosshair price label with them, on every pane; the
 * candles keep their shape. `leftInUse`: a study has put a scale on the left.
 */
export function priceScaleVisibility(
  hidePriceValues: boolean,
  leftInUse: boolean
): { right: boolean; left: boolean } {
  return { right: !hidePriceValues, left: leftInUse && !hidePriceValues }
}
