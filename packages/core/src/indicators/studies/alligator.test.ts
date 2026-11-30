import type { Candle } from '../../candleUtils'
import { Alligator } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { definition } from './alligator'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 1.1 + i * 0.01
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 0.002,
      low: close - 0.002,
      close
    }
  })
}

function alligator(): Alligator {
  return new Alligator({
    lipsInterval: 5,
    lipsShift: 3,
    teethInterval: 8,
    teethShift: 5,
    jawInterval: 13,
    jawShift: 8
  })
}

describe('alligator', () => {
  it('returns empty when there are not enough bars for the shifted lines', () => {
    expect(definition.compute(candles(20)).plots.every((plot) => plot.data.length === 0)).toBe(true)
  })

  it('stamps shifted lines on the later candle that completes them', () => {
    const bars = candles(40)
    const indicator = alligator()
    let index = -1
    let lips = Number.NaN
    for (let i = 0; i < bars.length; i += 1) {
      const bar = bars[i]
      if (!bar) continue
      indicator.add(bar)
      if (index < 0 && indicator.isStable) {
        const result = indicator.getResult()
        if (result) {
          index = i
          lips = result.lips
        }
      }
    }
    const overlay = definition.compute(bars)
    expect(index).toBe(indicator.getRequiredInputs() - 1)
    for (const plot of overlay.plots) {
      expect(plot.data[0]?.time).toBe(bars[index].time)
    }
    expect(overlay.plots.find((plot) => plot.id === 'lips')?.data[0]?.value).toBeCloseTo(lips)
    expect(overlay.plots.map((plot) => plot.style.color)).toEqual(['#26A69A', '#EF5350', '#2962FF'])
  })

  it('changes the lips line when the lips length input changes', () => {
    const bars = candles(40)
    const baseline = definition.compute(bars)
    const explicit = definition.compute(bars, {
      jawLength: 13,
      jawShift: 8,
      teethLength: 8,
      teethShift: 5,
      lipsLength: 5,
      lipsShift: 3
    })
    const changed = definition.compute(bars, { lipsLength: 3 })
    const lips = (overlay: ReturnType<typeof definition.compute>) =>
      overlay.plots.find((plot) => plot.id === 'lips')?.data
    expect(lips(explicit)).toEqual(lips(baseline))
    expect(lips(changed)?.length).toBeGreaterThan(0)
    expect(lips(changed)).not.toEqual(lips(baseline))
  })
})
