import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import type { Drawing } from '@easy-candle/easychart-core/chart/drawingGeometry'
import type { DrawingValues } from '@easy-candle/easychart-core/chart/drawingValues'
import type { IndicatorSettings } from '@easy-candle/easychart-core/indicators'
import type { ReplayStatus } from '@easy-candle/easychart-core/replayEngine'
import type { IndicatorStyleOverride } from '../state/indicatorStyles'

/** `api` when the change came from a handle call, `user` when it came from the chart UI. */
export type EventSource = 'api' | 'user'

export type IndicatorEvent = {
  /** Instance id, e.g. `rsi` or `rsi::2`. */
  id: string
  /** Catalog id, e.g. `rsi`. */
  type: string
  /** Effective inputs: defaults merged with overrides. */
  inputs: IndicatorSettings
  style: IndicatorStyleOverride | null
  source: EventSource
}

export type IndicatorRemovedEvent = { id: string; type: string; source: EventSource }

export type DrawingEvent = { drawing: Drawing; values: DrawingValues; source: EventSource }

export type DrawingRemovedEvent = { drawing: Drawing; source: EventSource }

export type ChartPointerEvent = {
  /** Bar time (UTC seconds) under the pointer, null off the bars. */
  time: number | null
  price: number | null
  /** Chart-element coordinates; null when the pointer left the chart. */
  point: { x: number; y: number } | null
  source: 'user'
}

export type VisibleRangeEvent = { from: number; to: number; source: EventSource }

/** The replay cursor moved. `candle` is the last revealed bar. */
export type ReplayBarEvent = {
  candle: Candle
  index: number
  status: ReplayStatus
  source: EventSource
}

export type EasyChartEventMap = {
  indicatorAdded: IndicatorEvent
  indicatorChanged: IndicatorEvent
  indicatorRemoved: IndicatorRemovedEvent
  drawingCreated: DrawingEvent
  drawingChanged: DrawingEvent
  drawingRemoved: DrawingRemovedEvent
  crosshair: ChartPointerEvent
  click: ChartPointerEvent
  visibleRangeChange: VisibleRangeEvent
  replayBar: ReplayBarEvent
}

export type EasyChartEventType = keyof EasyChartEventMap

export type EasyChartListener<K extends EasyChartEventType> = (event: EasyChartEventMap[K]) => void

export type EventEmitter = {
  on<K extends EasyChartEventType>(type: K, listener: EasyChartListener<K>): () => void
  emit<K extends EasyChartEventType>(type: K, event: EasyChartEventMap[K]): void
  has(type: EasyChartEventType): boolean
  /** Number of listeners across all event types. */
  size(): number
}

export function createEmitter(): EventEmitter {
  const listeners = new Map<EasyChartEventType, Set<(event: never) => void>>()
  return {
    on(type, listener) {
      let set = listeners.get(type)
      if (!set) {
        set = new Set()
        listeners.set(type, set)
      }
      set.add(listener as (event: never) => void)
      return () => {
        set.delete(listener as (event: never) => void)
      }
    },
    emit(type, event) {
      const set = listeners.get(type)
      if (!set) return
      for (const listener of [...set]) {
        // A throwing host callback must not break the store update that triggered it.
        try {
          ;(listener as (event: unknown) => void)(event)
        } catch (error) {
          console.error(`[easychart] "${type}" listener threw`, error)
        }
      }
    },
    has(type) {
      return (listeners.get(type)?.size ?? 0) > 0
    },
    size() {
      let count = 0
      for (const set of listeners.values()) count += set.size
      return count
    }
  }
}

/** Tags store changes made inside `run` as `api`; everything else is `user`. */
export type SourceTracker = {
  run<T>(fn: () => T): T
  current(): EventSource
}

export function createSourceTracker(): SourceTracker {
  let depth = 0
  return {
    run(fn) {
      depth += 1
      try {
        return fn()
      } finally {
        depth -= 1
      }
    },
    current: () => (depth > 0 ? 'api' : 'user')
  }
}
