import { describe, expect, it } from 'vitest'
import { gapAwareRows, lineOverlayCanPatch, lineOverlayCursor, tailHasGap } from './overlaySeriesUpdate'

const line = [
  { time: 60, value: 1 },
  { time: 120, value: 2 },
  { time: 180, value: 3 }
]

describe('lineOverlayCanPatch', () => {
  it('patches the last point when the current bar changes', () => {
    const previous = lineOverlayCursor(line)
    const next = [...line.slice(0, -1), { time: 180, value: 4 }]
    expect(lineOverlayCanPatch(previous, next)).toBe(true)
  })

  it('patches one appended bar', () => {
    const previous = lineOverlayCursor(line)
    const next = [...line, { time: 240, value: 5 }]
    expect(lineOverlayCanPatch(previous, next)).toBe(true)
  })

  it('replaces the line when the window moves', () => {
    const previous = lineOverlayCursor(line)
    expect(lineOverlayCanPatch(previous, line.slice(1))).toBe(false)
    expect(lineOverlayCanPatch(previous, [{ time: 10, value: 1 }, ...line])).toBe(false)
    expect(lineOverlayCanPatch(null, line)).toBe(false)
  })

  it('replaces the line when earlier values change on the same times', () => {
    const previous = lineOverlayCursor(line)
    const rewritten = [
      { time: 60, value: 9 },
      { time: 120, value: 8 },
      { time: 180, value: 3 }
    ]
    expect(lineOverlayCanPatch(previous, rewritten)).toBe(false)
  })

  it('patches lines with gaps (NaN values)', () => {
    const gapped = [
      { time: 60, value: Number.NaN },
      { time: 120, value: 2 },
      { time: 180, value: Number.NaN }
    ]
    const previous = lineOverlayCursor(gapped)
    expect(lineOverlayCanPatch(previous, [...gapped.slice(0, 2), { time: 180, value: 4 }])).toBe(true)
    expect(lineOverlayCanPatch(previous, [...gapped, { time: 240, value: 5 }])).toBe(true)
  })
})

describe('gapAwareRows', () => {
  it('turns gaps into whitespace and hides the segment that would bridge them', () => {
    expect(
      gapAwareRows([
        { time: 1, value: 1, color: 'red' },
        { time: 2, value: 2 },
        { time: 3, value: Number.NaN },
        { time: 4, value: 4 },
        { time: 5, value: 5, color: 'blue' }
      ])
    ).toEqual([
      { time: 1, value: 1, color: 'red' },
      { time: 2, value: 2, color: 'rgba(0, 0, 0, 0)' },
      { time: 3 },
      { time: 4, value: 4 },
      { time: 5, value: 5, color: 'blue' }
    ])
  })

  it('tells when the tail of a line touches a gap', () => {
    expect(tailHasGap([{ value: 1 }, { value: 2 }])).toBe(false)
    expect(tailHasGap([{ value: 1 }, { value: Number.NaN }])).toBe(true)
    expect(tailHasGap([{ value: Number.NaN }, { value: 2 }])).toBe(true)
  })
})
