import { describe, expect, it } from 'vitest'
import { lineOverlayCanPatch, lineOverlayCursor } from './overlaySeriesUpdate'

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
})
