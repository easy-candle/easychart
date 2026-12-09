import { describe, expect, it } from 'vitest'
import type { StudyMarker } from '../indicators/studyTypes'
import { MARKER_SIZE_PX, placeMarkers } from './studyMarkerPrimitive'

const marker = (over: Partial<StudyMarker>): StudyMarker => ({
  time: 1,
  price: 100,
  position: 'above',
  shape: 'triangleUp',
  color: '#fff',
  ...over
})

// Price 100 sits at y = 200 on screen; one pixel per unit, time t at x = 10 * t.
const project = (m: StudyMarker) => ({ x: m.time * 10, y: 200 - (m.price - 100) })

describe('placeMarkers', () => {
  it('puts above marks over the anchor and below marks under it', () => {
    const [above, below] = placeMarkers([marker({}), marker({ position: 'below' })], project)
    const size = MARKER_SIZE_PX.normal
    expect(above.y + size / 2).toBeLessThan(200)
    expect(below.y - size / 2).toBeGreaterThan(200)
    expect(above.x).toBe(10)
  })

  it('stacks marks on the same bar and side', () => {
    const [first, second, other] = placeMarkers(
      [marker({}), marker({ size: 'small' }), marker({ time: 2 })],
      project
    )
    expect(second.y + second.size / 2).toBeLessThan(first.y - first.size / 2)
    expect(other.y).toBe(first.y)
  })

  it('puts text beyond the shape and centres absolute marks on their price', () => {
    const [above, below, absolute] = placeMarkers(
      [
        marker({ text: 'Buy' }),
        marker({ position: 'below', text: 'Sell\nnow' }),
        marker({ position: 'absolute', price: 110 })
      ],
      project
    )
    expect(above.textY as number).toBeLessThan(above.y - above.size / 2)
    expect(below.textY as number).toBeGreaterThan(below.y + below.size / 2)
    expect(absolute.y).toBe(190)
    expect(absolute.textY).toBeNull()
  })

  it('skips non-finite prices, off-screen bars and draws text-only marks without a shape', () => {
    const placed = placeMarkers(
      [marker({ price: Number.NaN }), marker({ time: 99 }), marker({ shape: 'none', text: 'x' })],
      (m) => (m.time === 99 ? null : project(m))
    )
    expect(placed).toHaveLength(1)
    expect(placed[0].size).toBe(0)
    expect(placed[0].textY as number).toBeLessThan(200)
  })
})
