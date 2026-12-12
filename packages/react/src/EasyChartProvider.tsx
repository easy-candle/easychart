import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import type { EasyChartStorage } from './storage'
import { createChartInteractionStore, type ChartInteractionState, type ChartInteractionStore } from './state/chartInteraction'
import type { ChartSettingsState } from './state/chartSettings'
import { createEasyChartStores, type EasyChartStores } from './state/createEasyChartStores'
import type { DrawingSettingsState } from './state/drawingSettings'
import type { DrawingsSlice } from './state/drawings'
import type { IndicatorInputState } from './state/indicatorInputs'
import type { IndicatorStyleState } from './state/indicatorStyles'
import type { IndicatorsSlice } from './state/indicators'
import type { SessionIndicatorState } from './state/sessionIndicator'

/** The stores a provider gives: `chartInteraction` is always there. */
export type ProvidedEasyChartStores = EasyChartStores & { chartInteraction: ChartInteractionStore }

const EasyChartContext = createContext<ProvidedEasyChartStores | null>(null)

export type EasyChartProviderProps = {
  /** Stores to expose. When omitted, one set is created on mount from `storage`. */
  stores?: EasyChartStores
  /** Used only when `stores` is omitted. Read once on mount. */
  storage?: EasyChartStorage
  children?: ReactNode
}

/** Scopes chart state to one chart instance (or to a group of charts that share it). */
export function EasyChartProvider({ stores, storage, children }: EasyChartProviderProps) {
  const [own] = useState(() => (stores ? null : createEasyChartStores({ storage })))
  const [interaction] = useState(createChartInteractionStore)
  const given = stores ?? (own as EasyChartStores)
  const value = useMemo<ProvidedEasyChartStores>(
    () => (given.chartInteraction ? (given as ProvidedEasyChartStores) : { ...given, chartInteraction: interaction }),
    [given, interaction]
  )
  return <EasyChartContext.Provider value={value}>{children}</EasyChartContext.Provider>
}

/** Stores from the nearest provider, or null outside one. */
export function useOptionalEasyChartStores(): ProvidedEasyChartStores | null {
  return useContext(EasyChartContext)
}

export function useEasyChartStores(): ProvidedEasyChartStores {
  const stores = useContext(EasyChartContext)
  if (!stores) throw new Error('EasyChart hooks must be used inside <EasyChartProvider>.')
  return stores
}

function identity<T>(state: T): T {
  return state
}

export function useChartSettings(): ChartSettingsState
export function useChartSettings<U>(selector: (state: ChartSettingsState) => U): U
export function useChartSettings<U>(selector?: (state: ChartSettingsState) => U) {
  return useStore(useEasyChartStores().chartSettings, selector ?? (identity as (state: unknown) => U))
}

export function useIndicatorInputs(): IndicatorInputState
export function useIndicatorInputs<U>(selector: (state: IndicatorInputState) => U): U
export function useIndicatorInputs<U>(selector?: (state: IndicatorInputState) => U) {
  return useStore(useEasyChartStores().indicatorInputs, selector ?? (identity as (state: unknown) => U))
}

export function useIndicatorStyles(): IndicatorStyleState
export function useIndicatorStyles<U>(selector: (state: IndicatorStyleState) => U): U
export function useIndicatorStyles<U>(selector?: (state: IndicatorStyleState) => U) {
  return useStore(useEasyChartStores().indicatorStyles, selector ?? (identity as (state: unknown) => U))
}

export function useDrawingSettings(): DrawingSettingsState
export function useDrawingSettings<U>(selector: (state: DrawingSettingsState) => U): U
export function useDrawingSettings<U>(selector?: (state: DrawingSettingsState) => U) {
  return useStore(useEasyChartStores().drawingSettings, selector ?? (identity as (state: unknown) => U))
}

export function useIndicators(): IndicatorsSlice
export function useIndicators<U>(selector: (state: IndicatorsSlice) => U): U
export function useIndicators<U>(selector?: (state: IndicatorsSlice) => U) {
  return useStore(useEasyChartStores().indicators, selector ?? (identity as (state: unknown) => U))
}

export function useSessionIndicator(): SessionIndicatorState
export function useSessionIndicator<U>(selector: (state: SessionIndicatorState) => U): U
export function useSessionIndicator<U>(selector?: (state: SessionIndicatorState) => U) {
  return useStore(
    useEasyChartStores().sessionIndicator,
    selector ?? (identity as (state: unknown) => U)
  )
}

export function useDrawings(): DrawingsSlice
export function useDrawings<U>(selector: (state: DrawingsSlice) => U): U
export function useDrawings<U>(selector?: (state: DrawingsSlice) => U) {
  return useStore(useEasyChartStores().drawings, selector ?? (identity as (state: unknown) => U))
}

export function useChartInteraction(): ChartInteractionState
export function useChartInteraction<U>(selector: (state: ChartInteractionState) => U): U
export function useChartInteraction<U>(selector?: (state: ChartInteractionState) => U) {
  return useStore(useEasyChartStores().chartInteraction, selector ?? (identity as (state: unknown) => U))
}
