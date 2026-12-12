import { describe, expect, it } from 'vitest'
import {
  arrowHead,
  boxRect,
  clipSegment,
  curveSegments,
  extendRange,
  extendedSegment,
  labelLayout,
  lineFillPolygon,
  wrapText
} from './studyDrawingGeometry'

const pane = { left: 0, top: 0, right: 100, bottom: 100 }

describe('extendRange', () => {
  it('keeps the segment without extend', () => {
    expect(extendRange({ x: 0, y: 0 }, { x: 1, y: 1 })).toEqual([0, 1])
  })

  it('runs left and right by screen direction, whichever point comes first', () => {
    const a = { x: 10, y: 0 }
    const b = { x: 20, y: 0 }
    expect(extendRange(a, b, 'right')).toEqual([0, Infinity])
    expect(extendRange(a, b, 'left')).toEqual([-Infinity, 1])
    expect(extendRange(b, a, 'right')).toEqual([-Infinity, 1])
    expect(extendRange(b, a, 'left')).toEqual([0, Infinity])
    expect(extendRange(a, b, 'both')).toEqual([-Infinity, Infinity])
  })
})

describe('clipSegment', () => {
  it('keeps a segment inside the rect as it is', () => {
    expect(clipSegment({ x: 10, y: 10 }, { x: 90, y: 50 }, pane)).toEqual([
      { x: 10, y: 10 },
      { x: 90, y: 50 }
    ])
  })

  it('cuts a segment crossing the edges', () => {
    const clipped = clipSegment({ x: -50, y: 50 }, { x: 150, y: 50 }, pane)
    expect(clipped).toEqual([
      { x: 0, y: 50 },
      { x: 100, y: 50 }
    ])
  })

  it('returns null for a segment entirely outside', () => {
    expect(clipSegment({ x: 110, y: 10 }, { x: 200, y: 90 }, pane)).toBeNull()
    expect(clipSegment({ x: 10, y: -10 }, { x: 90, y: -1 }, pane)).toBeNull()
  })

  it('keeps a single point only when it is inside', () => {
    expect(clipSegment({ x: 5, y: 5 }, { x: 5, y: 5 }, pane)).toEqual([
      { x: 5, y: 5 },
      { x: 5, y: 5 }
    ])
    expect(clipSegment({ x: -5, y: 5 }, { x: -5, y: 5 }, pane)).toBeNull()
  })
})

describe('extendedSegment', () => {
  it('runs an extended line to the pane edges', () => {
    const a = { x: 40, y: 40 }
    const b = { x: 50, y: 50 }
    expect(extendedSegment(a, b, 'right', pane)).toEqual([a, { x: 100, y: 100 }])
    expect(extendedSegment(a, b, 'left', pane)).toEqual([{ x: 0, y: 0 }, b])
    expect(extendedSegment(a, b, 'both', pane)).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 100 }
    ])
  })

  it('shows an extended line whose points are both off screen', () => {
    // Both points left of the pane; extended right, the line crosses it.
    const segment = extendedSegment({ x: -30, y: 50 }, { x: -20, y: 50 }, 'right', pane)
    expect(segment).toEqual([
      { x: 0, y: 50 },
      { x: 100, y: 50 }
    ])
    expect(extendedSegment({ x: -30, y: 50 }, { x: -20, y: 50 }, 'none', pane)).toBeNull()
    expect(extendedSegment({ x: -30, y: 50 }, { x: -20, y: 50 }, 'left', pane)).toBeNull()
  })

  it('runs a vertical line the height of the pane when extended both ways', () => {
    expect(extendedSegment({ x: 30, y: 40 }, { x: 30, y: 60 }, 'both', pane)).toEqual([
      { x: 30, y: 0 },
      { x: 30, y: 100 }
    ])
  })

  it('drops an extended line that misses the pane', () => {
    // Heads up and right, away from the pane.
    expect(extendedSegment({ x: 50, y: -10 }, { x: 60, y: -20 }, 'right', pane)).toBeNull()
  })
})

describe('boxRect', () => {
  it('normalises corners', () => {
    expect(boxRect({ x: 60, y: 70 }, { x: 20, y: 30 }, 'none', pane)).toEqual({
      left: 20,
      top: 30,
      right: 60,
      bottom: 70
    })
  })

  it('runs extended sides past the pane edge', () => {
    expect(boxRect({ x: 20, y: 30 }, { x: 60, y: 70 }, 'right', pane)?.right).toBeGreaterThan(100)
    expect(boxRect({ x: 20, y: 30 }, { x: 60, y: 70 }, 'left', pane)?.left).toBeLessThan(0)
    const both = boxRect({ x: 20, y: 30 }, { x: 60, y: 70 }, 'both', pane)
    expect(both?.left).toBeLessThan(0)
    expect(both?.right).toBeGreaterThan(100)
  })

  it('returns null for a box outside the pane, unless extension brings it in', () => {
    expect(boxRect({ x: -60, y: 10 }, { x: -20, y: 20 }, 'none', pane)).toBeNull()
    expect(boxRect({ x: 10, y: 110 }, { x: 20, y: 120 }, 'both', pane)).toBeNull()
    expect(boxRect({ x: -60, y: 10 }, { x: -20, y: 20 }, 'right', pane)).not.toBeNull()
  })
})

describe('lineFillPolygon', () => {
  it('spans the two lines, the second walked back', () => {
    const polygon = lineFillPolygon(
      { a: { x: 10, y: 20 }, b: { x: 50, y: 20 } },
      { a: { x: 50, y: 60 }, b: { x: 10, y: 60 } },
      pane
    )
    expect(polygon).toEqual([
      { x: 10, y: 20 },
      { x: 50, y: 20 },
      { x: 50, y: 60 },
      { x: 10, y: 60 }
    ])
  })

  it('follows extension to the pane side', () => {
    const polygon = lineFillPolygon(
      { a: { x: 10, y: 20 }, b: { x: 50, y: 20 }, extend: 'right' },
      { a: { x: 10, y: 60 }, b: { x: 50, y: 60 }, extend: 'right' },
      pane
    )
    expect(polygon?.[1]?.x).toBeGreaterThan(100)
    expect(polygon?.[2]?.x).toBeGreaterThan(100)
  })

  it('returns null when the lines are off screen', () => {
    expect(
      lineFillPolygon(
        { a: { x: 200, y: 20 }, b: { x: 250, y: 20 } },
        { a: { x: 200, y: 60 }, b: { x: 250, y: 60 } },
        pane
      )
    ).toBeNull()
  })
})

describe('curveSegments', () => {
  it('passes through every point', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 10, y: 20 },
      { x: 20, y: 0 }
    ]
    const segments = curveSegments(points)
    expect(segments.map((segment) => segment.to)).toEqual(points.slice(1))
    const closed = curveSegments(points, true)
    expect(closed).toHaveLength(3)
    expect(closed[2]?.to).toEqual(points[0])
  })

  it('is empty for fewer than two points', () => {
    expect(curveSegments([{ x: 1, y: 1 }])).toEqual([])
  })
})

describe('wrapText', () => {
  const measure = (value: string): number => value.length * 10

  it('splits on new lines only without a width', () => {
    expect(wrapText('one two\nthree', measure)).toEqual(['one two', 'three'])
  })

  it('wraps between words and breaks long words', () => {
    expect(wrapText('one two three', measure, 75)).toEqual(['one two', 'three'])
    expect(wrapText('abcdefghij', measure, 40)).toEqual(['abcd', 'efgh', 'ij'])
  })
})

describe('arrowHead', () => {
  it('points the tip along the line', () => {
    const head = arrowHead({ x: 0, y: 0 }, { x: 10, y: 0 }, 4)
    expect(head?.[0]).toEqual({ x: 10, y: 0 })
    expect(head?.[1]?.x).toBe(6)
    expect(head?.[2]?.x).toBe(6)
    expect(arrowHead({ x: 1, y: 1 }, { x: 1, y: 1 }, 4)).toBeNull()
  })
})

describe('labelLayout', () => {
  it('puts a labelDown bubble above the anchor with its pointer on it', () => {
    const layout = labelLayout('labelDown', 50, 50, 20, 10, { padding: 2, pointer: 5 })
    expect(layout.bubble).toEqual({ left: 38, top: 31, right: 62, bottom: 45 })
    expect(layout.pointer?.[0]).toEqual({ x: 50, y: 50 })
    expect(layout.bounds.bottom).toBe(50)
  })

  it('puts a labelUp bubble below and labelLeft to the right', () => {
    const up = labelLayout('labelUp', 50, 50, 20, 10, { padding: 2, pointer: 5 })
    expect(up.bubble?.top).toBe(55)
    const left = labelLayout('labelLeft', 50, 50, 20, 10, { padding: 2, pointer: 5 })
    expect(left.bubble?.left).toBe(55)
  })

  it('centres text-only labels on the anchor', () => {
    const layout = labelLayout('none', 50, 50, 20, 10)
    expect(layout.text).toEqual({ left: 40, top: 45, right: 60, bottom: 55 })
    expect(layout.bubble).toBeNull()
  })

  it('puts a shape on the anchor with the text above (below for upward shapes)', () => {
    const down = labelLayout('triangleDown', 50, 50, 20, 10, { shapeSize: 10, gap: 2 })
    expect(down.shape).toEqual({ x: 50, y: 50, size: 10 })
    expect(down.text.bottom).toBe(43)
    const up = labelLayout('triangleUp', 50, 50, 20, 10, { shapeSize: 10, gap: 2 })
    expect(up.text.top).toBe(57)
  })
})
