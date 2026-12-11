import type { Candle } from './candleUtils'
import { definition as adx } from './indicators/studies/adx'
import { definition as alligator } from './indicators/studies/alligator'
import { definition as ao } from './indicators/studies/ao'
import { definition as aroon } from './indicators/studies/aroon'
import { definition as atr } from './indicators/studies/atr'
import { definition as bbands } from './indicators/studies/bbands'
import { definition as cci } from './indicators/studies/cci'
import { definition as donchian } from './indicators/studies/donchian'
import { definition as hma } from './indicators/studies/hma'
import { definition as ichimoku } from './indicators/studies/ichimoku'
import { definition as keltner } from './indicators/studies/keltner'
import { definition as macd } from './indicators/studies/macd'
import { definition as psar } from './indicators/studies/psar'
import { definition as roc } from './indicators/studies/roc'
import { definition as rsi } from './indicators/studies/rsi'
import { definition as stoch } from './indicators/studies/stoch'
import { definition as stochrsi } from './indicators/studies/stochrsi'
import { definition as supertrend } from './indicators/studies/supertrend'
import { definition as vwap } from './indicators/studies/vwap'
import { definition as willr } from './indicators/studies/willr'
import {
  finishStudy,
  type IndicatorInput,
  type IndicatorSettingValue,
  type IndicatorSettings,
  type StudyIndicatorDefinition,
  type StudyOverlay
} from './indicators/studyTypes'
import { computeSmc } from './smc/compute'
import { DEFAULT_SMC_SETTINGS, isEmptyScene } from './smc/settings'
import type { SmcScene, SmcSettings } from './smc/types'

export type {
  StudyBackground,
  StudyBarColor,
  StudyFill,
  StudyMarker,
  StudyMarkerShape,
  StudyMarkerSize,
  StudyOverlay,
  StudyPlot,
  StudyPoint,
  StudyStyle
} from './indicators/studyTypes'
export type { IndicatorInput, IndicatorSettings } from './indicators/studyTypes'

export type OverlayPoint = {
  time: number
  value: number
}

export type LineOverlay = {
  id: string
  type: 'line'
  data: OverlayPoint[]
  color?: string
}

export type SmcChartOverlay = {
  id: string
  type: 'smc'
  scene: SmcScene
}

export type ChartOverlay = LineOverlay | SmcChartOverlay | StudyOverlay

type LineIndicatorDefinition = {
  id: string
  label: string
  group: string
  color: string
  kind?: 'line'
  period: number
  inputs?: IndicatorInput[]
  compute: (candles: Candle[], settings?: IndicatorSettings) => OverlayPoint[]
}

type SmcIndicatorDefinition = {
  id: string
  label: string
  group: string
  color: string
  kind: 'smc'
  inputs?: IndicatorInput[]
  compute: (candles: Candle[], settings?: IndicatorSettings) => SmcScene
}

type SessionsIndicatorDefinition = {
  id: string
  label: string
  group: string
  color: string
  kind: 'sessions'
  inputs?: IndicatorInput[]
}

export type IndicatorDefinition =
  | LineIndicatorDefinition
  | SmcIndicatorDefinition
  | SessionsIndicatorDefinition
  | StudyIndicatorDefinition

export function computeSma(candles: Candle[], params: { period?: number } = {}): OverlayPoint[] {
  const period = Math.max(1, Math.floor(Number(params.period) || 20))
  if (!Array.isArray(candles) || candles.length < period) return []

  const out: OverlayPoint[] = []
  let sum = 0

  for (let i = 0; i < candles.length; i += 1) {
    sum += candles[i].close
    if (i >= period) {
      sum -= candles[i - period].close
    }
    if (i >= period - 1) {
      out.push({
        time: candles[i].time,
        value: sum / period
      })
    }
  }

  return out
}

export function computeEma(candles: Candle[], params: { period?: number } = {}): OverlayPoint[] {
  const period = Math.max(1, Math.floor(Number(params.period) || 20))
  if (!Array.isArray(candles) || candles.length < period) return []

  const k = 2 / (period + 1)
  let sum = 0
  for (let i = 0; i < period; i += 1) {
    sum += candles[i].close
  }

  let ema = sum / period
  const out: OverlayPoint[] = [{ time: candles[period - 1].time, value: ema }]

  for (let i = period; i < candles.length; i += 1) {
    ema = candles[i].close * k + ema * (1 - k)
    out.push({ time: candles[i].time, value: ema })
  }

  return out
}

/** Separator between a catalog id and an extra instance, as in `rsi::2`. */
export const INDICATOR_INSTANCE_SEPARATOR = '::'

export const MOVING_AVERAGE_ID = 'ma'
export const MOVING_AVERAGE_EMA_INSTANCE = `${MOVING_AVERAGE_ID}${INDICATOR_INSTANCE_SEPARATOR}ema`
export const LEGACY_SMA_ID = 'sma20'
export const LEGACY_EMA_ID = 'ema20'

const MOVING_AVERAGE_COLOR = '#38bdf8'

const SMC_INPUTS: IndicatorInput[] = [
  { key: 'internalPivotSize', label: 'Internal lookback', type: 'number', defaultValue: 5, min: 1, step: 1 },
  { key: 'swingPivotSize', label: 'Swing lookback', type: 'number', defaultValue: 50, min: 1, step: 1 },
  { key: 'atrPeriod', label: 'ATR period', type: 'number', defaultValue: 200, min: 1, step: 1 },
  {
    key: 'obFilterMult',
    label: 'Order block filter',
    type: 'number',
    defaultValue: 2,
    min: 0.1,
    step: 0.1
  },
  {
    key: 'internalOrderBlockCount',
    label: 'Internal order blocks',
    type: 'number',
    defaultValue: 5,
    min: 0,
    step: 1
  },
  {
    key: 'swingOrderBlockCount',
    label: 'Swing order blocks',
    type: 'number',
    defaultValue: 0,
    min: 0,
    step: 1
  },
  {
    key: 'showHighLowSwings',
    label: 'Show high/low swings',
    type: 'boolean',
    defaultValue: true
  }
]

function smcNumber(settings: IndicatorSettings | undefined, key: keyof SmcSettings, fallback: number): number {
  const value = settings?.[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function smcSettingsFrom(settings?: IndicatorSettings): SmcSettings {
  const defaults = DEFAULT_SMC_SETTINGS
  return {
    ...defaults,
    internalPivotSize: smcNumber(settings, 'internalPivotSize', defaults.internalPivotSize),
    swingPivotSize: smcNumber(settings, 'swingPivotSize', defaults.swingPivotSize),
    atrPeriod: smcNumber(settings, 'atrPeriod', defaults.atrPeriod),
    obFilterMult: smcNumber(settings, 'obFilterMult', defaults.obFilterMult),
    internalOrderBlockCount: smcNumber(settings, 'internalOrderBlockCount', defaults.internalOrderBlockCount),
    swingOrderBlockCount: smcNumber(settings, 'swingOrderBlockCount', defaults.swingOrderBlockCount),
    showHighLowSwings:
      typeof settings?.showHighLowSwings === 'boolean' ? settings.showHighLowSwings : defaults.showHighLowSwings
  }
}

function movingAveragePoints(candles: Candle[], settings?: IndicatorSettings): OverlayPoint[] {
  const type = settings?.type === 'exponential' ? 'exponential' : 'simple'
  const period = settings?.period
  const length = typeof period === 'number' && Number.isFinite(period) ? period : 20
  return type === 'exponential' ? computeEma(candles, { period: length }) : computeSma(candles, { period: length })
}

const movingAverage: StudyIndicatorDefinition = {
  id: MOVING_AVERAGE_ID,
  label: 'Moving Average',
  group: 'Moving averages',
  color: MOVING_AVERAGE_COLOR,
  kind: 'study',
  pane: 'price',
  inputs: [
    {
      key: 'type',
      label: 'Type',
      type: 'select',
      defaultValue: 'simple',
      options: [
        { value: 'simple', label: 'Simple' },
        { value: 'exponential', label: 'Exponential' }
      ]
    },
    { key: 'period', label: 'Period', type: 'number', defaultValue: 20, min: 1, step: 1 }
  ],
  plots: [
    {
      id: 'ma',
      title: 'Moving Average',
      kind: 'line',
      style: { color: MOVING_AVERAGE_COLOR, lineWidth: 1, lineStyle: 0 }
    }
  ],
  fills: [],
  levels: [],
  compute(candles, settings) {
    return finishStudy(movingAverage, { ma: movingAveragePoints(candles, settings) })
  }
}

/** Kept so saved `sma20` / `ema20` ids still resolve until layouts are migrated. */
const LEGACY_INDICATORS: Record<string, LineIndicatorDefinition> = {
  [LEGACY_SMA_ID]: {
    id: LEGACY_SMA_ID,
    label: 'Simple moving average 20',
    group: 'Moving averages',
    color: '#38bdf8',
    period: 20,
    compute: (candles) => computeSma(candles, { period: 20 })
  },
  [LEGACY_EMA_ID]: {
    id: LEGACY_EMA_ID,
    label: 'Exponential moving average 20',
    group: 'Moving averages',
    color: '#f472b6',
    period: 20,
    compute: (candles) => computeEma(candles, { period: 20 })
  }
}

export const INDICATORS: IndicatorDefinition[] = [
  movingAverage,
  {
    id: 'smc',
    label: 'Smart money concepts',
    group: 'Tools',
    color: '#089981',
    kind: 'smc',
    inputs: SMC_INPUTS,
    compute: (candles, settings) => computeSmc(candles, smcSettingsFrom(settings))
  },
  {
    id: 'sessions',
    label: 'Trading sessions',
    group: 'Tools',
    color: '#94a3b8',
    kind: 'sessions'
  },
  bbands,
  keltner,
  donchian,
  hma,
  alligator,
  vwap,
  rsi,
  stoch,
  stochrsi,
  cci,
  willr,
  atr,
  roc,
  aroon,
  adx,
  ao,
  macd,
  psar,
  supertrend,
  ichimoku
]

export function catalogIdOf(instanceId: string): string {
  const separator = instanceId.indexOf(INDICATOR_INSTANCE_SEPARATOR)
  return separator === -1 ? instanceId : instanceId.slice(0, separator)
}

export function nextInstanceId(catalogId: string, activeIds: readonly string[]): string {
  if (!activeIds.some((id) => catalogIdOf(id) === catalogId)) return catalogId
  let index = 2
  let candidate = `${catalogId}${INDICATOR_INSTANCE_SEPARATOR}${index}`
  while (activeIds.includes(candidate)) {
    index += 1
    candidate = `${catalogId}${INDICATOR_INSTANCE_SEPARATOR}${index}`
  }
  return candidate
}

function legacyMovingAverageInputs(id: string): IndicatorSettings {
  return {
    type: id === LEGACY_EMA_ID ? 'exponential' : 'simple',
    period: 20
  }
}

/**
 * Rewrite saved `sma20` / `ema20` ids to Moving Average.
 * Simple keeps `ma`. When both are present, exponential uses `ma::ema`.
 */
export function migrateActiveIndicatorIds(ids: readonly string[]): {
  ids: string[]
  changed: boolean
  inputs: Record<string, IndicatorSettings>
} {
  const source = Array.isArray(ids) ? ids : []
  const sawSma = source.includes(LEGACY_SMA_ID)
  const sawEma = source.includes(LEGACY_EMA_ID)
  if (!sawSma && !sawEma) return { ids: [...source], changed: false, inputs: {} }

  const next: string[] = []
  const inputs: Record<string, IndicatorSettings> = {}
  for (const id of source) {
    if (id === LEGACY_SMA_ID) {
      if (!next.includes(MOVING_AVERAGE_ID)) {
        next.push(MOVING_AVERAGE_ID)
        if (!source.includes(MOVING_AVERAGE_ID)) inputs[MOVING_AVERAGE_ID] = legacyMovingAverageInputs(LEGACY_SMA_ID)
      }
      continue
    }
    if (id === LEGACY_EMA_ID) {
      const target =
        sawSma || source.includes(MOVING_AVERAGE_ID) ? MOVING_AVERAGE_EMA_INSTANCE : MOVING_AVERAGE_ID
      if (!next.includes(target)) {
        next.push(target)
        if (!source.includes(target)) inputs[target] = legacyMovingAverageInputs(LEGACY_EMA_ID)
      }
      continue
    }
    if (!next.includes(id)) next.push(id)
  }
  return { ids: next, changed: true, inputs }
}

function stepDecimals(step: number): number {
  const text = String(step)
  const dot = text.indexOf('.')
  return dot === -1 ? 0 : text.length - dot - 1
}

export function coerceIndicatorInput(input: IndicatorInput, value: unknown): IndicatorSettingValue | undefined {
  if (input.type === 'number') {
    const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
    if (!Number.isFinite(parsed)) return undefined
    let next = parsed
    if (input.step != null && input.step > 0) {
      const origin = input.min ?? 0
      next = origin + Math.round((next - origin) / input.step) * input.step
      next = Number(next.toFixed(stepDecimals(input.step)))
    }
    if (input.min != null) next = Math.max(input.min, next)
    if (input.max != null) next = Math.min(input.max, next)
    return next
  }
  if (input.type === 'select') {
    return typeof value === 'string' && input.options.some((option) => option.value === value) ? value : undefined
  }
  if (input.type === 'text') return typeof value === 'string' ? value : undefined
  if (input.type === 'color') {
    return typeof value === 'string' && /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(value) ? value.toUpperCase() : undefined
  }
  if (input.type === 'time') {
    const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN
    return Number.isFinite(parsed) ? Math.round(parsed) : undefined
  }
  return typeof value === 'boolean' ? value : undefined
}

export function mergeIndicatorSettings(
  definition: IndicatorDefinition,
  overrides?: IndicatorSettings
): IndicatorSettings {
  const settings: IndicatorSettings = {}
  for (const input of definition.inputs ?? []) {
    const override = overrides ? coerceIndicatorInput(input, overrides[input.key]) : undefined
    settings[input.key] = override !== undefined ? override : input.defaultValue
  }
  return settings
}

let externalIndicators: readonly StudyIndicatorDefinition[] = []
const externalListeners = new Set<() => void>()

/**
 * Replace the host's own catalog entries (for example user scripts). They are listed, configured
 * and styled like built-in studies, but the host computes them and passes the result in
 * `externalOverlays`. Ids must not clash with built-in ids or contain `::`.
 */
export function setExternalIndicators(definitions: readonly StudyIndicatorDefinition[]): void {
  externalIndicators = definitions.map((definition) => ({ ...definition, external: true }))
  for (const listener of externalListeners) listener()
}

/** The host's catalog entries; the same array until `setExternalIndicators` is called again. */
export function getExternalIndicators(): readonly StudyIndicatorDefinition[] {
  return externalIndicators
}

export function subscribeExternalIndicators(listener: () => void): () => void {
  externalListeners.add(listener)
  return () => {
    externalListeners.delete(listener)
  }
}

/** Built-in and host catalog entries, for pickers. */
export function catalogIndicators(): IndicatorDefinition[] {
  return externalIndicators.length ? [...INDICATORS, ...externalIndicators] : INDICATORS
}

export function getIndicator(id: string): IndicatorDefinition | null {
  const catalogId = catalogIdOf(id)
  return (
    INDICATORS.find((entry) => entry.id === catalogId) ??
    LEGACY_INDICATORS[catalogId] ??
    externalIndicators.find((entry) => entry.id === catalogId) ??
    null
  )
}

/** Decides whether an indicator instance may run. `catalogId` has the `::n` instance suffix stripped. */
export type IndicatorGate = (catalogId: string, instanceId: string) => boolean

/**
 * Keep only the instances the host allows. Returns the same array when nothing is dropped,
 * so callers can use it as a memo dependency.
 */
export function allowedIndicatorIds(activeIds: string[], isAllowed?: IndicatorGate): string[] {
  if (!Array.isArray(activeIds) || !activeIds.length) return []
  if (!isAllowed) return activeIds
  const kept = activeIds.filter((id) => isAllowed(catalogIdOf(id), id))
  return kept.length === activeIds.length ? activeIds : kept
}

/** Move saved SMA/EMA entries keyed by indicator id onto Moving Average instance ids. */
export function remapLegacyIndicatorStyleIds<T>(map: Record<string, T>): Record<string, T> {
  if (!map[LEGACY_SMA_ID] && !map[LEGACY_EMA_ID]) return map
  const next: Record<string, T> = { ...map }
  const sma = next[LEGACY_SMA_ID]
  const ema = next[LEGACY_EMA_ID]
  delete next[LEGACY_SMA_ID]
  delete next[LEGACY_EMA_ID]
  if (sma && !next[MOVING_AVERAGE_ID]) next[MOVING_AVERAGE_ID] = sma
  if (ema) {
    const target = sma ? MOVING_AVERAGE_EMA_INSTANCE : MOVING_AVERAGE_ID
    if (!next[target]) next[target] = ema
  }
  return next
}

export function buildOverlays(
  candles: Candle[],
  activeIds: string[] = [],
  settingsByInstance?: Record<string, IndicatorSettings>
): ChartOverlay[] {
  if (!Array.isArray(candles) || !candles.length) return []
  if (!Array.isArray(activeIds) || !activeIds.length) return []

  const overlays: ChartOverlay[] = []

  for (const instanceId of activeIds) {
    const def = getIndicator(instanceId)
    if (!def) continue
    const settings = mergeIndicatorSettings(def, settingsByInstance?.[instanceId])
    if (def.kind === 'sessions') continue
    if (def.kind === 'smc') {
      const scene = def.compute(candles, settings)
      if (isEmptyScene(scene)) continue
      overlays.push({ id: instanceId, type: 'smc', scene })
      continue
    }
    if (def.kind === 'study') {
      if (def.external) continue
      const overlay = def.compute(candles, settings)
      if (!overlay.plots.some((plot) => plot.data.length > 0)) continue
      overlays.push({ ...overlay, id: instanceId })
      continue
    }
    const data = def.compute(candles, settings)
    if (!data.length) continue
    overlays.push({
      id: instanceId,
      type: 'line',
      data,
      color: def.color
    })
  }

  return overlays
}
