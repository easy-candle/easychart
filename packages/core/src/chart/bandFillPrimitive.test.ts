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
})
