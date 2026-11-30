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
  value: number
  role?: StudyPointRole
}

export type HistogramPalette = {
  growAbove: string
  fallAbove: string
  growBelow: string
  fallBelow: string
}

export type StudyPlotKind = 'line' | 'histogram' | 'dots'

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

export type IndicatorInput =
  | {
      key: string
      label: string
      type: 'number'
      defaultValue: number
      min?: number
      max?: number
      step?: number
    }
  | {
      key: string
      label: string
      type: 'select'
      defaultValue: string
      options: { value: string; label: string }[]
    }
  | {
      key: string
      label: string
      type: 'boolean'
      defaultValue: boolean
    }

export type StudyPane = 'price' | 'oscillator'

export type StudyScale = {
  min: number
  max: number
}

export type StudyOverlay = {
  id: string
  type: 'study'
  pane: StudyPane
  scale?: StudyScale
  plots: StudyPlot[]
  fills: StudyFill[]
  levels: StudyLevel[]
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
