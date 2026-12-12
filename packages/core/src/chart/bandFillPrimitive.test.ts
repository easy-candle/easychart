import { describe, expect, it } from 'vitest'
import { alignBandBars } from './bandFillPrimitive'

describe('alignBandBars', () => {
  it('pairs plots by time and keeps a per-bar color', () => {
    expect(
      alignBandBars(
        [
          { time: 1, value: 10 },
          { time: 2, value: 12 },
          { time: 3, value: 9 }
        ],
        [
          { time: 1, value: 8 },
          { time: 3, value: 11 }
        ],
        'rgba(33, 150, 243, 0.05)',
        [{ time: 3, color: 'rgba(239, 154, 154, 0.2)' }]
      )
    ).toEqual([
      { time: 1, upper: 10, lower: 8, color: 'rgba(33, 150, 243, 0.05)' },
      { time: 3, upper: 11, lower: 9, color: 'rgba(239, 154, 154, 0.2)' }
    ])
  })

  it('paints gradients from segments or the fill, and breaks at gaps when asked', () => {
    const gradient = { topValue: 12, bottomValue: 8, topColor: '#00FF00', bottomColor: '#FF0000' }
    const own = { topValue: 1, bottomValue: 0, topColor: '#FFFFFF', bottomColor: '#000000' }
    const from = [
      { time: 1, value: 10 },
      { time: 2, value: Number.NaN },
      { time: 3, value: 9 },
      { time: 4, value: 9 }
    ]
    const to = from.map((point) => ({ time: point.time, value: 8 }))
    const bars = alignBandBars(from, to, 'blue', [{ time: 4, color: 'red', gradient: own }], {
      gradient,
      breakAtGaps: true
    })
    expect(bars).toEqual([
      { time: 1, upper: 10, lower: 8, color: 'blue', gradient },
      { time: 3, upper: 9, lower: 8, color: 'blue', gradient, breakBefore: true },
      { time: 4, upper: 9, lower: 8, color: 'red', gradient: own }
    ])
    // Without breakAtGaps the fill joins across the missing bar.
    expect(alignBandBars(from, to, 'blue').some((bar) => bar.breakBefore)).toBe(false)
  })
})
