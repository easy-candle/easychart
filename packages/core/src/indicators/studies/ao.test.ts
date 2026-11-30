import type { Candle } from '../../candleUtils'
import { describe, expect, it } from 'vitest'
import { definition } from './ao'

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 40 + Math.sin(i / 3) * 6
    return {
      time: 1_700_000_000 + i * 60,
      open: close,
      high: close + 1,
      low: close - 1,
      close
    }
  })
}

describe('ao', () => {
  it('returns empty when there are not enough bars', () => {
    expect(definition.compute(candles(20)).plots[0]?.data).toEqual([])
  })

  it('gives every histogram bar a role', () => {
    const overlay = definition.compute(candles(50))
    const bars = overlay.plots[0]?.data ?? []
    expect(bars.length).toBeGreaterThan(0)
    expect(overlay.plots[0]?.kind).toBe('histogram')
    expect(bars.every((point) => point.role === 'growAbove' || point.role === 'fallAbove' || point.role === 'growBelow' || point.role === 'fallBelow')).toBe(true)
  })

  it('changes the series when the fast length is not the default', () => {
    const bars = candles(50)
    const defaults = definition.compute(bars)
    expect(definition.compute(bars, { fast: 5, slow: 34 })).toEqual(defaults)
    expect(definition.compute(bars, { fast: 8 })).not.toEqual(defaults)
  })
})
