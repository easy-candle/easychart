import type { Candle } from '../../candleUtils'
import { CCI } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { definition } from './cci'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 40 + Math.sin(i / 2) * 5
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 1.4,
      low: close - 1.1,
      close
    }
  })
}

describe('cci', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(10)).plots[0]?.data).toEqual([])
  })

  it('stamps the first value on the candle that completes the period', () => {
    const bars = candles(40)
    const cci = new CCI(20)
    let index = -1
    let value = Number.NaN
    bars.forEach((bar, i) => {
      cci.add(bar)
      if (index < 0 && cci.isStable) {
        const result = cci.getResult()
        if (result != null) {
          index = i
          value = result
        }
      }
    })
    const overlay = definition.compute(bars)
    expect(overlay.plots[0]?.data[0]).toMatchObject({ time: bars[index].time, value })
    expect(overlay.levels.map((level) => level.value)).toEqual([100, -100])
    expect(overlay.scale).toBeUndefined()
  })

  it('changes the series when the period is not the default', () => {
    const bars = candles(40)
    const defaults = definition.compute(bars)
    expect(definition.compute(bars, { period: 20 })).toEqual(defaults)
    expect(definition.compute(bars, { period: 10 })).not.toEqual(defaults)
  })
})
