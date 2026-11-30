import type { Candle } from '../../candleUtils'
import { describe, expect, it } from 'vitest'
import { buildOverlays, getIndicator } from '../../indicators'
import { definition } from './bbands'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 100 + Math.sin(i / 3) * 4 + i * 0.15
    return {
      time: 1_700_000_000 + i * 60,
      open: close - 0.2,
      high: close + 1.2,
      low: close - 1.1,
      close
    }
  })
}

describe('bbands', () => {
  it('returns empty plots when there are not enough bars', () => {
    const overlay = definition.compute(candles(19))
    expect(overlay.plots.every((plot) => plot.data.length === 0)).toBe(true)
    expect(buildOverlays(candles(19), ['bbands'])).toEqual([])
  })

  it('stamps the first value on the candle that completes the period', () => {
    const bars = candles(30)
    const overlay = definition.compute(bars)
    const basis = overlay.plots.find((plot) => plot.id === 'basis')
    const upper = overlay.plots.find((plot) => plot.id === 'upper')
    const lower = overlay.plots.find((plot) => plot.id === 'lower')
    expect(basis?.data[0]?.time).toBe(bars[19].time)
    expect(upper?.data[0]?.time).toBe(bars[19].time)
    expect(lower?.data[0]?.time).toBe(bars[19].time)
    const window = bars.slice(0, 20).map((bar) => bar.close)
    const average = window.reduce((sum, close) => sum + close, 0) / window.length
    expect(basis?.data[0]?.value).toBeCloseTo(average)
    expect((upper?.data[0]?.value ?? 0) >= (basis?.data[0]?.value ?? 0)).toBe(true)
    expect((lower?.data[0]?.value ?? 0) <= (basis?.data[0]?.value ?? 0)).toBe(true)
    expect(overlay.fills[0]).toMatchObject({
      from: 'upper',
      to: 'lower',
      color: 'rgba(33, 150, 243, 0.05)'
    })
  })

  it('registers in the indicator library', () => {
    expect(getIndicator('bbands')).toMatchObject({
      id: 'bbands',
      group: 'Volatility',
      kind: 'study',
      color: '#FF6D00'
    })
    const overlays = buildOverlays(candles(30), ['sma20', 'bbands'])
    expect(overlays.map((overlay) => overlay.id)).toEqual(['sma20', 'bbands'])
    expect(overlays[1]?.type).toBe('study')
  })

  it('changes the bands when period or standard deviation is not the default', () => {
    const bars = candles(40)
    const base = definition.compute(bars)
    const wider = definition.compute(bars, { stdev: 3 })
    const faster = definition.compute(bars, { period: 10 })
    const upper = (overlay: ReturnType<typeof definition.compute>) =>
      overlay.plots.find((plot) => plot.id === 'upper')?.data ?? []
    expect(definition.inputs).toEqual([
      expect.objectContaining({ key: 'period', type: 'number', defaultValue: 20 }),
      expect.objectContaining({ key: 'stdev', type: 'number', defaultValue: 2 })
    ])
    expect(upper(wider)[0]?.value).toBeGreaterThan(upper(base)[0]?.value ?? 0)
    expect(upper(faster)[0]?.time).toBe(bars[9].time)
    expect(definition.compute(bars, { period: 20, stdev: 2 })).toEqual(base)
  })
})
