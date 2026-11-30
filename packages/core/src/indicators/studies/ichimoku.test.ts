import type { Candle } from '../../candleUtils'
import { describe, expect, it } from 'vitest'
import { definition } from './ichimoku'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 100 + i * 0.3
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 1,
      low: close - 1,
      close
    }
  })
}

describe('ichimoku', () => {
  it('returns no spans when there are not enough bars', () => {
    const overlay = definition.compute(candles(40))
    expect(overlay.plots.find((plot) => plot.id === 'spanA')?.data).toEqual([])
  })

  it('displaces Senkou spans and Chikou by 26 bars', () => {
    const bars = candles(90)
    const overlay = definition.compute(bars)
    const tenkan = overlay.plots.find((plot) => plot.id === 'tenkan')?.data ?? []
    const spanA = overlay.plots.find((plot) => plot.id === 'spanA')?.data ?? []
    const chikou = overlay.plots.find((plot) => plot.id === 'chikou')?.data ?? []
    expect(tenkan.length).toBeGreaterThan(0)
    expect(spanA.length).toBeGreaterThan(0)
    const origin = bars.findIndex((bar) => bar.time === tenkan[0]?.time)
    expect(origin).toBeGreaterThanOrEqual(0)
    expect(spanA[0]?.time).toBe(bars[origin + 26]?.time)
    expect(chikou[0]?.time).toBe(bars[0]?.time)
    expect(chikou[0]?.value).toBe(bars[26]?.close)
    const cloud = overlay.fills[0]
    expect(cloud?.segments?.length).toBe(spanA.length)
    expect(cloud?.segments?.every((segment) => segment.color === 'rgba(165, 214, 167, 0.2)' || segment.color === 'rgba(239, 154, 154, 0.2)')).toBe(true)
  })

  it('changes Tenkan when the tenkan period input changes', () => {
    const bars = candles(90)
    const baseline = definition.compute(bars)
    const explicit = definition.compute(bars, { tenkan: 9, kijun: 26, senkou: 52, displacement: 26 })
    const changed = definition.compute(bars, { tenkan: 5 })
    const tenkan = (overlay: ReturnType<typeof definition.compute>) =>
      overlay.plots.find((plot) => plot.id === 'tenkan')?.data
    expect(tenkan(explicit)).toEqual(tenkan(baseline))
    expect(tenkan(changed)?.length).toBeGreaterThan(0)
    expect(tenkan(changed)).not.toEqual(tenkan(baseline))
  })
})
