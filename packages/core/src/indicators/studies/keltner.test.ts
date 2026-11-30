import type { Candle } from '../../candleUtils'
import { KeltnerChannels } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { buildOverlays } from '../../indicators'
import { definition } from './keltner'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 100 + Math.sin(i / 2) * 3 + i * 0.2
    return {
      time: 1_700_000_000 + i * 60,
      open: close - 0.4,
      high: close + 1.5,
      low: close - 1.4,
      close
    }
  })
}

function firstStableIndex(bars: Candle[]): number {
  const channels = new KeltnerChannels({ emaInterval: 20, atrInterval: 10, multiplier: 2 })
  for (let index = 0; index < bars.length; index += 1) {
    const bar = bars[index]
    if (!bar) continue
    channels.add(bar)
    if (channels.isStable && channels.getResult() != null) return index
  }
  return -1
}

describe('keltner', () => {
  it('returns empty plots when there are not enough bars', () => {
    expect(definition.compute(candles(10)).plots.every((plot) => plot.data.length === 0)).toBe(true)
    expect(buildOverlays(candles(10), ['keltner'])).toEqual([])
  })

  it('stamps the first value on the candle that completes the period', () => {
    const bars = candles(40)
    const index = firstStableIndex(bars)
    expect(index).toBe(19)
    const overlay = definition.compute(bars)
    for (const plot of overlay.plots) {
      expect(plot.data[0]?.time).toBe(bars[index].time)
      expect(plot.data).toHaveLength(bars.length - index)
    }
    const basis = overlay.plots.find((plot) => plot.id === 'basis')?.data[0]?.value ?? 0
    const upper = overlay.plots.find((plot) => plot.id === 'upper')?.data[0]?.value ?? 0
    const lower = overlay.plots.find((plot) => plot.id === 'lower')?.data[0]?.value ?? 0
    expect(upper).toBeGreaterThanOrEqual(basis)
    expect(lower).toBeLessThanOrEqual(basis)
  })

  it('changes the channel when the multiplier or period is not the default', () => {
    const bars = candles(40)
    const base = definition.compute(bars)
    const wider = definition.compute(bars, { multiplier: 4 })
    const faster = definition.compute(bars, { period: 10 })
    const upperOf = (overlay: ReturnType<typeof definition.compute>) =>
      overlay.plots.find((plot) => plot.id === 'upper')?.data ?? []
    expect(definition.inputs).toEqual([
      expect.objectContaining({ key: 'period', type: 'number', defaultValue: 20 }),
      expect.objectContaining({ key: 'atrLength', type: 'number', defaultValue: 10 }),
      expect.objectContaining({ key: 'multiplier', type: 'number', defaultValue: 2 })
    ])
    expect(upperOf(wider)[0]?.value).toBeGreaterThan(upperOf(base)[0]?.value ?? 0)
    expect(upperOf(faster)[0]?.time).not.toBe(upperOf(base)[0]?.time)
    expect(definition.compute(bars, { period: 20, atrLength: 10, multiplier: 2 })).toEqual(base)
  })
})
