import { useSyncExternalStore } from 'react'
import {
  getExternalIndicators,
  subscribeExternalIndicators
} from '@easy-candle/easychart-core/indicators'
import type { StudyIndicatorDefinition } from '@easy-candle/easychart-core/indicators/studyTypes'
import { createStore, type StoreApi } from 'zustand/vanilla'
import { catalogIdOf, getIndicator, migrateActiveIndicatorIds } from '@easy-candle/easychart-core/indicators'
import type { IndicatorInputState } from './indicatorInputs'

/** Active indicator instances on the chart, in legend order. */
export type IndicatorsSlice = {
  activeIndicators: string[]
  /** Add the instance when it is off, remove it when it is on. */
  toggleIndicator: (id: string) => void
  setActiveIndicators: (ids: string[]) => void
}

export type IndicatorsStore = StoreApi<IndicatorsSlice>

type SetIndicators = (
  partial: Partial<IndicatorsSlice> | ((state: IndicatorsSlice) => Partial<IndicatorsSlice>)
) => void

/** Slice for hosts that embed indicators in a larger store. */
export function createIndicatorsSlice(
  set: SetIndicators,
  initial: string[] = []
): IndicatorsSlice {
  return {
    activeIndicators: initial,
    toggleIndicator: (id) => {
      if (!getIndicator(id)) return
      set((s) => ({
        activeIndicators: s.activeIndicators.includes(id)
          ? s.activeIndicators.filter((item) => item !== id)
          : [...s.activeIndicators, id]
      }))
    },
    setActiveIndicators: (ids) => set({ activeIndicators: ids })
  }
}

export function createIndicatorsStore(initial: string[] = []): IndicatorsStore {
  return createStore<IndicatorsSlice>((set) => createIndicatorsSlice(set, initial))
}

/** Rewrite legacy ids in the active list and seed their migrated inputs. */
export function commitIndicatorMigration(
  indicators: StoreApi<IndicatorsSlice>,
  inputs: StoreApi<IndicatorInputState>
): void {
  const result = migrateActiveIndicatorIds(indicators.getState().activeIndicators)
  if (!result.changed) return
  inputs.getState().seed(result.inputs)
  indicators.getState().setActiveIndicators(result.ids)
}

/** Turn a catalog indicator on (as its first instance) or remove every instance of it. */
export function toggleCatalogIndicator(
  indicators: StoreApi<IndicatorsSlice>,
  inputs: StoreApi<IndicatorInputState>,
  catalogId: string
): void {
  commitIndicatorMigration(indicators, inputs)
  const { activeIndicators, setActiveIndicators, toggleIndicator } = indicators.getState()
  if (activeIndicators.some((id) => catalogIdOf(id) === catalogId)) {
    setActiveIndicators(activeIndicators.filter((id) => catalogIdOf(id) !== catalogId))
    return
  }
  toggleIndicator(catalogId)
}

/** Remove one instance. */
export function removeIndicator(
  indicators: StoreApi<IndicatorsSlice>,
  inputs: StoreApi<IndicatorInputState>,
  instanceId: string
): void {
  commitIndicatorMigration(indicators, inputs)
  const { activeIndicators, setActiveIndicators } = indicators.getState()
  setActiveIndicators(activeIndicators.filter((id) => id !== instanceId))
}

/**
 * The host's catalog entries (`setExternalIndicators`). Components that look indicators up call
 * this so they re-render when the host's entries change.
 */
export function useExternalIndicators(): readonly StudyIndicatorDefinition[] {
  return useSyncExternalStore(subscribeExternalIndicators, getExternalIndicators, getExternalIndicators)
}
