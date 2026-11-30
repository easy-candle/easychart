import type { Candle } from '../../candleUtils'
import { describe, expect, it } from 'vitest'
import { definition } from './willr'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 20 + (i % 7)
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 2,
      low: close - 1,
      close
    }
  })
}

describe('willr', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(13)).plots[0]?.data).toEqual([])
  })

  it('stamps the first value on the candle that completes the period', () => {
    const bars = candles(20)
    const window = bars.slice(0, 14)
    const highest = Math.max(...window.map((bar) => bar.high))
    const lowest = Math.min(...window.map((bar) => bar.low))
    const close = window[13]?.close ?? 0
    const expected = ((highest - close) / (highest - lowest)) * -100
    const overlay = definition.compute(bars)
    expect(overlay.scale).toEqual({ min: -100, max: 0 })
    expect(overlay.plots[0]?.data[0]).toEqual({ time: bars[13].time, value: expected })
    expect(overlay.levels.map((level) => level.value)).toEqual([-20, -80])
  })

  it('changes the series when the period is not the default', () => {
    const bars = candles(20)
    const defaults = definition.compute(bars)
    expect(definition.compute(bars, { period: 14 })).toEqual(defaults)
    expect(definition.compute(bars, { period: 5 })).not.toEqual(defaults)
  })
})
