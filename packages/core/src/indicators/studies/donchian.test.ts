import type { Candle } from '../../candleUtils'
import { describe, expect, it } from 'vitest'
import { definition } from './donchian'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 50 + i
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + (i % 5),
      low: close - (i % 3),
      close
    }
  })
}

describe('donchian', () => {
  it('returns empty plots when there are not enough bars', () => {
    expect(definition.compute(candles(19)).plots.every((plot) => plot.data.length === 0)).toBe(true)
  })

  it('stamps the first channel on the candle that completes the period', () => {
    const bars = candles(25)
    const overlay = definition.compute(bars)
    const window = bars.slice(0, 20)
    const high = Math.max(...window.map((bar) => bar.high))
    const low = Math.min(...window.map((bar) => bar.low))
    expect(overlay.plots.find((plot) => plot.id === 'upper')?.data[0]).toEqual({
      time: bars[19].time,
      value: high
    })
    expect(overlay.plots.find((plot) => plot.id === 'lower')?.data[0]).toEqual({
      time: bars[19].time,
      value: low
    })
    expect(overlay.plots.find((plot) => plot.id === 'basis')?.data[0]?.value).toBeCloseTo(
      (high + low) / 2
    )
  })

  it('uses the period from settings when it is not the default', () => {
    const bars = candles(25)
    const overlay = definition.compute(bars, { period: 5 })
    const window = bars.slice(0, 5)
    const high = Math.max(...window.map((bar) => bar.high))
    const low = Math.min(...window.map((bar) => bar.low))
    expect(definition.inputs).toEqual([
      expect.objectContaining({ key: 'period', type: 'number', defaultValue: 20 })
    ])
    expect(overlay.plots.find((plot) => plot.id === 'upper')?.data[0]).toEqual({
      time: bars[4].time,
      value: high
    })
    expect(overlay.plots.find((plot) => plot.id === 'lower')?.data[0]).toEqual({
      time: bars[4].time,
      value: low
    })
    expect(definition.compute(bars, { period: 20 })).toEqual(definition.compute(bars))
  })
})
