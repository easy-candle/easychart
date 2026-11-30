import type { Candle } from '../../candleUtils'
import { ATR } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { definition } from './atr'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 1.2 + i * 0.01
    return {
      time: 1_700_000_000 + i * 60,
      open: close - 0.002,
      high: close + 0.004,
      low: close - 0.003,
      close
    }
  })
}

describe('atr', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(5)).plots[0]?.data).toEqual([])
  })

  it('stamps the first value on the candle that completes the period', () => {
    const bars = candles(30)
    const atr = new ATR(14)
    let index = -1
    let value = Number.NaN
    bars.forEach((bar, i) => {
      atr.add(bar)
      if (index < 0 && atr.isStable) {
        const result = atr.getResult()
        if (result != null) {
          index = i
          value = result
        }
      }
    })
    const overlay = definition.compute(bars)
    expect(overlay.pane).toBe('oscillator')
    expect(overlay.scale).toBeUndefined()
    expect(overlay.plots[0]?.data[0]).toMatchObject({ time: bars[index].time, value })
    expect(overlay.levels).toEqual([])
  })

  it('changes the series when the length is not the default', () => {
    const bars = candles(30)
    const base = definition.compute(bars)
    const shorter = definition.compute(bars, { period: 5 })
    expect(definition.inputs).toEqual([
      expect.objectContaining({
        key: 'period',
        label: 'ATR length',
        type: 'number',
        defaultValue: 14
      })
    ])
    expect(shorter.plots[0]?.data[0]?.time).toBe(bars[4].time)
    expect(shorter.plots[0]?.data.length).toBeGreaterThan(base.plots[0]?.data.length ?? 0)
    expect(definition.compute(bars, { period: 14 })).toEqual(base)
  })
})
