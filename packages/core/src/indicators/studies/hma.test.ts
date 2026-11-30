import type { Candle } from '../../candleUtils'
import { HMA } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { definition } from './hma'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 20 + i * 0.5 + (i % 4)
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 0.4,
      low: close - 0.4,
      close
    }
  })
}

describe('hma', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(8)).plots[0]?.data).toEqual([])
  })

  it('stamps the first value on the candle that completes the period', () => {
    const bars = candles(30)
    const hma = new HMA(9)
    let index = -1
    let value = Number.NaN
    for (let i = 0; i < bars.length; i += 1) {
      const bar = bars[i]
      if (!bar) continue
      hma.add(bar.close)
      if (index < 0 && hma.isStable) {
        const result = hma.getResult()
        if (result != null) {
          index = i
          value = result
        }
      }
    }
    const line = definition.compute(bars).plots[0]?.data ?? []
    expect(index).toBeGreaterThanOrEqual(8)
    expect(line[0]?.time).toBe(bars[index].time)
    expect(line[0]?.value).toBeCloseTo(value)
    expect(line).toHaveLength(bars.length - index)
  })

  it('changes the line when the period input changes', () => {
    const bars = candles(30)
    const baseline = definition.compute(bars)
    const explicit = definition.compute(bars, { period: 9 })
    const changed = definition.compute(bars, { period: 4 })
    expect(explicit.plots[0]?.data).toEqual(baseline.plots[0]?.data)
    expect(changed.plots[0]?.data.length).toBeGreaterThan(0)
    expect(changed.plots[0]?.data).not.toEqual(baseline.plots[0]?.data)
  })
})
