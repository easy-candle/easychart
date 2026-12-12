import type { DrawingExtend, StudyLabelShape } from '../indicators/studyTypes'

/** A point on screen, CSS pixels. */
export type PixelPoint = { x: number; y: number }

export type PixelRect = { left: number; top: number; right: number; bottom: number }

/** Parameter range of a segment `a + t * (b - a)` after `extend`: [0, 1] is the segment itself. */
export function extendRange(a: PixelPoint, b: PixelPoint, extend: DrawingExtend = 'none'): [number, number] {
  if (extend === 'none') return [0, 1]
  // `left` runs toward smaller x. A vertical line runs left past `a` and right past `b`.
  const aIsLeft = a.x <= b.x
  const left = extend === 'left' || extend === 'both'
  const right = extend === 'right' || extend === 'both'
  let min = 0
  let max = 1
  if (left) {
    if (aIsLeft) min = Number.NEGATIVE_INFINITY
    else max = Number.POSITIVE_INFINITY
  }
  if (right) {
    if (aIsLeft) max = Number.POSITIVE_INFINITY
    else min = Number.NEGATIVE_INFINITY
  }
  return [min, max]
}

/**
 * Clip `a + t * (b - a)` for t in [tMin, tMax] to `rect` (Liang-Barsky). Returns the visible part,
 * or null when none of it is inside. A zero-length segment is kept when its point is inside.
 */
export function clipSegment(
  a: PixelPoint,
  b: PixelPoint,
  rect: PixelRect,
  tMin = 0,
  tMax = 1
): [PixelPoint, PixelPoint] | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (dx === 0 && dy === 0) {
    const inside = a.x >= rect.left && a.x <= rect.right && a.y >= rect.top && a.y <= rect.bottom
    return inside ? [{ ...a }, { ...a }] : null
  }
  let t0 = tMin
  let t1 = tMax
  const edges: [number, number][] = [
    [-dx, a.x - rect.left],
    [dx, rect.right - a.x],
    [-dy, a.y - rect.top],
    [dy, rect.bottom - a.y]
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const r = q / p
    if (p < 0) {
      if (r > t1) return null
      if (r > t0) t0 = r
    } else {
      if (r < t0) return null
      if (r < t1) t1 = r
    }
  }
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t0 > t1) return null
  return [
    { x: a.x + t0 * dx, y: a.y + t0 * dy },
    { x: a.x + t1 * dx, y: a.y + t1 * dy }
  ]
}

/** A line from `a` to `b`, extended as asked and clipped to `rect`; null when it is off screen. */
export function extendedSegment(
  a: PixelPoint,
  b: PixelPoint,
  extend: DrawingExtend | undefined,
  rect: PixelRect
): [PixelPoint, PixelPoint] | null {
  const [tMin, tMax] = extendRange(a, b, extend)
  return clipSegment(a, b, rect, tMin, tMax)
}

/** Grow a rect by `margin` on each side. */
export function inflateRect(rect: PixelRect, margin: number): PixelRect {
  return {
    left: rect.left - margin,
    top: rect.top - margin,
    right: rect.right + margin,
    bottom: rect.bottom + margin
  }
}

/**
 * Screen rect of a box between two corners. `extend` runs the left and/or right side past the
 * pane edge. Returns null when the box is entirely outside `pane`.
 */
export function boxRect(
  a: PixelPoint,
  b: PixelPoint,
  extend: DrawingExtend | undefined,
  pane: PixelRect
): PixelRect | null {
  let left = Math.min(a.x, b.x)
  let right = Math.max(a.x, b.x)
  const top = Math.min(a.y, b.y)
  const bottom = Math.max(a.y, b.y)
  if (extend === 'left' || extend === 'both') left = Math.min(left, pane.left - 1)
  if (extend === 'right' || extend === 'both') right = Math.max(right, pane.right + 1)
  if (right < pane.left || left > pane.right || bottom < pane.top || top > pane.bottom) return null
  return { left, top, right, bottom }
}

/**
 * The area between two lines, each extended as asked, as a polygon (both lines left to right, the
 * second walked back). Extension is cut at the pane's left and right edges only, so the polygon keeps
 * its shape and the canvas clips the rest. Null when either line has no visible part.
 */
export function lineFillPolygon(
  first: { a: PixelPoint; b: PixelPoint; extend?: DrawingExtend },
  second: { a: PixelPoint; b: PixelPoint; extend?: DrawingExtend },
  pane: PixelRect
): PixelPoint[] | null {
  const span: PixelRect = { left: pane.left - 1, right: pane.right + 1, top: -1e7, bottom: 1e7 }
  const one = extendedSegment(first.a, first.b, first.extend, span)
  const two = extendedSegment(second.a, second.b, second.extend, span)
  if (!one || !two) return null
  const [p1, p2] = one[0].x <= one[1].x ? one : [one[1], one[0]]
  const [q1, q2] = two[0].x <= two[1].x ? two : [two[1], two[0]]
  if (Math.max(p2.x, q2.x) < pane.left || Math.min(p1.x, q1.x) > pane.right) return null
  return [p1, p2, q2, q1]
}

export type CurveSegment = { cp1: PixelPoint; cp2: PixelPoint; to: PixelPoint }

/**
 * Smooth curve through `points` (Catmull-Rom as cubic Bezier segments). The first point is the
 * start; each segment ends at the next point. `closed` adds the segment back to the start.
 */
export function curveSegments(points: readonly PixelPoint[], closed = false): CurveSegment[] {
  const count = points.length
  if (count < 2) return []
  const at = (index: number): PixelPoint => {
    if (closed) return points[((index % count) + count) % count] as PixelPoint
    return points[Math.max(0, Math.min(count - 1, index))] as PixelPoint
  }
  const segments: CurveSegment[] = []
  const last = closed ? count : count - 1
  for (let index = 0; index < last; index += 1) {
    const p0 = at(index - 1)
    const p1 = at(index)
    const p2 = at(index + 1)
    const p3 = at(index + 2)
    segments.push({
      cp1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      cp2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      to: { x: p2.x, y: p2.y }
    })
  }
  return segments
}

/** Bounding rect of points, or null for none. */
export function pointsBounds(points: readonly PixelPoint[]): PixelRect | null {
  if (!points.length) return null
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const point of points) {
    if (point.x < left) left = point.x
    if (point.x > right) right = point.x
    if (point.y < top) top = point.y
    if (point.y > bottom) bottom = point.y
  }
  return { left, top, right, bottom }
}

export function rectsIntersect(a: PixelRect, b: PixelRect): boolean {
  return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top
}

/**
 * Split text into lines: on `\n`, and when `maxWidth` is given, between words so no line is wider
 * (a word wider than `maxWidth` is broken between characters).
 */
export function wrapText(text: string, measure: (value: string) => number, maxWidth?: number): string[] {
  const paragraphs = text.split('\n')
  if (maxWidth == null || !Number.isFinite(maxWidth)) return paragraphs
  const width = Math.max(1, maxWidth)
  const lines: string[] = []
  for (const paragraph of paragraphs) {
    const words = paragraph.split(' ')
    let line = ''
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word
      if (measure(candidate) <= width) {
        line = candidate
        continue
      }
      if (line) lines.push(line)
      line = ''
      if (measure(word) <= width) {
        line = word
        continue
      }
      // Break a long word between characters.
      let piece = ''
      for (const char of word) {
        if (piece && measure(piece + char) > width) {
          lines.push(piece)
          piece = char
        } else {
          piece += char
        }
      }
      line = piece
    }
    lines.push(line)
  }
  return lines
}

/** Arrow head at `tip`, pointing away from `from`: three points. */
export function arrowHead(from: PixelPoint, tip: PixelPoint, length: number): PixelPoint[] | null {
  const dx = tip.x - from.x
  const dy = tip.y - from.y
  const distance = Math.hypot(dx, dy)
  if (distance === 0) return null
  const ux = dx / distance
  const uy = dy / distance
  const half = length * 0.5
  const baseX = tip.x - ux * length
  const baseY = tip.y - uy * length
  return [
    { x: tip.x, y: tip.y },
    { x: baseX - uy * half, y: baseY + ux * half },
    { x: baseX + uy * half, y: baseY - ux * half }
  ]
}

export type LabelLayout = {
  /** Bubble behind the text, for `label*` shapes. */
  bubble: PixelRect | null
  /** Bubble pointer (three points, the first on the anchor), for pointed `label*` shapes. */
  pointer: PixelPoint[] | null
  /** Marker shape centre and size, for marker shapes. */
  shape: { x: number; y: number; size: number } | null
  /** Where the text block goes. */
  text: PixelRect
  /** Everything drawn, for hit tests and culling. */
  bounds: PixelRect
}

const BUBBLE_SHAPES = new Set<StudyLabelShape>([
  'labelUp',
  'labelDown',
  'labelLeft',
  'labelRight',
  'labelUpperLeft',
  'labelUpperRight',
  'labelLowerLeft',
  'labelLowerRight',
  'labelCenter'
])

export function isBubbleShape(shape: StudyLabelShape): boolean {
  return BUBBLE_SHAPES.has(shape)
}

function unionRect(a: PixelRect, b: PixelRect): PixelRect {
  return {
    left: Math.min(a.left, b.left),
    top: Math.min(a.top, b.top),
    right: Math.max(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom)
  }
}

/**
 * Lay out a label anchored at (x, y). Bubble shapes are named by where their pointer points:
 * `labelDown` sits above the anchor, `labelUpperLeft` below and right of it. Marker shapes sit on
 * the anchor with the text above (below for upward shapes); `none` and `textOutline` centre the
 * text on the anchor.
 */
export function labelLayout(
  shape: StudyLabelShape,
  x: number,
  y: number,
  textWidth: number,
  textHeight: number,
  options: { padding?: number; pointer?: number; shapeSize?: number; gap?: number } = {}
): LabelLayout {
  const pad = options.padding ?? 4
  const tip = options.pointer ?? 6
  const gap = options.gap ?? 3
  if (isBubbleShape(shape)) {
    const width = textWidth + pad * 2
    const height = textHeight + pad * 2
    const diagonal = tip * 0.75
    let left = x - width / 2
    let top = y - height / 2
    let pointer: PixelPoint[] | null = null
    const anchor = { x, y }
    switch (shape) {
      case 'labelDown':
        top = y - tip - height
        pointer = [anchor, { x: x - tip, y: y - tip }, { x: x + tip, y: y - tip }]
        break
      case 'labelUp':
        top = y + tip
        pointer = [anchor, { x: x + tip, y: y + tip }, { x: x - tip, y: y + tip }]
        break
      case 'labelLeft':
        left = x + tip
        pointer = [anchor, { x: x + tip, y: y - tip }, { x: x + tip, y: y + tip }]
        break
      case 'labelRight':
        left = x - tip - width
        pointer = [anchor, { x: x - tip, y: y + tip }, { x: x - tip, y: y - tip }]
        break
      case 'labelUpperLeft':
        left = x + diagonal
        top = y + diagonal
        pointer = [anchor, { x: left + tip, y: top }, { x: left, y: top + tip }]
        break
      case 'labelUpperRight':
        left = x - diagonal - width
        top = y + diagonal
        pointer = [anchor, { x: left + width, y: top + tip }, { x: left + width - tip, y: top }]
        break
      case 'labelLowerLeft':
        left = x + diagonal
        top = y - diagonal - height
        pointer = [anchor, { x: left, y: top + height - tip }, { x: left + tip, y: top + height }]
        break
      case 'labelLowerRight':
        left = x - diagonal - width
        top = y - diagonal - height
        pointer = [
          anchor,
          { x: left + width - tip, y: top + height },
          { x: left + width, y: top + height - tip }
        ]
        break
      default:
        break
    }
    const bubble = { left, top, right: left + width, bottom: top + height }
    const text = { left: left + pad, top: top + pad, right: left + pad + textWidth, bottom: top + pad + textHeight }
    let bounds = bubble
    if (pointer) bounds = unionRect(bounds, pointsBounds(pointer) as PixelRect)
    return { bubble, pointer, shape: null, text, bounds }
  }
  if (shape === 'none' || shape === 'textOutline') {
    const text = {
      left: x - textWidth / 2,
      top: y - textHeight / 2,
      right: x + textWidth / 2,
      bottom: y + textHeight / 2
    }
    return { bubble: null, pointer: null, shape: null, text, bounds: text }
  }
  const size = options.shapeSize ?? 12
  const half = size / 2
  const shapeRect = { left: x - half, top: y - half, right: x + half, bottom: y + half }
  const below = shape === 'triangleUp' || shape === 'arrowUp'
  const textTop = below ? y + half + gap : y - half - gap - textHeight
  const text = { left: x - textWidth / 2, top: textTop, right: x + textWidth / 2, bottom: textTop + textHeight }
  const bounds = textWidth > 0 && textHeight > 0 ? unionRect(shapeRect, text) : shapeRect
  return { bubble: null, pointer: null, shape: { x, y, size }, text, bounds }
}
