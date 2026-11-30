import type { Drawing } from '@easy-candle/easychart-core/chart/drawingGeometry'
import { parseDrawing } from '@easy-candle/easychart-core/chart/drawingSerialize'
import {
  getIndicator,
  migrateActiveIndicatorIds,
  type IndicatorSettings
} from '@easy-candle/easychart-core/indicators'
import type { EasyChartStores } from '../state/createEasyChartStores'
import { parseIndicatorInputs } from '../state/indicatorInputs'
import { parseIndicatorStyles, type IndicatorStyleOverride } from '../state/indicatorStyles'

export const LAYOUT_VERSION = 1

export type LayoutIndicator = {
  /** Instance id, e.g. `rsi` or `rsi::2`. */
  id: string
  /** Input overrides only; omitted inputs use the indicator defaults. */
  inputs?: IndicatorSettings
  style?: IndicatorStyleOverride
}

/** Indicators (in legend order) and drawings on a chart. Plain JSON. */
export type EasyChartLayout = {
  version: typeof LAYOUT_VERSION
  indicators: LayoutIndicator[]
  drawings: Drawing[]
}

/**
 * Upgrades from version N to N + 1, keyed by N. Add an entry whenever the layout shape
 * changes and bump `LAYOUT_VERSION`; never edit an existing step.
 */
const MIGRATIONS: Record<number, (layout: Record<string, unknown>) => Record<string, unknown>> = {}

export function saveLayout(stores: EasyChartStores): EasyChartLayout {
  const inputs = stores.indicatorInputs.getState().byId
  const styles = stores.indicatorStyles.getState().byId
  const ids = migrateActiveIndicatorIds(stores.indicators.getState().activeIndicators).ids
  return {
    version: LAYOUT_VERSION,
    indicators: ids.map((id) => {
      const entry: LayoutIndicator = { id }
      if (inputs[id] && Object.keys(inputs[id]).length > 0) entry.inputs = { ...inputs[id] }
      if (styles[id]) entry.style = structuredClone(styles[id])
      return entry
    }),
    drawings: structuredClone(stores.drawings.getState().drawings)
  }
}

/**
 * Validate and upgrade a saved layout. Unknown indicators and invalid drawings are dropped.
 * Returns null for non-objects and for layouts newer than this library understands.
 */
export function parseLayout(raw: unknown): EasyChartLayout | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  let layout = raw as Record<string, unknown>
  let version = typeof layout.version === 'number' ? layout.version : LAYOUT_VERSION
  if (!Number.isInteger(version) || version < 1 || version > LAYOUT_VERSION) return null
  while (version < LAYOUT_VERSION) {
    const step = MIGRATIONS[version]
    if (!step) return null
    layout = step(layout)
    version += 1
  }

  const rawIndicators = Array.isArray(layout.indicators) ? layout.indicators : []
  const entries = rawIndicators.flatMap((item): LayoutIndicator[] => {
    if (!item || typeof item !== 'object') return []
    const rec = item as Record<string, unknown>
    return typeof rec.id === 'string' && rec.id ? [rec as LayoutIndicator] : []
  })
  const migration = migrateActiveIndicatorIds(entries.map((entry) => entry.id))
  const inputsById = parseIndicatorInputs(
    Object.fromEntries(entries.map((entry) => [entry.id, entry.inputs]))
  )
  const stylesById = parseIndicatorStyles(
    Object.fromEntries(entries.map((entry) => [entry.id, entry.style]))
  )

  // Legacy ids (sma20 / ema20) map to new ids with migrated default inputs; entries already
  // saved under the new id keep their own inputs and style.
  const indicators: LayoutIndicator[] = []
  for (const id of migration.ids) {
    if (!getIndicator(id)) continue
    const inputs = { ...migration.inputs[id], ...inputsById[id] }
    const entry: LayoutIndicator = { id }
    if (Object.keys(inputs).length > 0) entry.inputs = inputs
    if (stylesById[id]) entry.style = stylesById[id]
    indicators.push(entry)
  }

  const rawDrawings = Array.isArray(layout.drawings) ? layout.drawings : []
  const seen = new Set<string>()
  const drawings: Drawing[] = []
  for (const item of rawDrawings) {
    const drawing = parseDrawing(item)
    if (!drawing || seen.has(drawing.id)) continue
    seen.add(drawing.id)
    drawings.push(drawing)
  }

  return { version: LAYOUT_VERSION, indicators, drawings }
}

/** Replace the chart's indicators (with their inputs and styles) and drawings. */
export function applyLayout(stores: EasyChartStores, layout: EasyChartLayout): void {
  const inputs = stores.indicatorInputs.getState()
  const styles = stores.indicatorStyles.getState()
  for (const entry of layout.indicators) {
    inputs.reset(entry.id)
    for (const [key, value] of Object.entries(entry.inputs ?? {})) inputs.setValue(entry.id, key, value)
    styles.reset(entry.id)
    const style = entry.style
    if (!style) continue
    for (const [plotId, patch] of Object.entries(style.plots)) styles.setPlot(entry.id, plotId, patch)
    for (const [fillId, patch] of Object.entries(style.fills)) styles.setFill(entry.id, fillId, patch)
    for (const [levelId, patch] of Object.entries(style.levels)) styles.setLevel(entry.id, levelId, patch)
  }
  stores.indicators.getState().setActiveIndicators(layout.indicators.map((entry) => entry.id))
  stores.drawings.getState().setDrawings(layout.drawings)
}
