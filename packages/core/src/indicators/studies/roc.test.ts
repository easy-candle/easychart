import type { Candle } from '../../candleUtils'
import { describe, expect, it } from 'vitest'
import { definition } from './roc'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 100 + i
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 0.5,
      low: close - 0.5,
      close
    }
  })
}

describe('roc', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(9)).plots[0]?.data).toEqual([])
  })

  it('stamps percent change on the candle that completes the period', () => {
    const bars = candles(15)
    const close = bars[9]?.close ?? 0
    const previous = bars[0]?.close ?? 1
    const overlay = definition.compute(bars)
    expect(overlay.plots[0]?.data[0]).toEqual({
      time: bars[9].time,
      value: ((close - previous) / previous) * 100
    })
    expect(overlay.levels[0]?.value).toBe(0)
  })

  it('changes the series when the period is not the default', () => {
    const bars = candles(15)
    const defaults = definition.compute(bars)
    expect(definition.compute(bars, { period: 9 })).toEqual(defaults)
    expect(definition.compute(bars, { period: 5 })).not.toEqual(defaults)
  })
})
