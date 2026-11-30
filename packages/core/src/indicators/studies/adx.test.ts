import type { Candle } from '../../candleUtils'
import { ADX } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { definition } from './adx'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 100 + i * 0.4 + Math.sin(i / 2)
    return {
      time: 1_700_000_000 + i * 60,
      open: close - 0.3,
      high: close + 1.2,
      low: close - 0.8,
      close
    }
  })
}

describe('adx', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(10)).plots.every((plot) => plot.data.length === 0)).toBe(true)
  })

  it('stamps ADX on the candle that completes the smoothed period', () => {
    const bars = candles(60)
    const indicator = new ADX(14)
    let index = -1
    let value = Number.NaN
    bars.forEach((bar, i) => {
      indicator.add(bar)
      if (index < 0 && indicator.isStable) {
        const result = indicator.getResult()
        if (result != null) {
          index = i
          value = result
        }
      }
    })
    const overlay = definition.compute(bars)
    expect(overlay.plots.find((plot) => plot.id === 'adx')?.data[0]).toMatchObject({
      time: bars[index].time,
      value
    })
    expect(overlay.levels[0]?.value).toBe(20)
    expect(overlay.plots.map((plot) => plot.style.color)).toEqual(['#FF6D00', '#2962FF', '#EF5350'])
    const plus = overlay.plots.find((plot) => plot.id === 'plus')?.data ?? []
    expect(plus.length).toBeGreaterThan(0)
    expect(plus[0]?.value).toBeGreaterThanOrEqual(0)
  })

  it('changes the series when the period is not the default', () => {
    const bars = candles(60)
    const defaults = definition.compute(bars)
    expect(definition.compute(bars, { period: 14 })).toEqual(defaults)
    expect(definition.compute(bars, { period: 7 })).not.toEqual(defaults)
  })
})
