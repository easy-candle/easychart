import type { Candle } from '../../candleUtils'
import { StochasticOscillator } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { definition } from './stoch'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 50 + Math.sin(i / 3) * 6
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 1.5,
      low: close - 1.2,
      close
    }
  })
}

describe('stoch', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(10)).plots.every((plot) => plot.data.length === 0)).toBe(true)
  })

  it('stamps %K and %D on the candle that completes 14, 3, 3', () => {
    const bars = candles(40)
    const oscillator = new StochasticOscillator({ kPeriod: 14, kSlowingPeriod: 3, dPeriod: 3 })
    let index = -1
    let k = Number.NaN
    bars.forEach((bar, i) => {
      oscillator.add(bar)
      if (index < 0 && oscillator.isStable) {
        const result = oscillator.getResult()
        if (result) {
          index = i
          k = result.stochK
        }
      }
    })
    const overlay = definition.compute(bars)
    expect(overlay.scale).toEqual({ min: 0, max: 100 })
    expect(overlay.plots.find((plot) => plot.id === 'k')?.data[0]).toMatchObject({
      time: bars[index].time,
      value: k
    })
    expect(overlay.levels.map((level) => level.value)).toEqual([80, 20])
    expect(overlay.plots.map((plot) => plot.style.color)).toEqual(['#2962FF', '#FF6D00'])
  })

  it('changes the series when %K is not the default', () => {
    const bars = candles(40)
    const defaults = definition.compute(bars)
    expect(definition.compute(bars, { k: 14, smooth: 3, d: 3 })).toEqual(defaults)
    expect(definition.compute(bars, { k: 5 })).not.toEqual(defaults)
  })
})
