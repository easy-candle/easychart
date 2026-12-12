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

/**
 * How a study value is written on the price scale and in legends. `price` uses `precision`
 * decimals, `percent` adds `%`, `volume` abbreviates (`1.25K`, `3.4M`).
 */
export type StudyValueFormat = {
  type?: 'price' | 'percent' | 'volume'
  /** Decimal places. Defaults to the overlay's `precision`, else the chart precision. */
  precision?: number
}

/** Where a study value appears besides its own drawing. All default to the values shown. */
export type StudyValueDisplay = {
  /** Value in the legend at the cursor (`ActiveIndicatorsLegend` with `showValues`). Default true. */
  legendValue?: boolean
  /**
   * Value in a data window, for hosts that show one (`studyValuesAt(..., 'dataWindow')`).
   * Default true.
   */
  dataWindowValue?: boolean
}

export type StudyPlot = StudyValueDisplay & {
  id: string
  title: string
  kind: StudyPlotKind
  data: StudyPoint[]
  style: StudyStyle
  /** Four histogram role colors. */
  palette?: HistogramPalette
  /** Second color for a two-tone line (SuperTrend down). */
  downColor?: string
  /** Scale and legend format of this plot. Defaults to the overlay's `format`. */
  format?: StudyValueFormat
  /** Label with the last value on the price scale. Default false. */
  lastValueVisible?: boolean
  /** Horizontal line across the pane at the last value. Default false. */
  priceLine?: boolean
}

/**
 * A vertical gradient: `topColor` at `topValue`, `bottomColor` at `bottomValue`, clamped
 * beyond them. The fill keeps its shape (between its two plots); only its paint changes.
 */
export type StudyFillGradient = {
  topValue: number
  bottomValue: number
  topColor: string
  bottomColor: string
}

export type StudyFillSegment = {
  time: number
  color: string
  /** Paint of this bar instead of `color`. */
  gradient?: StudyFillGradient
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
  /** Paint of every bar without a segment of its own, instead of `color`. */
  gradient?: StudyFillGradient
  /** Stop the fill where either plot has no value, instead of joining across. Default false. */
  breakAtGaps?: boolean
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
  /**
   * Inputs with the same `inline` id (within a group) share one row in the settings dialog, at
   * the place of the first of them, each with its label before its field.
   */
  inline?: string
  /**
   * Ask for this value when the indicator is added (`confirmIndicatorInputs`): inputs with `pick`
   * are picked on the chart, the others open the settings dialog.
   */
  confirm?: boolean
}

export type IndicatorInput =
  | (IndicatorInputCommon & {
      type: 'number'
      defaultValue: number
      min?: number
      max?: number
      step?: number
      /** The value is a price: the settings dialog offers to pick it on the chart. */
      pick?: boolean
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
      /** The settings dialog offers to pick the bar time on the chart. */
      pick?: boolean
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

/** Where a drawing sits: `below` the candles (or the study's lines) or `above` them. Default `above`. */
export type DrawingLayer = 'below' | 'above'

/**
 * A point of a drawing. Give `time` (UNIX seconds; times between bars are interpolated and times
 * past the last bar are extrapolated by the bar interval) or `index` (the bar's position in the
 * chart's candles, fractional and past-the-end values allowed). `index` wins when both are given.
 */
export type DrawingPoint = {
  time?: number
  index?: number
  price: number
}

/** Which ends of a line (or sides of a box) run to the edge of the pane. */
export type DrawingExtend = 'none' | 'left' | 'right' | 'both'

export type DrawingStrokeStyle = 'solid' | 'dotted' | 'dashed'

export type DrawingTextAlign = 'left' | 'center' | 'right'

export type DrawingTextVerticalAlign = 'top' | 'middle' | 'bottom'

/** Named size, or a font size in CSS pixels. `auto` (boxes only) fits the text to the box. */
export type DrawingTextSize = StudyMarkerSize | 'auto' | number

export type DrawingFont = 'sans' | 'monospace'

/**
 * `label*` styles draw a bubble with the text, its pointer on the point (`labelDown` sits above the
 * point and points down). Marker shapes draw the shape on the point with the text above it. `none`
 * draws the text alone, centred on the point; `textOutline` draws it with an outline in `color`.
 */
export type StudyLabelShape =
  | 'labelUp'
  | 'labelDown'
  | 'labelLeft'
  | 'labelRight'
  | 'labelUpperLeft'
  | 'labelUpperRight'
  | 'labelLowerLeft'
  | 'labelLowerRight'
  | 'labelCenter'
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
  | 'none'
  | 'textOutline'

/** Text in a bubble or next to a shape, anchored to a point. */
export type StudyLabel = {
  id: string
  point: DrawingPoint
  /**
   * `price` (default) anchors at `point.price`; `aboveBar` / `belowBar` at the high / low of the bar
   * at the point's time or index (falls back to `point.price` when there is no bar there).
   */
  anchor?: 'price' | 'aboveBar' | 'belowBar'
  text?: string
  shape?: StudyLabelShape
  size?: DrawingTextSize
  /** Bubble or shape color. */
  color?: string
  textColor?: string
  textAlign?: DrawingTextAlign
  font?: DrawingFont
  /** Shown when the pointer is over the label. */
  tooltip?: string
  layer?: DrawingLayer
}

export type DrawingLineStyleName = DrawingStrokeStyle | 'arrowLeft' | 'arrowRight' | 'arrowBoth'

/** A straight line between two points. `arrowLeft` puts an arrow head on `from`, `arrowRight` on `to`. */
export type StudyLine = {
  id: string
  from: DrawingPoint
  to: DrawingPoint
  extend?: DrawingExtend
  color?: string
  width?: number
  style?: DrawingLineStyleName
  layer?: DrawingLayer
}

/** A rectangle between two corners, with optional text inside. */
export type StudyBox = {
  id: string
  /** One corner (usually top left). */
  from: DrawingPoint
  /** The opposite corner. */
  to: DrawingPoint
  /** `left` / `right` run the box to that edge of the pane. */
  extend?: DrawingExtend
  borderColor?: string
  borderWidth?: number
  borderStyle?: DrawingStrokeStyle
  background?: string
  text?: string
  textColor?: string
  textSize?: DrawingTextSize
  textAlign?: DrawingTextAlign
  textVerticalAlign?: DrawingTextVerticalAlign
  /** Wrap the text to the box width. Default false (one line per `\n`). */
  textWrap?: boolean
  font?: DrawingFont
  layer?: DrawingLayer
}

/** The area between two lines of the same overlay, extended as the lines are. */
export type StudyLineFill = {
  id: string
  /** `StudyLine` ids. Nothing is drawn while either is missing. */
  line1: string
  line2: string
  color: string
  layer?: DrawingLayer
}

/** Connected points: straight or curved, open or closed, with an optional fill. */
export type StudyPolyline = {
  id: string
  points: DrawingPoint[]
  curved?: boolean
  closed?: boolean
  color?: string
  width?: number
  style?: DrawingLineStyleName
  fillColor?: string
  layer?: DrawingLayer
}

/** Where a table sits in its pane. */
export type StudyTablePosition =
  | 'topLeft'
  | 'topCenter'
  | 'topRight'
  | 'middleLeft'
  | 'middleCenter'
  | 'middleRight'
  | 'bottomLeft'
  | 'bottomCenter'
  | 'bottomRight'

/** One cell of a table. Columns and rows count from 0. */
export type StudyTableCell = {
  column: number
  row: number
  /** Lines split on `\n`. */
  text?: string
  textColor?: string
  /** Cell background; the table's `background` shows where unset. */
  background?: string
  /** Named size or CSS pixels. Default `normal`. */
  textSize?: StudyMarkerSize | number
  textAlign?: DrawingTextAlign
  textVerticalAlign?: DrawingTextVerticalAlign
  font?: DrawingFont
  bold?: boolean
  italic?: boolean
  /** Width in percent of the pane width; unset or 0 fits the text. */
  width?: number
  /** Height in percent of the pane height; unset or 0 fits the text. */
  height?: number
  /** Shown when the pointer is over the cell. */
  tooltip?: string
}

/** Cells joined into one: the cell at the start corner gives the text and colors. */
export type StudyTableMerge = {
  startColumn: number
  startRow: number
  endColumn: number
  endRow: number
}

/**
 * A grid fixed to a corner, edge or the middle of the pane (not to bars or prices). Tables are
 * matched by `id` between updates: a table that is the same object is not laid out again, and in a
 * changed table only cells that are new objects are measured again.
 */
export type StudyTable = {
  id: string
  position: StudyTablePosition
  columns: number
  rows: number
  cells: StudyTableCell[]
  merges?: StudyTableMerge[]
  background?: string
  /** Line around the table. */
  frameColor?: string
  frameWidth?: number
  /** Lines between cells. */
  borderColor?: string
  borderWidth?: number
}

/** Open, high, low and close of one bar of a candle plot, with optional colors for that bar. */
export type StudyOhlcPoint = {
  time: number
  open: number
  high: number
  low: number
  close: number
  /** Body (candles) or bar color. */
  color?: string
  wickColor?: string
  borderColor?: string
}

/**
 * Candles or OHLC bars drawn by a study, at the chart's bar times. Points that are not finite are
 * skipped. Keep earlier points as the same objects between updates and only new bars are indexed.
 */
export type StudyCandlePlot = StudyValueDisplay & {
  id: string
  style: 'candle' | 'bar'
  /** Name in legends and data windows. */
  title?: string
  /** Legend format of the four prices. Defaults to the overlay's `format`. */
  format?: StudyValueFormat
  data: StudyOhlcPoint[]
  /** Color of bars that close at or above their open. Default `#26A69A`. */
  upColor?: string
  /** Color of bars that close below their open. Default `#EF5350`. */
  downColor?: string
  /** Wick color of every bar (default: the body color). */
  wickColor?: string
  /** Body border color of every candle (default: the body color). */
  borderColor?: string
  visible?: boolean
  layer?: DrawingLayer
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
  /** Default value format of the plots (`precision` there wins over the field above). */
  format?: StudyValueFormat
  /**
   * Price scale of the plots: `right` (default, shared with the candles on the price pane),
   * `left` (shown on the left side), `none` (its own hidden scale: the plots keep their shape
   * whatever the candles' prices are).
   */
  priceScale?: 'right' | 'left' | 'none'
  /**
   * Draw order of plot and fill ids, bottom first. Without it, fills draw under every plot and
   * plots in their own order (columns above lines). Ids not listed keep that default, under the
   * listed ones.
   */
  zOrder?: string[]
  /**
   * Instance id whose legend row lists this overlay's values: for hosts that split one study
   * across panes and give the second part its own id.
   */
  legendOf?: string
  markers?: StudyMarker[]
  backgrounds?: StudyBackground[]
  /** Candle colors. Only applied for overlays on the price pane. */
  barColors?: StudyBarColor[]
  /**
   * Drawings, in the overlay's pane. Items are matched by `id` between updates: keep unchanged
   * items as the same objects and only changed ones are prepared again. Later items draw on top.
   */
  labels?: StudyLabel[]
  lines?: StudyLine[]
  boxes?: StudyBox[]
  lineFills?: StudyLineFill[]
  polylines?: StudyPolyline[]
  /** Tables fixed to the pane, matched by `id` like drawings. Later tables draw on top. */
  tables?: StudyTable[]
  /** Candles and OHLC bars, in the overlay's pane. They widen its price scale. */
  candles?: StudyCandlePlot[]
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
