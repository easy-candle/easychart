import type { StoreApi } from 'zustand/vanilla'
import { memoryStorage, STORAGE_KEYS, type EasyChartStorage, type StorageKey } from '../storage'
import { createChartInteractionStore, type ChartInteractionState } from './chartInteraction'
import { createChartSettingsStore, type ChartSettingsState } from './chartSettings'
import {
  createDrawingSettingsStore,
  toolDefaultFibLevels,
  toolDefaultVolumeProfile,
  toolDefaultStyle,
  type DrawingSettingsState
} from './drawingSettings'
import { createDrawingsStore, type DrawingsSlice } from './drawings'
import { createIndicatorInputStore, type IndicatorInputState } from './indicatorInputs'
import { createIndicatorsStore, type IndicatorsSlice } from './indicators'
import { createIndicatorStyleStore, type IndicatorStyleState } from './indicatorStyles'
import { createSessionIndicatorStore, type SessionIndicatorState } from './sessionIndicator'

/** Every store one chart reads. Hosts may share some of them across charts. */
export type EasyChartStores = {
  chartSettings: StoreApi<ChartSettingsState>
  indicators: StoreApi<IndicatorsSlice>
  indicatorInputs: StoreApi<IndicatorInputState>
  indicatorStyles: StoreApi<IndicatorStyleState>
  sessionIndicator: StoreApi<SessionIndicatorState>
  drawingSettings: StoreApi<DrawingSettingsState>
  drawings: StoreApi<DrawingsSlice>
  /**
   * The settings dialog to show and the point to pick on the chart. Optional for hosts that build
   * this object by hand: `EasyChartProvider` makes one when it is missing.
   */
  chartInteraction?: StoreApi<ChartInteractionState>
}

export type CreateEasyChartStoresOptions = {
  /** Defaults to in-memory storage: nothing survives a reload. */
  storage?: EasyChartStorage
  /** Override storage keys, e.g. to give two charts on one page separate settings. */
  keys?: Partial<Record<keyof typeof STORAGE_KEYS, StorageKey | string>>
  /** Indicator instances active on first render. */
  initialIndicators?: string[]
  /** Blocks drawing edits while true. */
  isDrawingLocked?: () => boolean
  /** Use stores the host already owns instead of creating them. */
  stores?: Partial<EasyChartStores>
}

export function createEasyChartStores(options: CreateEasyChartStoresOptions = {}): EasyChartStores {
  const storage = options.storage ?? memoryStorage()
  const keys = { ...STORAGE_KEYS, ...options.keys }
  const given = options.stores ?? {}

  const drawingSettings =
    given.drawingSettings ?? createDrawingSettingsStore(storage, keys.drawingSettings)

  return {
    chartSettings: given.chartSettings ?? createChartSettingsStore(storage, keys.chartSettings),
    indicators: given.indicators ?? createIndicatorsStore(options.initialIndicators),
    indicatorInputs: given.indicatorInputs ?? createIndicatorInputStore(storage, keys.indicatorInputs),
    indicatorStyles: given.indicatorStyles ?? createIndicatorStyleStore(storage, keys.indicatorStyles),
    sessionIndicator:
      given.sessionIndicator ?? createSessionIndicatorStore(storage, keys.sessionIndicator),
    drawingSettings,
    chartInteraction: given.chartInteraction ?? createChartInteractionStore(),
    drawings:
      given.drawings ??
      createDrawingsStore({
        defaultStyle: (tool) => toolDefaultStyle(drawingSettings.getState(), tool),
        defaultFibLevels: () => toolDefaultFibLevels(drawingSettings.getState()),
        defaultVolumeProfile: () => toolDefaultVolumeProfile(drawingSettings.getState()),
        isLocked: options.isDrawingLocked
      })
  }
}
