import type { Candle } from '../../candleUtils'
import { Aroon } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { definition } from './aroon'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 30 + Math.sin(i / 3) * 4
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + (i % 4),
      low: close - (i % 3),
      close
    }
  })
}

describe('aroon', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(14)).plots.every((plot) => plot.data.length === 0)).toBe(true)
  })

  it('stamps up and down on the candle that completes the period', () => {
    const bars = candles(30)
    const aroon = new Aroon(14)
    let index = -1
    let up = Number.NaN
    bars.forEach((bar, i) => {
      aroon.add(bar)
      if (index < 0 && aroon.isStable) {
        const result = aroon.getResult()
        if (result) {
          index = i
          up = result.aroonUp
        }
      }
    })
    const overlay = definition.compute(bars)
    expect(overlay.scale).toEqual({ min: 0, max: 100 })
    expect(overlay.plots.find((plot) => plot.id === 'up')?.data[0]).toMatchObject({
      time: bars[index].time,
      value: up
    })
    expect(overlay.plots.map((plot) => plot.style.color)).toEqual(['#2962FF', '#FF6D00'])
  })

  it('changes the series when the period is not the default', () => {
    const bars = candles(30)
    const defaults = definition.compute(bars)
    expect(definition.compute(bars, { period: 14 })).toEqual(defaults)
    expect(definition.compute(bars, { period: 7 })).not.toEqual(defaults)
  })
})
