import { createStore, type StoreApi } from 'zustand/vanilla'
import type { IndicatorSettingValue, IndicatorSettings } from '@easy-candle/easychart-core/indicators/studyTypes'
import { STORAGE_KEYS, type EasyChartStorage } from '../storage'

export type IndicatorInputMap = Record<string, IndicatorSettings>

export type IndicatorInputState = {
  byId: IndicatorInputMap
  setValue: (instanceId: string, key: string, value: IndicatorSettingValue) => void
  reset: (instanceId: string) => void
  /** Fill instance defaults only when that instance has no saved overrides. */
  seed: (partial: IndicatorInputMap) => void
}

export type IndicatorInputStore = StoreApi<IndicatorInputState>

function isSettingValue(value: unknown): value is IndicatorSettingValue {
  if (typeof value === 'number') return Number.isFinite(value)
  return typeof value === 'string' || typeof value === 'boolean'
}

function sanitizeSettings(value: unknown): IndicatorSettings | null {
  if (!value || typeof value !== 'object') return null
  const next: IndicatorSettings = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!key || !isSettingValue(entry)) continue
    next[key] = entry
  }
  return Object.keys(next).length ? next : null
}

/** Sanitize a stored indicator-inputs payload. */
export function parseIndicatorInputs(value: unknown): IndicatorInputMap {
  if (!value || typeof value !== 'object') return {}
  const map: IndicatorInputMap = {}
  for (const [instanceId, entry] of Object.entries(value as Record<string, unknown>)) {
    const settings = sanitizeSettings(entry)
    if (settings) map[instanceId] = settings
  }
  return map
}

export function createIndicatorInputStore(
  storage: EasyChartStorage,
  key: string = STORAGE_KEYS.indicatorInputs
): IndicatorInputStore {
  const persist = (byId: IndicatorInputMap): void => storage.save(key, byId)

  return createStore<IndicatorInputState>((set, get) => ({
    byId: parseIndicatorInputs(storage.load(key)),

    setValue: (instanceId, inputKey, value) => {
      if (!instanceId || !inputKey || !isSettingValue(value)) return
      const current = get().byId[instanceId] ?? {}
      const byId = {
        ...get().byId,
        [instanceId]: { ...current, [inputKey]: value }
      }
      set({ byId })
      persist(byId)
    },

    reset: (instanceId) => {
      if (!get().byId[instanceId]) return
      const byId = { ...get().byId }
      delete byId[instanceId]
      set({ byId })
      persist(byId)
    },

    seed: (partial) => {
      const byId = { ...get().byId }
      let changed = false
      for (const [instanceId, values] of Object.entries(partial)) {
        if (byId[instanceId]) continue
        const settings = sanitizeSettings(values)
        if (!settings) continue
        byId[instanceId] = settings
        changed = true
      }
      if (!changed) return
      set({ byId })
      persist(byId)
    }
  }))
}
