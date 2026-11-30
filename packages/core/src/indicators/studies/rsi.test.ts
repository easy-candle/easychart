import type { Candle } from '../../candleUtils'
import { RSI } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { buildOverlays, getIndicator } from '../../indicators'
import { definition } from './rsi'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 100 + Math.sin(i / 2) * 8
    return {
      time: 1_700_000_000 + i * 60,
      open: close - 0.4,
      high: close + 1,
      low: close - 1,
      close
    }
  })
}

describe('rsi', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(10)).plots[0]?.data).toEqual([])
    expect(buildOverlays(candles(10), ['rsi'])).toEqual([])
  })

  it('stamps the first value on the candle that completes the period', () => {
    const bars = candles(40)
    const rsi = new RSI(14)
    let index = -1
    let value = Number.NaN
    bars.forEach((bar, i) => {
      rsi.add(bar.close)
      if (index < 0 && rsi.isStable) {
        const result = rsi.getResult()
        if (result != null) {
          index = i
          value = result
        }
      }
    })
    const overlay = definition.compute(bars)
    expect(overlay.pane).toBe('oscillator')
    expect(overlay.scale).toEqual({ min: 0, max: 100 })
    expect(overlay.plots.find((plot) => plot.id === 'rsi')?.data[0]).toMatchObject({
      time: bars[index].time,
      value
    })
    expect(overlay.levels.map((level) => level.value)).toEqual([70, 30])
    expect(overlay.fills[0]?.color).toBe('rgba(126, 87, 194, 0.1)')
    expect(getIndicator('rsi')?.group).toBe('Oscillators')
  })

  it('changes the series when the period is not the default', () => {
    const bars = candles(40)
    const defaults = definition.compute(bars)
    expect(definition.compute(bars, { period: 14 })).toEqual(defaults)
    expect(definition.compute(bars, { period: 7 })).not.toEqual(defaults)
  })
})
