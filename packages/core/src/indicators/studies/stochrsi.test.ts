import type { Candle } from '../../candleUtils'
import { StochasticRSI } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { definition } from './stochrsi'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 80 + Math.sin(i / 4) * 10 + i * 0.05
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 0.8,
      low: close - 0.8,
      close
    }
  })
}

describe('stochrsi', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(20)).plots.every((plot) => plot.data.length === 0)).toBe(true)
  })

  it('stamps smoothed %K and %D on a 0–100 scale', () => {
    const bars = candles(80)
    const oscillator = new StochasticRSI(14)
    let index = -1
    let k = Number.NaN
    bars.forEach((bar, i) => {
      oscillator.add(bar.close)
      if (index < 0 && oscillator.smoothing.k.isStable && oscillator.smoothing.d.isStable) {
        const result = oscillator.smoothing.k.getResult()
        if (result != null) {
          index = i
          k = result * 100
        }
      }
    })
    const overlay = definition.compute(bars)
    const point = overlay.plots.find((plot) => plot.id === 'k')?.data[0]
    expect(point?.time).toBe(bars[index].time)
    expect(point?.value).toBeCloseTo(k)
    expect(point?.value ?? -1).toBeGreaterThanOrEqual(0)
    expect(point?.value ?? 101).toBeLessThanOrEqual(100)
    expect(overlay.scale).toEqual({ min: 0, max: 100 })
    expect(overlay.levels.map((level) => level.value)).toEqual([80, 20])
  })

  it('changes the series when the period is not the default', () => {
    const bars = candles(80)
    const defaults = definition.compute(bars)
    expect(definition.compute(bars, { period: 14, k: 3, d: 3 })).toEqual(defaults)
    expect(definition.compute(bars, { period: 7 })).not.toEqual(defaults)
    expect(definition.compute(bars, { k: 1 })).not.toEqual(defaults)
  })
})
