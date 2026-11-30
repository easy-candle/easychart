import type { Candle } from '../../candleUtils'
import { PSAR } from 'trading-signals'
import { describe, expect, it } from 'vitest'
import { definition } from './psar'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 10 + i * 0.2
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 0.4,
      low: close - 0.3,
      close
    }
  })
}

describe('psar', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(1)).plots[0]?.data).toEqual([])
  })

  it('emits dot points on the candle that completes the first SAR', () => {
    const bars = candles(20)
    const indicator = new PSAR({ accelerationStep: 0.02, accelerationMax: 0.2 })
    let index = -1
    let value = Number.NaN
    bars.forEach((bar, i) => {
      indicator.add(bar)
      if (index < 0 && indicator.isStable) {
        const result = indicator.getResult()
        if (result != null) {
          index = i
          value = result
        }
      }
    })
    const overlay = definition.compute(bars)
    const plot = overlay.plots[0]
    expect(plot?.kind).toBe('dots')
    expect(plot?.data[0]).toEqual({ time: bars[index].time, value })
    expect(plot?.data.length).toBeGreaterThan(0)
    expect(overlay.pane).toBe('price')
  })

  it('changes the dots when the step input changes', () => {
    const bars = candles(20)
    const baseline = definition.compute(bars)
    const explicit = definition.compute(bars, { step: 0.02, max: 0.2 })
    const changed = definition.compute(bars, { step: 0.05 })
    expect(explicit.plots[0]?.data).toEqual(baseline.plots[0]?.data)
    expect(changed.plots[0]?.data.length).toBeGreaterThan(0)
    expect(changed.plots[0]?.data).not.toEqual(baseline.plots[0]?.data)
  })
})
