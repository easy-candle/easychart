import type { Candle } from '../../candleUtils'
import { describe, expect, it } from 'vitest'
import { buildOverlays } from '../../indicators'
import { definition } from './vwap'

function candles(count: number, volume?: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 10 + i
    const bar: Candle = {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 2,
      low: close - 1,
      close
    }
    if (volume != null) bar.volume = volume + i
    return bar
  })
}

describe('vwap', () => {
  it('returns empty when any bar has no volume', () => {
    expect(definition.compute(candles(5)).plots[0]?.data).toEqual([])
    const partial = candles(5, 10)
    partial[2] = { ...partial[2], volume: undefined }
    expect(definition.compute(partial).plots[0]?.data).toEqual([])
    expect(buildOverlays(candles(5), ['vwap'])).toEqual([])
  })

  it('stamps the first value on the first candle that has volume', () => {
    const bars = candles(4, 10)
    const overlay = definition.compute(bars)
    const first = bars[0]
    expect(first).toBeTruthy()
    if (!first || first.volume == null) return
    const typical = (first.high + first.low + first.close) / 3
    expect(overlay.plots[0]?.data[0]).toEqual({ time: first.time, value: typical })
    expect(overlay.plots[0]?.data).toHaveLength(4)
    expect(overlay.plots[0]?.style.color).toBe('#2962FF')
  })
})
