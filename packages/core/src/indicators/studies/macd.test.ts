import type { Candle } from '../../candleUtils'
import { EMA, MACD } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { definition } from './macd'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 100 + Math.sin(i / 4) * 5 + i * 0.1
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 0.6,
      low: close - 0.6,
      close
    }
  })
}

describe('macd', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(20)).plots.every((plot) => plot.data.length === 0)).toBe(true)
  })

  it('stamps the MACD line and a histogram role on each bar', () => {
    const bars = candles(60)
    const indicator = new MACD(new EMA(12), new EMA(26), new EMA(9))
    let index = -1
    let macd = Number.NaN
    bars.forEach((bar, i) => {
      indicator.add(bar.close)
      if (index < 0 && indicator.isStable) {
        const result = indicator.getResult()
        if (result) {
          index = i
          macd = result.macd
        }
      }
    })
    const overlay = definition.compute(bars)
    expect(overlay.plots.find((plot) => plot.id === 'macd')?.data[0]).toMatchObject({
      time: bars[index].time,
      value: macd
    })
    const histogram = overlay.plots.find((plot) => plot.id === 'histogram')?.data ?? []
    expect(histogram.length).toBeGreaterThan(0)
    expect(histogram.every((point) => point.role != null)).toBe(true)
    expect(overlay.levels[0]?.value).toBe(0)
  })

  it('changes the series when the signal length is not the default', () => {
    const bars = candles(60)
    const defaults = definition.compute(bars)
    expect(definition.compute(bars, { fast: 12, slow: 26, signal: 9 })).toEqual(defaults)
    expect(definition.compute(bars, { signal: 3 })).not.toEqual(defaults)
  })
})
