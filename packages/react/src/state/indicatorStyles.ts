import { createStore, type StoreApi } from 'zustand/vanilla'
import { isCssColor } from '@easy-candle/easychart-core/cssColor'
import { remapLegacyIndicatorStyleIds } from '@easy-candle/easychart-core/indicators'
import type {
  HistogramPalette,
  StudyFill,
  StudyLevel,
  StudyLineStyle,
  StudyPlot,
  StudyStyle
} from '@easy-candle/easychart-core/indicators/studyTypes'
import { STORAGE_KEYS, type EasyChartStorage } from '../storage'

export type PlotStyleOverride = {
  visible?: boolean
  color?: string
  lineWidth?: number
  lineStyle?: StudyLineStyle
  downColor?: string
  palette?: Partial<HistogramPalette>
}

export type FillStyleOverride = {
  visible?: boolean
  color?: string
}

export type LevelStyleOverride = {
  visible?: boolean
  color?: string
  lineWidth?: number
  lineStyle?: StudyLineStyle
}

export type IndicatorStyleOverride = {
  plots: Record<string, PlotStyleOverride>
  fills: Record<string, FillStyleOverride>
  levels: Record<string, LevelStyleOverride>
}

export type IndicatorStyleMap = Record<string, IndicatorStyleOverride>

export type IndicatorStyleState = {
  byId: IndicatorStyleMap
  setPlot: (indicatorId: string, plotId: string, patch: PlotStyleOverride) => void
  setFill: (indicatorId: string, fillId: string, patch: FillStyleOverride) => void
  setLevel: (indicatorId: string, levelId: string, patch: LevelStyleOverride) => void
  reset: (indicatorId: string) => void
}

export type IndicatorStyleStore = StoreApi<IndicatorStyleState>

const LINE_STYLES: readonly StudyLineStyle[] = [0, 1, 2, 3, 4]

function isLineStyle(value: unknown): value is StudyLineStyle {
  return typeof value === 'number' && LINE_STYLES.includes(value as StudyLineStyle)
}

function lineWidth(value: unknown): number | undefined {
  return value === 1 || value === 2 || value === 3 || value === 4 ? value : undefined
}

function color(value: unknown): string | undefined {
  return isCssColor(value) ? value : undefined
}

function flag(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function sanitizePalette(value: unknown): Partial<HistogramPalette> | undefined {
  if (!value || typeof value !== 'object') return undefined
  const source = value as Partial<Record<keyof HistogramPalette, unknown>>
  const palette: Partial<HistogramPalette> = {}
  const growAbove = color(source.growAbove)
  const fallAbove = color(source.fallAbove)
  const growBelow = color(source.growBelow)
  const fallBelow = color(source.fallBelow)
  if (growAbove) palette.growAbove = growAbove
  if (fallAbove) palette.fallAbove = fallAbove
  if (growBelow) palette.growBelow = growBelow
  if (fallBelow) palette.fallBelow = fallBelow
  return Object.keys(palette).length ? palette : undefined
}

function sanitizePlot(value: unknown): PlotStyleOverride | null {
  if (!value || typeof value !== 'object') return null
  const source = value as PlotStyleOverride
  const next: PlotStyleOverride = {}
  const visible = flag(source.visible)
  const nextColor = color(source.color)
  const width = lineWidth(source.lineWidth)
  const style = isLineStyle(source.lineStyle) ? source.lineStyle : undefined
  const downColor = color(source.downColor)
  const palette = sanitizePalette(source.palette)
  if (visible !== undefined) next.visible = visible
  if (nextColor) next.color = nextColor
  if (width) next.lineWidth = width
  if (style !== undefined) next.lineStyle = style
  if (downColor) next.downColor = downColor
  if (palette) next.palette = palette
  return Object.keys(next).length ? next : null
}

function sanitizeFill(value: unknown): FillStyleOverride | null {
  if (!value || typeof value !== 'object') return null
  const source = value as FillStyleOverride
  const next: FillStyleOverride = {}
  const visible = flag(source.visible)
  const nextColor = color(source.color)
  if (visible !== undefined) next.visible = visible
  if (nextColor) next.color = nextColor
  return Object.keys(next).length ? next : null
}

function sanitizeLevel(value: unknown): LevelStyleOverride | null {
  if (!value || typeof value !== 'object') return null
  const source = value as LevelStyleOverride
  const next: LevelStyleOverride = {}
  const visible = flag(source.visible)
  const nextColor = color(source.color)
  const width = lineWidth(source.lineWidth)
  const style = isLineStyle(source.lineStyle) ? source.lineStyle : undefined
  if (visible !== undefined) next.visible = visible
  if (nextColor) next.color = nextColor
  if (width) next.lineWidth = width
  if (style !== undefined) next.lineStyle = style
  return Object.keys(next).length ? next : null
}

/** Sanitize a stored indicator-styles payload. Does not remap legacy ids. */
export function parseIndicatorStyles(value: unknown): IndicatorStyleMap {
  if (!value || typeof value !== 'object') return {}
  const map: IndicatorStyleMap = {}
  for (const [indicatorId, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object') continue
    const source = entry as Partial<IndicatorStyleOverride>
    const override: IndicatorStyleOverride = { plots: {}, fills: {}, levels: {} }
    if (source.plots && typeof source.plots === 'object') {
      for (const [plotId, plot] of Object.entries(source.plots)) {
        const next = sanitizePlot(plot)
        if (next) override.plots[plotId] = next
      }
    }
    if (source.fills && typeof source.fills === 'object') {
      for (const [fillId, fill] of Object.entries(source.fills)) {
        const next = sanitizeFill(fill)
        if (next) override.fills[fillId] = next
      }
    }
    if (source.levels && typeof source.levels === 'object') {
      for (const [levelId, level] of Object.entries(source.levels)) {
        const next = sanitizeLevel(level)
        if (next) override.levels[levelId] = next
      }
    }
    if (
      Object.keys(override.plots).length ||
      Object.keys(override.fills).length ||
      Object.keys(override.levels).length
    ) {
      map[indicatorId] = override
    }
  }
  return map
}

function blank(): IndicatorStyleOverride {
  return { plots: {}, fills: {}, levels: {} }
}

export function mergedPlotStyle(
  styles: IndicatorStyleMap,
  indicatorId: string,
  plot: Pick<StudyPlot, 'id' | 'style' | 'palette' | 'downColor'>
): { style: StudyStyle; palette?: HistogramPalette; downColor?: string } {
  const override = styles[indicatorId]?.plots[plot.id]
  return {
    style: {
      color: override?.color ?? plot.style.color,
      lineWidth: override?.lineWidth ?? plot.style.lineWidth,
      lineStyle: override?.lineStyle ?? plot.style.lineStyle,
      visible: override?.visible ?? plot.style.visible
    },
    palette: plot.palette ? { ...plot.palette, ...override?.palette } : undefined,
    downColor: override?.downColor ?? plot.downColor
  }
}

export function mergedFillStyle(
  styles: IndicatorStyleMap,
  indicatorId: string,
  fill: StudyFill
): StudyFill {
  const override = styles[indicatorId]?.fills[fill.id]
  return {
    ...fill,
    color: override?.color ?? fill.color,
    visible: override?.visible ?? fill.visible,
    segments: override?.color ? undefined : fill.segments
  }
}

export function mergedLevelStyle(
  styles: IndicatorStyleMap,
  indicatorId: string,
  level: StudyLevel
): StudyLevel {
  const override = styles[indicatorId]?.levels[level.id]
  return {
    ...level,
    visible: override?.visible ?? level.visible,
    style: {
      color: override?.color ?? level.style.color,
      lineWidth: override?.lineWidth ?? level.style.lineWidth,
      lineStyle: override?.lineStyle ?? level.style.lineStyle,
      visible: override?.visible ?? level.style.visible ?? level.visible
    }
  }
}

export function createIndicatorStyleStore(
  storage: EasyChartStorage,
  key: string = STORAGE_KEYS.indicatorStyles
): IndicatorStyleStore {
  const persist = (byId: IndicatorStyleMap): void => storage.save(key, byId)

  const loaded = parseIndicatorStyles(storage.load(key))
  const initial = remapLegacyIndicatorStyleIds(loaded)
  if (initial !== loaded) persist(initial)

  return createStore<IndicatorStyleState>((set, get) => ({
    byId: initial,

    setPlot: (indicatorId, plotId, patch) => {
      const current = get().byId[indicatorId] ?? blank()
      const byId = {
        ...get().byId,
        [indicatorId]: {
          ...current,
          plots: {
            ...current.plots,
            [plotId]: {
              ...current.plots[plotId],
              ...patch,
              palette: patch.palette
                ? { ...current.plots[plotId]?.palette, ...patch.palette }
                : current.plots[plotId]?.palette
            }
          }
        }
      }
      set({ byId })
      persist(byId)
    },

    setFill: (indicatorId, fillId, patch) => {
      const current = get().byId[indicatorId] ?? blank()
      const byId = {
        ...get().byId,
        [indicatorId]: {
          ...current,
          fills: {
            ...current.fills,
            [fillId]: { ...current.fills[fillId], ...patch }
          }
        }
      }
      set({ byId })
      persist(byId)
    },

    setLevel: (indicatorId, levelId, patch) => {
      const current = get().byId[indicatorId] ?? blank()
      const byId = {
        ...get().byId,
        [indicatorId]: {
          ...current,
          levels: {
            ...current.levels,
            [levelId]: { ...current.levels[levelId], ...patch }
          }
        }
      }
      set({ byId })
      persist(byId)
    },

    reset: (indicatorId) => {
      const byId = { ...get().byId }
      delete byId[indicatorId]
      set({ byId })
      persist(byId)
    }
  }))
}
