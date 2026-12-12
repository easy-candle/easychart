import { createContext, useContext, useSyncExternalStore } from 'react'
import type { StudyOverlay } from '@easy-candle/easychart-core/indicators/studyTypes'

/** The crosshair's bar time, shared with legends and host panels without re-rendering the chart. */
export type CursorTimeStore = {
  get(): number | null
  set(time: number | null): void
  subscribe(listener: () => void): () => void
}

export function createCursorTimeStore(): CursorTimeStore {
  let time: number | null = null
  const listeners = new Set<() => void>()
  return {
    get: () => time,
    set(next) {
      if (next === time) return
      time = next
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  }
}

export type StudyCursorValue = {
  /** Study overlays on the chart, built-in and external. */
  overlays: readonly StudyOverlay[]
  /** Chart price precision, the default for values without a format. */
  pricePrecision: number
  /** Time of the chart's last bar (the value shown when the pointer is off the bars). */
  lastTime: number | null
  cursor: CursorTimeStore
}

export const StudyCursorContext = createContext<StudyCursorValue | null>(null)

const NO_CURSOR = createCursorTimeStore()

export type StudyCursor = {
  overlays: readonly StudyOverlay[]
  pricePrecision: number
  /** Bar under the crosshair, else the last bar; null without bars. */
  time: number | null
  /** True while the crosshair is on a bar. */
  hovering: boolean
}

/**
 * Study overlays and the bar under the crosshair (else the last bar), for legends and host
 * panels such as a data window. Use inside an `EasyChart` (its legend, pane legend or
 * children); null elsewhere. Re-renders only when the cursor's bar changes.
 */
export function useStudyCursor(): StudyCursor | null {
  const value = useContext(StudyCursorContext)
  const store = value?.cursor ?? NO_CURSOR
  const hovered = useSyncExternalStore(store.subscribe, store.get, store.get)
  if (!value) return null
  return {
    overlays: value.overlays,
    pricePrecision: value.pricePrecision,
    time: hovered ?? value.lastTime,
    hovering: hovered != null
  }
}
