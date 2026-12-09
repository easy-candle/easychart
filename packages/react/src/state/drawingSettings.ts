import { createStore, type StoreApi } from 'zustand/vanilla'
import { LineStyle } from 'lightweight-charts'
import {
  cloneFibLevels,
  DEFAULT_FIB_LEVELS,
  type DrawingLineStyle,
  type DrawingStyle,
  type DrawingToolType,
  type FibLevelConfig
} from '@easy-candle/easychart-core/chart/drawingGeometry'
import { DEFAULT_FILL_OPACITY, sanitizeCssColor, withAlpha } from '@easy-candle/easychart-core/cssColor'
import {
  DEFAULT_VOLUME_PROFILE_SETTINGS,
  sanitizeVolumeProfileSettings,
  type VolumeProfileSettings
} from '@easy-candle/easychart-core/chart/volumeProfile'
import { STORAGE_KEYS, type EasyChartStorage } from '../storage'

export const DRAWING_TOOL_TYPES: readonly DrawingToolType[] = [
  'hline',
  'vline',
  'trendline',
  'fib',
  'fibchannel',
  'rect',
  'long',
  'short',
  'vpfixed',
  'vpanchored'
]

export const DRAWING_PRESET_NAME_MAX_LENGTH = 48

/** Default zone fills for position tools (TP green, SL red), used when a style omits them. */
export const DEFAULT_ZONE_COLORS = {
  tp: '#26A69A',
  sl: '#EF5350'
}

export const DEFAULT_DRAWING_STYLE: DrawingStyle = {
  color: '#f23645',
  lineWidth: 2,
  lineStyle: LineStyle.Solid,
  fillColor: withAlpha('#f23645', DEFAULT_FILL_OPACITY),
  tpColor: DEFAULT_ZONE_COLORS.tp,
  slColor: DEFAULT_ZONE_COLORS.sl
}

export const DEFAULT_TOOL_DEFAULTS: Record<DrawingToolType, DrawingStyle> = {
  hline: { ...DEFAULT_DRAWING_STYLE },
  vline: { ...DEFAULT_DRAWING_STYLE },
  trendline: { ...DEFAULT_DRAWING_STYLE },
  fib: { ...DEFAULT_DRAWING_STYLE },
  fibchannel: { ...DEFAULT_DRAWING_STYLE },
  rect: { ...DEFAULT_DRAWING_STYLE },
  long: { ...DEFAULT_DRAWING_STYLE, color: '#10B981' },
  short: { ...DEFAULT_DRAWING_STYLE, color: '#F23645' },
  // Volume profiles: color/width/style draw the POC line, fill shades the fixed range.
  vpfixed: { ...DEFAULT_DRAWING_STYLE, color: '#FF5252', lineWidth: 2, fillColor: 'rgba(41, 98, 255, 0.06)' },
  vpanchored: { ...DEFAULT_DRAWING_STYLE, color: '#FF5252', lineWidth: 2, fillColor: 'rgba(41, 98, 255, 0.06)' }
}

export type WidgetFieldKey =
  | 'color'
  | 'fillColor'
  | 'lineWidth'
  | 'lineStyle'
  | 'tpColor'
  | 'slColor'
export type WidgetFieldSet = Record<WidgetFieldKey, boolean>

const LINE_FIELDS: WidgetFieldSet = {
  color: true,
  fillColor: false,
  lineWidth: true,
  lineStyle: true,
  tpColor: false,
  slColor: false
}

export const DEFAULT_WIDGET_FIELDS: Record<DrawingToolType, WidgetFieldSet> = {
  hline: { ...LINE_FIELDS },
  vline: { ...LINE_FIELDS },
  trendline: { ...LINE_FIELDS },
  fib: { ...LINE_FIELDS },
  fibchannel: { ...LINE_FIELDS },
  rect: { ...LINE_FIELDS, fillColor: true },
  long: { ...LINE_FIELDS, tpColor: true, slColor: true },
  short: { ...LINE_FIELDS, tpColor: true, slColor: true },
  vpfixed: { ...LINE_FIELDS, fillColor: true },
  vpanchored: { ...LINE_FIELDS }
}

export type DrawingPreset = DrawingStyle & {
  id: string
  name: string
  savedAt: number
}

export type ToolPresets = Record<DrawingToolType, DrawingPreset[]>

export type PersistedDrawingSettings = {
  toolDefaults: Record<DrawingToolType, DrawingStyle>
  presets: ToolPresets
  widgetFields: Record<DrawingToolType, WidgetFieldSet>
  /** Default Fibonacci level set for new fib drawings. */
  fibLevels: FibLevelConfig[]
  /** Snap drawing start/end points to the candle high or low under the pointer. */
  magnetMode: boolean
  /** Inputs for new volume profile drawings. */
  volumeProfile: VolumeProfileSettings
}

export type DrawingDialogSource = 'toolbar' | 'widget'

export type DrawingSettingsState = PersistedDrawingSettings & {
  drawingDialogOpen: boolean
  /** How the dialog was opened: 'toolbar' shows the tool selector, 'widget' hides it. */
  drawingDialogSource: DrawingDialogSource | null
  setToolDefault: (tool: DrawingToolType, patch: Partial<DrawingStyle>) => void
  savePreset: (tool: DrawingToolType, name: string, style?: DrawingStyle) => boolean
  restorePreset: (tool: DrawingToolType, presetId: string) => boolean
  deletePreset: (tool: DrawingToolType, presetId: string) => void
  setWidgetField: (tool: DrawingToolType, key: WidgetFieldKey, value: boolean) => void
  resetToolDefaults: (tool: DrawingToolType) => void
  setFibLevels: (levels: FibLevelConfig[]) => void
  resetFibLevels: () => void
  setVolumeProfileDefaults: (patch: Partial<VolumeProfileSettings>) => void
  resetVolumeProfileDefaults: () => void
  setDrawingDialogOpen: (open: boolean, source?: DrawingDialogSource) => void
  toggleMagnetMode: () => void
}

export type DrawingSettingsStore = StoreApi<DrawingSettingsState>

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value)
}

function isLineWidth(value: unknown): value is number {
  return value === 1 || value === 2 || value === 3 || value === 4
}

function isLineStyle(value: unknown): value is DrawingLineStyle {
  return value === 0 || value === 1 || value === 2 || value === 3 || value === 4
}

function sanitizeStyle(raw: unknown, fallback: DrawingStyle): DrawingStyle {
  if (!raw || typeof raw !== 'object') return { ...fallback }
  const source = raw as Partial<DrawingStyle>
  return {
    color: sanitizeCssColor(source.color, fallback.color),
    lineWidth: isLineWidth(source.lineWidth) ? source.lineWidth : fallback.lineWidth,
    lineStyle: isLineStyle(source.lineStyle) ? source.lineStyle : fallback.lineStyle,
    fillColor: sanitizeCssColor(
      source.fillColor,
      fallback.fillColor ?? (DEFAULT_DRAWING_STYLE.fillColor as string)
    ),
    tpColor: isHexColor(source.tpColor) ? source.tpColor : fallback.tpColor,
    slColor: isHexColor(source.slColor) ? source.slColor : fallback.slColor
  }
}

function sanitizeToolDefaults(raw: unknown): Record<DrawingToolType, DrawingStyle> {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out = {} as Record<DrawingToolType, DrawingStyle>
  for (const tool of DRAWING_TOOL_TYPES) {
    out[tool] = sanitizeStyle(source[tool], DEFAULT_TOOL_DEFAULTS[tool])
  }
  return out
}

function sanitizeWidgetFields(raw: unknown): Record<DrawingToolType, WidgetFieldSet> {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out = {} as Record<DrawingToolType, WidgetFieldSet>
  for (const tool of DRAWING_TOOL_TYPES) {
    const rec =
      source[tool] && typeof source[tool] === 'object'
        ? (source[tool] as Partial<WidgetFieldSet>)
        : {}
    const defaults = DEFAULT_WIDGET_FIELDS[tool]
    const pick = (key: WidgetFieldKey): boolean =>
      typeof rec[key] === 'boolean' ? (rec[key] as boolean) : defaults[key]
    out[tool] = {
      color: pick('color'),
      fillColor: pick('fillColor'),
      lineWidth: pick('lineWidth'),
      lineStyle: pick('lineStyle'),
      tpColor: pick('tpColor'),
      slColor: pick('slColor')
    }
  }
  return out
}

function sanitizePresets(raw: unknown): ToolPresets {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out = {} as ToolPresets
  for (const tool of DRAWING_TOOL_TYPES) {
    const list = source[tool]
    if (!Array.isArray(list)) {
      out[tool] = []
      continue
    }
    const seen = new Set<string>()
    const presets: DrawingPreset[] = []
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      const name =
        typeof rec.name === 'string'
          ? rec.name.trim().slice(0, DRAWING_PRESET_NAME_MAX_LENGTH)
          : ''
      if (!name) continue
      const id = typeof rec.id === 'string' && rec.id.length > 0 ? rec.id : crypto.randomUUID()
      if (seen.has(id)) continue
      seen.add(id)
      const savedAt =
        typeof rec.savedAt === 'number' && Number.isFinite(rec.savedAt) ? rec.savedAt : Date.now()
      presets.push({
        id,
        name,
        savedAt,
        ...sanitizeStyle(rec, DEFAULT_TOOL_DEFAULTS[tool])
      })
    }
    out[tool] = presets
  }
  return out
}

const FIB_RATIO_CLAMP = 20

function sanitizeFibLevels(raw: unknown): FibLevelConfig[] {
  if (!Array.isArray(raw)) return cloneFibLevels(DEFAULT_FIB_LEVELS)
  const levels: FibLevelConfig[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    if (typeof rec.ratio !== 'number' || !Number.isFinite(rec.ratio)) continue
    const ratio = Math.max(
      -FIB_RATIO_CLAMP,
      Math.min(FIB_RATIO_CLAMP, Math.round(rec.ratio * 10000) / 10000)
    )
    const level: FibLevelConfig = { ratio }
    if (isHexColor(rec.color)) level.color = rec.color
    if (isLineStyle(rec.lineStyle)) level.lineStyle = rec.lineStyle
    levels.push(level)
  }
  return levels
}

function cloneDefaults(): Record<DrawingToolType, DrawingStyle> {
  const out = {} as Record<DrawingToolType, DrawingStyle>
  for (const tool of DRAWING_TOOL_TYPES) out[tool] = { ...DEFAULT_TOOL_DEFAULTS[tool] }
  return out
}

function cloneWidgetFields(): Record<DrawingToolType, WidgetFieldSet> {
  const out = {} as Record<DrawingToolType, WidgetFieldSet>
  for (const tool of DRAWING_TOOL_TYPES) out[tool] = { ...DEFAULT_WIDGET_FIELDS[tool] }
  return out
}

function emptyPresets(): ToolPresets {
  const out = {} as ToolPresets
  for (const tool of DRAWING_TOOL_TYPES) out[tool] = []
  return out
}

function emptySettings(): PersistedDrawingSettings {
  return {
    toolDefaults: cloneDefaults(),
    presets: emptyPresets(),
    widgetFields: cloneWidgetFields(),
    fibLevels: cloneFibLevels(DEFAULT_FIB_LEVELS),
    magnetMode: false,
    volumeProfile: { ...DEFAULT_VOLUME_PROFILE_SETTINGS }
  }
}

/** Sanitize a stored drawing-settings payload. Anything unusable falls back to defaults. */
export function parseDrawingSettings(raw: unknown): PersistedDrawingSettings {
  if (!raw || typeof raw !== 'object') return emptySettings()
  const rec = raw as Record<string, unknown>
  const loadedFibLevels = sanitizeFibLevels(rec.fibLevels)
  return {
    toolDefaults: sanitizeToolDefaults(rec.toolDefaults),
    presets: sanitizePresets(rec.presets),
    widgetFields: sanitizeWidgetFields(rec.widgetFields),
    fibLevels: loadedFibLevels.length > 0 ? loadedFibLevels : cloneFibLevels(DEFAULT_FIB_LEVELS),
    magnetMode: rec.magnetMode === true,
    volumeProfile: sanitizeVolumeProfileSettings(rec.volumeProfile)
  }
}

function clampStyle(style: DrawingStyle): DrawingStyle {
  return {
    color: sanitizeCssColor(style.color, DEFAULT_DRAWING_STYLE.color),
    lineWidth: isLineWidth(style.lineWidth) ? style.lineWidth : DEFAULT_DRAWING_STYLE.lineWidth,
    lineStyle: isLineStyle(style.lineStyle) ? style.lineStyle : DEFAULT_DRAWING_STYLE.lineStyle,
    fillColor: sanitizeCssColor(style.fillColor, DEFAULT_DRAWING_STYLE.fillColor as string),
    tpColor: isHexColor(style.tpColor) ? style.tpColor : DEFAULT_DRAWING_STYLE.tpColor,
    slColor: isHexColor(style.slColor) ? style.slColor : DEFAULT_DRAWING_STYLE.slColor
  }
}

export function createDrawingSettingsStore(
  storage: EasyChartStorage,
  key: string = STORAGE_KEYS.drawingSettings
): DrawingSettingsStore {
  const initial = parseDrawingSettings(storage.load(key))

  return createStore<DrawingSettingsState>((set, get) => {
    const persistLive = (): void => {
      const { toolDefaults, presets, widgetFields, fibLevels, magnetMode, volumeProfile } = get()
      storage.save(key, { toolDefaults, presets, widgetFields, fibLevels, magnetMode, volumeProfile })
    }

    return {
      ...initial,
      drawingDialogOpen: false,
      drawingDialogSource: null,

      setToolDefault(tool, patch) {
        const next = clampStyle({ ...get().toolDefaults[tool], ...patch })
        set({ toolDefaults: { ...get().toolDefaults, [tool]: next } })
        persistLive()
      },

      savePreset(tool, name, style) {
        const trimmed = name.trim().slice(0, DRAWING_PRESET_NAME_MAX_LENGTH)
        if (!trimmed) return false
        const savedStyle = clampStyle(style ?? get().toolDefaults[tool])
        const existing = get().presets[tool].find(
          (preset) => preset.name.toLowerCase() === trimmed.toLowerCase()
        )
        const nextPreset: DrawingPreset = {
          id: existing?.id ?? crypto.randomUUID(),
          name: trimmed,
          savedAt: Date.now(),
          ...savedStyle
        }
        const presets = existing
          ? get().presets[tool].map((preset) => (preset.id === existing.id ? nextPreset : preset))
          : [...get().presets[tool], nextPreset]
        set({ presets: { ...get().presets, [tool]: presets } })
        persistLive()
        return true
      },

      restorePreset(tool, presetId) {
        const preset = get().presets[tool].find((item) => item.id === presetId)
        if (!preset) return false
        get().setToolDefault(tool, {
          color: preset.color,
          lineWidth: preset.lineWidth,
          lineStyle: preset.lineStyle,
          fillColor: preset.fillColor,
          tpColor: preset.tpColor,
          slColor: preset.slColor
        })
        return true
      },

      deletePreset(tool, presetId) {
        const presets = get().presets[tool].filter((preset) => preset.id !== presetId)
        if (presets.length === get().presets[tool].length) return
        set({ presets: { ...get().presets, [tool]: presets } })
        persistLive()
      },

      setWidgetField(tool, fieldKey, value) {
        const fields = { ...get().widgetFields[tool], [fieldKey]: value }
        set({ widgetFields: { ...get().widgetFields, [tool]: fields } })
        persistLive()
      },

      resetToolDefaults(tool) {
        get().setToolDefault(tool, DEFAULT_TOOL_DEFAULTS[tool])
      },

      setFibLevels(levels) {
        set({ fibLevels: sanitizeFibLevels(levels) })
        persistLive()
      },

      resetFibLevels() {
        set({ fibLevels: cloneFibLevels(DEFAULT_FIB_LEVELS) })
        persistLive()
      },

      setVolumeProfileDefaults(patch) {
        set({ volumeProfile: sanitizeVolumeProfileSettings({ ...get().volumeProfile, ...patch }) })
        persistLive()
      },

      resetVolumeProfileDefaults() {
        set({ volumeProfile: { ...DEFAULT_VOLUME_PROFILE_SETTINGS } })
        persistLive()
      },

      setDrawingDialogOpen(open, source) {
        set({
          drawingDialogOpen: open,
          drawingDialogSource: open ? (source ?? null) : null
        })
      },

      toggleMagnetMode() {
        set({ magnetMode: !get().magnetMode })
        persistLive()
      }
    }
  })
}

/** Clone of the stored default style used by newly drawn tools. */
export function toolDefaultStyle(state: PersistedDrawingSettings, tool: DrawingToolType): DrawingStyle {
  return { ...state.toolDefaults[tool] }
}

/** Clone of the stored default Fibonacci level set used by newly drawn fibs. */
export function toolDefaultFibLevels(state: PersistedDrawingSettings): FibLevelConfig[] {
  return cloneFibLevels(state.fibLevels)
}

/** Clone of the stored volume profile inputs used by newly drawn profiles. */
export function toolDefaultVolumeProfile(state: PersistedDrawingSettings): VolumeProfileSettings {
  return { ...state.volumeProfile }
}
