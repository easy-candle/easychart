import { createStore, type StoreApi } from 'zustand/vanilla'
import { CrosshairMode, LineStyle, PriceScaleMode, type LineWidth } from 'lightweight-charts'
import { DEFAULT_CHART_TIMEZONE, sanitizeTimezone } from '@easy-candle/easychart-core/chartTimezone'
import { CHART_PALETTES, type ChartPalette, type ChartTheme } from '@easy-candle/easychart-core/palettes'
import { STORAGE_KEYS, type EasyChartStorage } from '../storage'

/** Series / crosshair colors not present in the theme palette. */
export const SERIES_DEFAULT_COLORS = {
  upColor: '#22c55e',
  downColor: '#ef4444',
  wickUpColor: '#22c55e',
  wickDownColor: '#ef4444',
  lineColor: '#22c55e',
  borderUpColor: '#16a34a',
  borderDownColor: '#dc2626'
}

/** Colors the user has explicitly overridden (theme still drives the rest). */
export type ColorOverrides = Partial<typeof SERIES_DEFAULT_COLORS> &
  Partial<Pick<ChartPalette, 'background' | 'text' | 'grid' | 'scaleBorder' | 'watermark'>> & {
    crosshairColor?: string
  }

export type CrosshairSettings = {
  mode: CrosshairMode
  lineStyle: LineStyle
  lineWidth: LineWidth
  visible: boolean
  labelVisible: boolean
}

export type PriceScaleSettings = {
  mode: PriceScaleMode
  invertScale: boolean
  autoScale: boolean
}

export type TimeScaleSettings = {
  timeVisible: boolean
  secondsVisible: boolean
}

export const DEFAULT_CROSSHAIR: CrosshairSettings = {
  mode: CrosshairMode.Normal,
  lineStyle: LineStyle.LargeDashed,
  lineWidth: 1,
  visible: true,
  labelVisible: true
}

export const DEFAULT_PRICE_SCALE: PriceScaleSettings = {
  mode: PriceScaleMode.Normal,
  invertScale: false,
  autoScale: true
}

export const DEFAULT_TIME_SCALE: TimeScaleSettings = {
  timeVisible: true,
  secondsVisible: false
}

export const PRESET_NAME_MAX_LENGTH = 48

export type ChartSettingsSnapshot = {
  colors: ColorOverrides
  crosshair: CrosshairSettings
  priceScale: PriceScaleSettings
  timeScale: TimeScaleSettings
  timezone: string
}

export type ChartSettingsPreset = ChartSettingsSnapshot & {
  id: string
  name: string
  savedAt: number
}

export type PersistedChartSettings = ChartSettingsSnapshot & {
  presets: ChartSettingsPreset[]
}

export type ChartSettingsState = PersistedChartSettings & {
  setColors: (patch: ColorOverrides) => void
  setCrosshair: (patch: Partial<CrosshairSettings>) => void
  setPriceScale: (patch: Partial<PriceScaleSettings>) => void
  setTimeScale: (patch: Partial<TimeScaleSettings>) => void
  setTimezone: (timezone: string) => void
  toggleInvertScale: () => void
  savePreset: (name: string) => boolean
  restorePreset: (id: string) => boolean
  deletePreset: (id: string) => void
  resetAll: () => void
}

export type ChartSettingsStore = StoreApi<ChartSettingsState>

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(value)
}

function isRgbaColor(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*[\d.]+\s*)?\)$/.test(value)
  )
}

function isValidColor(value: unknown): value is string {
  return isHexColor(value) || isRgbaColor(value)
}

function isLineWidth(value: unknown): value is LineWidth {
  return value === 1 || value === 2 || value === 3 || value === 4
}

function isCrosshairMode(value: unknown): value is CrosshairMode {
  return Object.values(CrosshairMode).includes(value as CrosshairMode)
}

function isLineStyle(value: unknown): value is LineStyle {
  return Object.values(LineStyle).includes(value as LineStyle)
}

function isPriceScaleMode(value: unknown): value is PriceScaleMode {
  return Object.values(PriceScaleMode).includes(value as PriceScaleMode)
}

function sanitizeColors(raw: unknown): ColorOverrides {
  if (!raw || typeof raw !== 'object') return {}
  const source = raw as Record<string, unknown>
  const out: ColorOverrides = {}
  const paletteKeys: (keyof ChartPalette)[] = [
    'background',
    'text',
    'grid',
    'scaleBorder',
    'watermark'
  ]
  const seriesKeys = Object.keys(SERIES_DEFAULT_COLORS) as (keyof typeof SERIES_DEFAULT_COLORS)[]
  for (const key of [...seriesKeys, 'crosshairColor'] as (keyof ColorOverrides)[]) {
    const value = source[key]
    if (isValidColor(value)) out[key] = value
  }
  for (const key of paletteKeys) {
    const value = source[key]
    if (isValidColor(value)) (out as Record<string, string>)[key] = value
  }
  return out
}

function sanitizeCrosshair(raw: unknown): CrosshairSettings {
  const source = raw && typeof raw === 'object' ? (raw as Partial<CrosshairSettings>) : {}
  return {
    ...DEFAULT_CROSSHAIR,
    ...source,
    mode: isCrosshairMode(source.mode) ? source.mode : DEFAULT_CROSSHAIR.mode,
    lineStyle: isLineStyle(source.lineStyle) ? source.lineStyle : DEFAULT_CROSSHAIR.lineStyle,
    lineWidth: isLineWidth(source.lineWidth) ? source.lineWidth : DEFAULT_CROSSHAIR.lineWidth,
    visible: typeof source.visible === 'boolean' ? source.visible : DEFAULT_CROSSHAIR.visible,
    labelVisible:
      typeof source.labelVisible === 'boolean'
        ? source.labelVisible
        : DEFAULT_CROSSHAIR.labelVisible
  }
}

function sanitizePriceScale(raw: unknown): PriceScaleSettings {
  const source = raw && typeof raw === 'object' ? (raw as Partial<PriceScaleSettings>) : {}
  return {
    ...DEFAULT_PRICE_SCALE,
    ...source,
    mode: isPriceScaleMode(source.mode) ? source.mode : DEFAULT_PRICE_SCALE.mode,
    invertScale:
      typeof source.invertScale === 'boolean'
        ? source.invertScale
        : DEFAULT_PRICE_SCALE.invertScale,
    autoScale:
      typeof source.autoScale === 'boolean' ? source.autoScale : DEFAULT_PRICE_SCALE.autoScale
  }
}

function sanitizeTimeScale(raw: unknown): TimeScaleSettings {
  const source = raw && typeof raw === 'object' ? (raw as Partial<TimeScaleSettings>) : {}
  return {
    ...DEFAULT_TIME_SCALE,
    ...source,
    timeVisible:
      typeof source.timeVisible === 'boolean' ? source.timeVisible : DEFAULT_TIME_SCALE.timeVisible,
    secondsVisible:
      typeof source.secondsVisible === 'boolean'
        ? source.secondsVisible
        : DEFAULT_TIME_SCALE.secondsVisible
  }
}

function sanitizeSnapshot(raw: unknown): ChartSettingsSnapshot {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    colors: sanitizeColors(source.colors),
    crosshair: sanitizeCrosshair(source.crosshair),
    priceScale: sanitizePriceScale(source.priceScale),
    timeScale: sanitizeTimeScale(source.timeScale),
    timezone: sanitizeTimezone(source.timezone)
  }
}

function cloneSnapshot(snapshot: ChartSettingsSnapshot): ChartSettingsSnapshot {
  return {
    colors: { ...snapshot.colors },
    crosshair: { ...snapshot.crosshair },
    priceScale: { ...snapshot.priceScale },
    timeScale: { ...snapshot.timeScale },
    timezone: snapshot.timezone
  }
}

function sanitizePresets(raw: unknown): ChartSettingsPreset[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: ChartSettingsPreset[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const name =
      typeof rec.name === 'string' ? rec.name.trim().slice(0, PRESET_NAME_MAX_LENGTH) : ''
    if (!name) continue
    const id = typeof rec.id === 'string' && rec.id.length > 0 ? rec.id : crypto.randomUUID()
    if (seen.has(id)) continue
    seen.add(id)
    const savedAt =
      typeof rec.savedAt === 'number' && Number.isFinite(rec.savedAt) ? rec.savedAt : Date.now()
    out.push({
      id,
      name,
      savedAt,
      ...sanitizeSnapshot(rec)
    })
  }
  return out
}

const EMPTY_SETTINGS: PersistedChartSettings = {
  colors: {},
  crosshair: DEFAULT_CROSSHAIR,
  priceScale: DEFAULT_PRICE_SCALE,
  timeScale: DEFAULT_TIME_SCALE,
  timezone: DEFAULT_CHART_TIMEZONE,
  presets: []
}

/** Sanitize a stored chart-settings payload. Anything unusable falls back to defaults. */
export function parseChartSettings(raw: unknown): PersistedChartSettings {
  if (!raw || typeof raw !== 'object') return EMPTY_SETTINGS
  const rec = raw as Record<string, unknown>
  return {
    ...sanitizeSnapshot(rec),
    presets: sanitizePresets(rec.presets)
  }
}

export function createChartSettingsStore(
  storage: EasyChartStorage,
  key: string = STORAGE_KEYS.chartSettings
): ChartSettingsStore {
  const initial = parseChartSettings(storage.load(key))

  return createStore<ChartSettingsState>((set, get) => {
    const persistLive = (): void => {
      const { colors, crosshair, priceScale, timeScale, timezone, presets } = get()
      storage.save(key, { colors, crosshair, priceScale, timeScale, timezone, presets })
    }

    return {
      colors: initial.colors,
      crosshair: initial.crosshair,
      priceScale: initial.priceScale,
      timeScale: initial.timeScale,
      timezone: initial.timezone,
      presets: initial.presets,

      setColors: (patch) => {
        set({ colors: { ...get().colors, ...patch } })
        persistLive()
      },

      setCrosshair: (patch) => {
        set({ crosshair: { ...get().crosshair, ...patch } })
        persistLive()
      },

      setPriceScale: (patch) => {
        set({ priceScale: { ...get().priceScale, ...patch } })
        persistLive()
      },

      setTimeScale: (patch) => {
        set({ timeScale: { ...get().timeScale, ...patch } })
        persistLive()
      },

      setTimezone: (timezone) => {
        const next = sanitizeTimezone(timezone)
        if (next === get().timezone) return
        set({ timezone: next })
        persistLive()
      },

      toggleInvertScale: () => {
        get().setPriceScale({ invertScale: !get().priceScale.invertScale })
      },

      savePreset: (name) => {
        const trimmed = name.trim().slice(0, PRESET_NAME_MAX_LENGTH)
        if (!trimmed) return false
        const snapshot = cloneSnapshot(get())
        const existing = get().presets.find(
          (preset) => preset.name.toLowerCase() === trimmed.toLowerCase()
        )
        const nextPreset: ChartSettingsPreset = {
          id: existing?.id ?? crypto.randomUUID(),
          name: trimmed,
          savedAt: Date.now(),
          ...snapshot
        }
        const presets = existing
          ? get().presets.map((preset) => (preset.id === existing.id ? nextPreset : preset))
          : [...get().presets, nextPreset]
        set({ presets })
        persistLive()
        return true
      },

      restorePreset: (id) => {
        const preset = get().presets.find((item) => item.id === id)
        if (!preset) return false
        set(cloneSnapshot(preset))
        persistLive()
        return true
      },

      deletePreset: (id) => {
        const presets = get().presets.filter((preset) => preset.id !== id)
        if (presets.length === get().presets.length) return
        set({ presets })
        persistLive()
      },

      resetAll: () => {
        set({
          colors: {},
          crosshair: DEFAULT_CROSSHAIR,
          priceScale: DEFAULT_PRICE_SCALE,
          timeScale: DEFAULT_TIME_SCALE,
          timezone: DEFAULT_CHART_TIMEZONE
        })
        persistLive()
      }
    }
  })
}

export type ResolvedChartPalette = ChartPalette &
  typeof SERIES_DEFAULT_COLORS & { crosshairColor: string }

/** Full chart palette: theme defaults merged with the user's color overrides. */
export function resolveChartPalette(
  theme: ChartTheme,
  overrides: ColorOverrides = {}
): ResolvedChartPalette {
  const base = CHART_PALETTES[theme]
  return {
    ...SERIES_DEFAULT_COLORS,
    crosshairColor: base.scaleBorder,
    ...base,
    ...overrides
  }
}
