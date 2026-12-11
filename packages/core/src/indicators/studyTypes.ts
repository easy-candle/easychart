import type { Candle } from '../candleUtils'
import type { DrawingLineStyle } from '../chart/drawingGeometry'

/** Drawing line style: 0 solid, 1 dotted, 2 dashed, 3 large dashed, 4 sparse dotted. */
export type StudyLineStyle = DrawingLineStyle

export type StudyStyle = {
  color: string
  lineWidth: number
  lineStyle: StudyLineStyle
  visible?: boolean
}

export type StudyPointRole =
  | 'growAbove'
  | 'fallAbove'
  | 'growBelow'
  | 'fallBelow'
  | 'up'
  | 'down'

export type StudyPoint = {
  time: number
  /** A non-finite value (NaN) is a gap: lines break there and nothing is drawn. */
  value: number
  role?: StudyPointRole
  /** Color of this bar's segment, column or dot. Defaults to the plot style color. */
  color?: string
}

export type HistogramPalette = {
  growAbove: string
  fallAbove: string
  growBelow: string
  fallBelow: string
}

/**
 * `line` and `step` are lines (step holds each value until the next bar). `histogram` colors columns
 * by role; `columns` by point color. `dots`, `circles` and `cross` draw a mark on each value.
 */
export type StudyPlotKind = 'line' | 'step' | 'histogram' | 'columns' | 'dots' | 'circles' | 'cross'

export type StudyPlot = {
  id: string
  title: string
  kind: StudyPlotKind
  data: StudyPoint[]
  style: StudyStyle
  /** Four histogram role colors. */
  palette?: HistogramPalette
  /** Second color for a two-tone line (SuperTrend down). */
  downColor?: string
}

export type StudyFillSegment = {
  time: number
  color: string
}

export type StudyFill = {
  id: string
  title: string
  from: string
  to: string
  color: string
  visible?: boolean
  /** Per-bar fill color. Missing times use `color`. */
  segments?: StudyFillSegment[]
}

export type StudyLevel = {
  id: string
  title?: string
  value: number
  style: StudyStyle
  visible?: boolean
}

export type IndicatorSettingValue = number | string | boolean

export type IndicatorSettings = Record<string, IndicatorSettingValue>

/** Fields every input may have. */
type IndicatorInputCommon = {
  key: string
  label: string
  /** Shown as a hint next to the label. */
  tooltip?: string
  /** Inputs with the same group are listed together under this heading. */
  group?: string
}

export type IndicatorInput =
  | (IndicatorInputCommon & {
      type: 'number'
      defaultValue: number
      min?: number
      max?: number
      step?: number
    })
  | (IndicatorInputCommon & {
      type: 'select'
      defaultValue: string
      options: { value: string; label: string }[]
    })
  | (IndicatorInputCommon & {
      type: 'boolean'
      defaultValue: boolean
    })
  | (IndicatorInputCommon & {
      type: 'text'
      defaultValue: string
      /** A text area instead of a single line. */
      multiline?: boolean
    })
  | (IndicatorInputCommon & {
      type: 'color'
      /** `#RRGGBB` or `#RRGGBBAA`. */
      defaultValue: string
    })
  | (IndicatorInputCommon & {
      /** A date and time, edited in the chart time zone. */
      type: 'time'
      /** UNIX milliseconds. */
      defaultValue: number
    })

export type StudyPane = 'price' | 'oscillator'

export type StudyScale = {
  min: number
  max: number
}

export type StudyMarkerShape =
  | 'circle'
  | 'square'
  | 'diamond'
  | 'triangleUp'
  | 'triangleDown'
  | 'arrowUp'
  | 'arrowDown'
  | 'cross'
  | 'xcross'
  | 'flag'
  | 'labelUp'
  | 'labelDown'
  /** Text only: `text` is drawn as the mark. */
  | 'none'

export type StudyMarkerSize = 'tiny' | 'small' | 'normal' | 'large' | 'huge'

/** A shape or character on one bar. */
export type StudyMarker = {
  time: number
  /** Price the mark anchors to: the bar high for `above`, low for `below`, any value for `absolute`. */
  price: number
  /** `above` draws upward from `price`, `below` downward, `absolute` centred on it. */
  position: 'above' | 'below' | 'absolute'
  shape: StudyMarkerShape
  color: string
  size?: StudyMarkerSize
  text?: string
  textColor?: string
}

/** A colored band behind one bar, the full height of the pane. */
export type StudyBackground = {
  time: number
  color: string
}

/** A color for one candle (body, border and wick). */
export type StudyBarColor = {
  time: number
  color: string
}

export type StudyOverlay = {
  id: string
  type: 'study'
  pane: StudyPane
  scale?: StudyScale
  plots: StudyPlot[]
  fills: StudyFill[]
  levels: StudyLevel[]
  /** Display name, for hosts that list overlays they supply themselves. */
  label?: string
  /** Decimal places on the overlay's price scale. Defaults to the chart precision (or 2 with `scale`). */
  precision?: number
  markers?: StudyMarker[]
  backgrounds?: StudyBackground[]
  /** Candle colors. Only applied for overlays on the price pane. */
  barColors?: StudyBarColor[]
}

export type StudyIndicatorDefinition = {
  id: string
  label: string
  group: string
  color: string
  kind: 'study'
  pane: StudyPane
  scale?: StudyScale
  plots: Array<Omit<StudyPlot, 'data'>>
  fills: StudyFill[]
  levels: StudyLevel[]
  /** Calculation parameters. Omitted when the study has none. */
  inputs?: IndicatorInput[]
  /**
   * Computed by the host, not by `compute`: the chart skips it in `buildOverlays` and draws the
   * overlay the host passes in `externalOverlays` under the same instance id.
   */
  external?: boolean
  compute: (candles: Candle[], settings?: IndicatorSettings) => StudyOverlay
}

/** Level lines default to a thin dashed gray. */
export const LEVEL_STYLE: StudyStyle = {
  color: '#787B86',
  lineWidth: 1,
  lineStyle: 2
}

export const HISTOGRAM_PALETTE: HistogramPalette = {
  growAbove: '#26A69A',
  fallAbove: '#B2DFDB',
  growBelow: '#FFCDD2',
  fallBelow: '#EF5350'
}

type StableIndicator<Input, Result> = {
  add(input: Input): unknown
  readonly isStable: boolean
  getResult(): Result | null
}

/** Walk candles with add / isStable / getResult and keep only stable values. */
export function forEachStable<Input, Result>(
  indicator: StableIndicator<Input, Result>,
  candles: readonly Candle[],
  inputFor: (candle: Candle) => Input,
  onResult: (candle: Candle, result: Result, index: number) => void
): void {
  for (let index = 0; index < candles.length; index += 1) {
    const candle = candles[index]
    if (!candle) continue
    indicator.add(inputFor(candle))
    if (!indicator.isStable) continue
    const result = indicator.getResult()
    if (result == null) continue
    onResult(candle, result, index)
  }
}

export function finishStudy(
  source: StudyIndicatorDefinition,
  data: Readonly<Record<string, StudyPoint[]>>,
  fills?: StudyFill[]
): StudyOverlay {
  return {
    id: source.id,
    type: 'study',
    pane: source.pane,
    scale: source.scale,
    plots: source.plots.map((plot) => ({
      ...plot,
      data: data[plot.id] ?? []
    })),
    fills: fills ?? source.fills,
    levels: source.levels
  }
}

export function emptyStudy(source: StudyIndicatorDefinition): StudyOverlay {
  return finishStudy(source, {})
}

/** Awesome Oscillator / MACD histogram color: rising or falling, above or below zero. */
export function histogramRole(value: number, previous: number): StudyPointRole {
  if (value >= 0) return value >= previous ? 'growAbove' : 'fallAbove'
  return value >= previous ? 'growBelow' : 'fallBelow'
}
