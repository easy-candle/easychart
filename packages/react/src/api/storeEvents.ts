import type { Drawing } from '@easy-candle/easychart-core/chart/drawingGeometry'
import type { DrawingValues } from '@easy-candle/easychart-core/chart/drawingValues'
import { catalogIdOf, getIndicator, mergeIndicatorSettings } from '@easy-candle/easychart-core/indicators'
import type { EasyChartStores } from '../state/createEasyChartStores'
import type { EventEmitter, IndicatorEvent, SourceTracker } from './events'

/** Effective inputs and style overrides for one indicator instance. */
export function indicatorEventOf(
  stores: EasyChartStores,
  id: string,
  source: IndicatorEvent['source']
): IndicatorEvent {
  const definition = getIndicator(id)
  const overrides = stores.indicatorInputs.getState().byId[id]
  return {
    id,
    type: catalogIdOf(id),
    inputs: definition ? mergeIndicatorSettings(definition, overrides) : { ...overrides },
    style: stores.indicatorStyles.getState().byId[id] ?? null,
    source
  }
}

/**
 * Emit indicator and drawing events by diffing the stores, so edits from the chart UI
 * and from handle calls are reported the same way. Returns an unsubscribe.
 */
export function watchStoreEvents(
  stores: EasyChartStores,
  emitter: EventEmitter,
  source: SourceTracker,
  valuesOf: (drawing: Drawing) => DrawingValues
): () => void {
  let activeIds = stores.indicators.getState().activeIndicators
  let inputsById = stores.indicatorInputs.getState().byId
  let stylesById = stores.indicatorStyles.getState().byId
  let drawings = stores.drawings.getState().drawings

  const offIndicators = stores.indicators.subscribe((state) => {
    if (state.activeIndicators === activeIds) return
    const prev = new Set(activeIds)
    const next = new Set(state.activeIndicators)
    activeIds = state.activeIndicators
    const from = source.current()
    for (const id of prev) {
      if (!next.has(id)) emitter.emit('indicatorRemoved', { id, type: catalogIdOf(id), source: from })
    }
    for (const id of next) {
      if (!prev.has(id)) emitter.emit('indicatorAdded', indicatorEventOf(stores, id, from))
    }
  })

  const changedIndicators = (
    prev: Record<string, unknown>,
    next: Record<string, unknown>
  ): void => {
    const from = source.current()
    for (const id of activeIds) {
      if (prev[id] !== next[id]) emitter.emit('indicatorChanged', indicatorEventOf(stores, id, from))
    }
  }

  const offInputs = stores.indicatorInputs.subscribe((state) => {
    if (state.byId === inputsById) return
    const prev = inputsById
    inputsById = state.byId
    changedIndicators(prev, state.byId)
  })

  const offStyles = stores.indicatorStyles.subscribe((state) => {
    if (state.byId === stylesById) return
    const prev = stylesById
    stylesById = state.byId
    changedIndicators(prev, state.byId)
  })

  const offDrawings = stores.drawings.subscribe((state) => {
    if (state.drawings === drawings) return
    const prev = new Map(drawings.map((drawing) => [drawing.id, drawing]))
    drawings = state.drawings
    const from = source.current()
    for (const drawing of state.drawings) {
      const before = prev.get(drawing.id)
      prev.delete(drawing.id)
      if (!before) {
        emitter.emit('drawingCreated', { drawing, values: valuesOf(drawing), source: from })
      } else if (before !== drawing) {
        emitter.emit('drawingChanged', { drawing, values: valuesOf(drawing), source: from })
      }
    }
    for (const drawing of prev.values()) emitter.emit('drawingRemoved', { drawing, source: from })
  })

  return () => {
    offIndicators()
    offInputs()
    offStyles()
    offDrawings()
  }
}
