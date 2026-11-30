/**
 * Where a chart keeps its settings. `load` returns the parsed value or `null`;
 * `save` must not throw (quota, private mode).
 */
export type EasyChartStorage = {
  load(key: string): unknown
  save(key: string, value: unknown): void
}

/** Logical keys the chart stores use. Adapters map them to real storage keys. */
export const STORAGE_KEYS = {
  chartSettings: 'chart-settings',
  indicatorInputs: 'indicator-inputs',
  indicatorStyles: 'indicator-styles',
  drawingSettings: 'drawing-settings',
  sessionIndicator: 'session-indicator'
} as const

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS]

/** In-memory storage. The default when no adapter is given, and handy in tests. */
export function memoryStorage(
  initial: Record<string, unknown> = {}
): EasyChartStorage & { snapshot: () => Record<string, unknown> } {
  const data = new Map<string, string>()
  for (const [key, value] of Object.entries(initial)) data.set(key, JSON.stringify(value))
  return {
    load(key) {
      const raw = data.get(key)
      return raw == null ? null : (JSON.parse(raw) as unknown)
    },
    save(key, value) {
      data.set(key, JSON.stringify(value))
    },
    snapshot() {
      const out: Record<string, unknown> = {}
      for (const [key, raw] of data) out[key] = JSON.parse(raw) as unknown
      return out
    }
  }
}

/**
 * JSON in `localStorage` under `${prefix}${key}`. Reads `localStorage` on every call,
 * so it is safe to create before the DOM exists.
 */
export function localStorageAdapter(prefix = 'easychart:'): EasyChartStorage {
  return {
    load(key) {
      try {
        const raw = globalThis.localStorage?.getItem(prefix + key)
        return raw ? (JSON.parse(raw) as unknown) : null
      } catch {
        return null
      }
    },
    save(key, value) {
      try {
        globalThis.localStorage?.setItem(prefix + key, JSON.stringify(value))
      } catch {
        // ignore quota / private mode
      }
    }
  }
}
