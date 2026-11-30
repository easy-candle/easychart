import { describe, expect, it } from 'vitest'
import { memoryStorage } from '../storage'
import { createIndicatorInputStore } from './indicatorInputs'
import {
  commitIndicatorMigration,
  createIndicatorsStore,
  removeIndicator,
  toggleCatalogIndicator
} from './indicators'
import { createSessionIndicatorStore } from './sessionIndicator'

function setup(initial: string[] = []) {
  return {
    indicators: createIndicatorsStore(initial),
    inputs: createIndicatorInputStore(memoryStorage())
  }
}

describe('indicators store', () => {
  it('toggles known ids and ignores unknown ones', () => {
    const { indicators } = setup()
    indicators.getState().toggleIndicator('rsi')
    expect(indicators.getState().activeIndicators).toEqual(['rsi'])
    indicators.getState().toggleIndicator('not-an-indicator')
    expect(indicators.getState().activeIndicators).toEqual(['rsi'])
    indicators.getState().toggleIndicator('rsi')
    expect(indicators.getState().activeIndicators).toEqual([])
  })

  it('migrates legacy ids and seeds their inputs', () => {
    const { indicators, inputs } = setup(['sma20'])
    commitIndicatorMigration(indicators, inputs)
    const ids = indicators.getState().activeIndicators
    expect(ids).not.toContain('sma20')
    expect(ids).toHaveLength(1)
    expect(inputs.getState().byId[ids[0]]).toBeDefined()
  })

  it('toggleCatalogIndicator removes every instance of a catalog entry', () => {
    const { indicators, inputs } = setup(['rsi', 'rsi::2', 'macd'])
    toggleCatalogIndicator(indicators, inputs, 'rsi')
    expect(indicators.getState().activeIndicators).toEqual(['macd'])
    toggleCatalogIndicator(indicators, inputs, 'rsi')
    expect(indicators.getState().activeIndicators).toEqual(['macd', 'rsi'])
  })

  it('removeIndicator drops one instance', () => {
    const { indicators, inputs } = setup(['rsi', 'rsi::2'])
    removeIndicator(indicators, inputs, 'rsi::2')
    expect(indicators.getState().activeIndicators).toEqual(['rsi'])
  })
})

describe('session indicator store', () => {
  it('persists edits and reloads them', () => {
    const storage = memoryStorage()
    const store = createSessionIndicatorStore(storage)
    store.getState().setSkipWeekends(false)
    store.getState().setSession('tokyo', { enabled: false })
    const reloaded = createSessionIndicatorStore(storage).getState().settings
    expect(reloaded.skipWeekends).toBe(false)
    expect(reloaded.sessions.find((s) => s.id === 'tokyo')?.enabled).toBe(false)
  })

  it('reset restores the defaults', () => {
    const store = createSessionIndicatorStore(memoryStorage())
    store.getState().setSkipWeekends(false)
    store.getState().reset()
    expect(store.getState().settings.skipWeekends).toBe(true)
  })
})
