import type { Candle } from '../../candleUtils'
import { describe, expect, it } from 'vitest'
import {
  INDICATORS,
  LEGACY_EMA_ID,
  LEGACY_SMA_ID,
  MOVING_AVERAGE_EMA_INSTANCE,
  MOVING_AVERAGE_ID,
  buildOverlays,
  computeEma,
  computeSma,
  getIndicator,
  mergeIndicatorSettings,
  migrateActiveIndicatorIds,
  remapLegacyIndicatorStyleIds
} from '../../indicators'

function candlesFromCloses(closes: number[]): Candle[] {
  return closes.map((close, index) => ({
    time: 1_700_000_000 + index * 60,
    open: close,
    high: close,
    low: close,
    close
  }))
}

describe('Moving Average', () => {
  it('replaces SMA 20 and EMA 20 in the catalog', () => {
    const matches = INDICATORS.filter((indicator) => indicator.id === MOVING_AVERAGE_ID)
    expect(matches).toHaveLength(1)
    expect(matches[0]?.label).toBe('Moving Average')
    expect(INDICATORS.some((indicator) => indicator.id === LEGACY_SMA_ID || indicator.id === LEGACY_EMA_ID)).toBe(
      false
    )
    expect(getIndicator(MOVING_AVERAGE_ID)?.inputs).toEqual([
      {
        key: 'type',
        label: 'Type',
        type: 'select',
        defaultValue: 'simple',
        options: [
          { value: 'simple', label: 'Simple' },
          { value: 'exponential', label: 'Exponential' }
        ]
      },
      { key: 'period', label: 'Period', type: 'number', defaultValue: 20, min: 1, step: 1 }
    ])
  })

  it('uses simple period 20 until settings override them', () => {
    const definition = getIndicator(MOVING_AVERAGE_ID)
    expect(definition).toBeTruthy()
    if (!definition) return
    expect(mergeIndicatorSettings(definition)).toEqual({ type: 'simple', period: 20 })
    expect(mergeIndicatorSettings(definition, { period: 0, type: 'nope' })).toEqual({ type: 'simple', period: 1 })

    const closes = Array.from({ length: 25 }, (_, index) => index + 1)
    const candles = candlesFromCloses(closes)
    const overlays = buildOverlays(candles, [MOVING_AVERAGE_ID])
    expect(overlays.map((overlay) => overlay.id)).toEqual([MOVING_AVERAGE_ID])
    expect(overlays[0]?.type).toBe('study')
    if (overlays[0]?.type !== 'study') return
    const simple = computeSma(candles, { period: 20 })
    expect(overlays[0].plots[0]?.data).toEqual(simple)
  })

  it('recalculates each instance from its own type and period', () => {
    const closes = [1, 1, 1, 100, 1, 1]
    const candles = candlesFromCloses(closes)
    const overlays = buildOverlays(candles, [MOVING_AVERAGE_ID, MOVING_AVERAGE_EMA_INSTANCE], {
      [MOVING_AVERAGE_ID]: { type: 'simple', period: 3 },
      [MOVING_AVERAGE_EMA_INSTANCE]: { type: 'exponential', period: 3 }
    })
    expect(overlays.map((overlay) => overlay.id)).toEqual([MOVING_AVERAGE_ID, MOVING_AVERAGE_EMA_INSTANCE])
    const simple = overlays[0]
    const exponential = overlays[1]
    expect(simple?.type).toBe('study')
    expect(exponential?.type).toBe('study')
    if (simple?.type !== 'study' || exponential?.type !== 'study') return
    expect(simple.plots[0]?.data).toEqual(computeSma(candles, { period: 3 }))
    expect(exponential.plots[0]?.data).toEqual(computeEma(candles, { period: 3 }))
    expect(simple.plots[0]?.data).not.toEqual(exponential.plots[0]?.data)
  })

  it('migrates saved SMA and EMA ids onto Moving Average', () => {
    expect(migrateActiveIndicatorIds(['rsi', LEGACY_SMA_ID])).toEqual({
      ids: ['rsi', MOVING_AVERAGE_ID],
      changed: true,
      inputs: { [MOVING_AVERAGE_ID]: { type: 'simple', period: 20 } }
    })
    expect(migrateActiveIndicatorIds([LEGACY_EMA_ID, 'sessions'])).toEqual({
      ids: [MOVING_AVERAGE_ID, 'sessions'],
      changed: true,
      inputs: { [MOVING_AVERAGE_ID]: { type: 'exponential', period: 20 } }
    })
    expect(migrateActiveIndicatorIds([LEGACY_EMA_ID, LEGACY_SMA_ID])).toEqual({
      ids: [MOVING_AVERAGE_EMA_INSTANCE, MOVING_AVERAGE_ID],
      changed: true,
      inputs: {
        [MOVING_AVERAGE_EMA_INSTANCE]: { type: 'exponential', period: 20 },
        [MOVING_AVERAGE_ID]: { type: 'simple', period: 20 }
      }
    })
    expect(migrateActiveIndicatorIds(['rsi'])).toEqual({ ids: ['rsi'], changed: false, inputs: {} })
  })

  it('moves saved SMA and EMA style overrides onto the migrated ids', () => {
    const sma = { plots: { ma: { color: '#38bdf8' } }, fills: {}, levels: {} }
    const ema = { plots: { ma: { color: '#f472b6' } }, fills: {}, levels: {} }
    expect(remapLegacyIndicatorStyleIds({ [LEGACY_SMA_ID]: sma, [LEGACY_EMA_ID]: ema })).toEqual({
      [MOVING_AVERAGE_ID]: sma,
      [MOVING_AVERAGE_EMA_INSTANCE]: ema
    })
    expect(remapLegacyIndicatorStyleIds({ [LEGACY_EMA_ID]: ema })).toEqual({
      [MOVING_AVERAGE_ID]: ema
    })
  })
})
