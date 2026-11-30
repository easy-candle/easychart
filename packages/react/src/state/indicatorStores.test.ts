import { describe, expect, it } from 'vitest'
import { LEGACY_SMA_ID, MOVING_AVERAGE_ID } from '@easy-candle/easychart-core/indicators'
import { memoryStorage, STORAGE_KEYS } from '../storage'
import { createIndicatorInputStore } from './indicatorInputs'
import { createIndicatorStyleStore, mergedPlotStyle } from './indicatorStyles'

describe('createIndicatorInputStore', () => {
  it('sanitizes stored inputs', () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.indicatorInputs]: { rsi: { period: 14, bad: { nested: true } }, empty: {} }
    })
    expect(createIndicatorInputStore(storage).getState().byId).toEqual({ rsi: { period: 14 } })
  })

  it('seeds only instances without overrides', () => {
    const storage = memoryStorage()
    const store = createIndicatorInputStore(storage)
    store.getState().setValue('ma', 'period', 50)
    store.getState().seed({ ma: { period: 20 }, 'ma::ema': { type: 'exponential' } })
    expect(store.getState().byId).toEqual({
      ma: { period: 50 },
      'ma::ema': { type: 'exponential' }
    })
    expect(storage.snapshot()[STORAGE_KEYS.indicatorInputs]).toEqual(store.getState().byId)
  })
})

describe('createIndicatorStyleStore', () => {
  it('moves legacy SMA styles onto Moving Average and saves the result', () => {
    const plots = { ma: { color: '#ff0000' } }
    const storage = memoryStorage({
      [STORAGE_KEYS.indicatorStyles]: { [LEGACY_SMA_ID]: { plots, fills: {}, levels: {} } }
    })
    const store = createIndicatorStyleStore(storage)
    expect(Object.keys(store.getState().byId)).toEqual([MOVING_AVERAGE_ID])
    expect(storage.snapshot()[STORAGE_KEYS.indicatorStyles]).toEqual(store.getState().byId)
  })

  it('merges plot overrides over the study defaults', () => {
    const store = createIndicatorStyleStore(memoryStorage())
    store.getState().setPlot('rsi', 'rsi', { color: '#00ff00', lineWidth: 3 })
    const merged = mergedPlotStyle(store.getState().byId, 'rsi', {
      id: 'rsi',
      style: { color: '#ffffff', lineWidth: 1, lineStyle: 0 }
    })
    expect(merged.style).toMatchObject({ color: '#00ff00', lineWidth: 3, lineStyle: 0 })
  })
})
