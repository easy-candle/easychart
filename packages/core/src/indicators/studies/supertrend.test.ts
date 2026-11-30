import type { Candle } from '../../candleUtils'
import { SuperTrend } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { definition } from './supertrend'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 50 + Math.sin(i / 5) * 4 + i * 0.15
    return {
      time: 1_700_000_000 + i * 60,
      open: close - 0.2,
      high: close + 0.8,
      low: close - 0.7,
      close
    }
  })
}

describe('supertrend', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(5)).plots[0]?.data).toEqual([])
  })

  it('stamps up and down roles on the price pane', () => {
    const bars = candles(40)
    const indicator = new SuperTrend({ interval: 10, multiplier: 3 })
    let index = -1
    let value = Number.NaN
    bars.forEach((bar, i) => {
      indicator.add(bar)
      if (index < 0 && indicator.isStable) {
        const result = indicator.getResult()
        if (result) {
          index = i
          value = result.supertrend
        }
      }
    })
    const overlay = definition.compute(bars)
    const plot = overlay.plots[0]
    expect(overlay.pane).toBe('price')
    expect(plot?.data[0]).toMatchObject({ time: bars[index].time, value })
    expect(plot?.data.every((point) => point.role === 'up' || point.role === 'down')).toBe(true)
    expect(plot?.downColor).toBe('#EF5350')
    expect(plot?.style.color).toBe('#26A69A')
  })

  it('changes the line when the multiplier input changes', () => {
    const bars = candles(40)
    const baseline = definition.compute(bars)
    const explicit = definition.compute(bars, { period: 10, multiplier: 3 })
    const changed = definition.compute(bars, { multiplier: 1 })
    expect(explicit.plots[0]?.data).toEqual(baseline.plots[0]?.data)
    expect(changed.plots[0]?.data.length).toBeGreaterThan(0)
    expect(changed.plots[0]?.data).not.toEqual(baseline.plots[0]?.data)
  })
})
