import { describe, expect, it } from 'vitest'
import type { Candle } from '../candleUtils'
import type { StudyBox, StudyLabel, StudyLine } from '../indicators/studyTypes'
import { StudyDrawingPrimitive, drawingsPriceRange } from './studyDrawingPrimitive'

const candles: Candle[] = Array.from({ length: 10 }, (_, index) => ({
  time: 1000 + index * 60,
  open: 100,
  high: 110,
  low: 90,
  close: 105,
  volume: 1
}))

/** Logical index i sits at x = 10 * i; price p at y = 200 - p. */
function attach(primitive: StudyDrawingPrimitive) {
  let updates = 0
  const chart = {
    timeScale: () => ({
      logicalToCoordinate: (logical: number) => logical * 10,
      timeToCoordinate: () => null,
      width: () => 500
    }),
    subscribeCrosshairMove: () => undefined,
    unsubscribeCrosshairMove: () => undefined
  }
  const series = {
    priceToCoordinate: (price: number) => 200 - price,
    getPane: () => ({ paneIndex: () => 0 })
  }
  primitive.attached({ chart, series, requestUpdate: () => (updates += 1) } as never)
  return { updates: () => updates }
}

type Internals = {
  _below: { kind: string; item: { id: string } }[]
  _above: { kind: string; item: { id: string }; a?: { x: number; y: number }; layout?: { bounds: unknown } }[]
}

const internals = (primitive: StudyDrawingPrimitive) => primitive as unknown as Internals

const line = (over: Partial<StudyLine> = {}): StudyLine => ({
  id: 'l1',
  from: { time: 1000, price: 100 },
  to: { time: 1060, price: 110 },
  ...over
})

describe('StudyDrawingPrimitive', () => {
  it('places points by time, by index and past the last bar', () => {
    const primitive = new StudyDrawingPrimitive({ timeline: () => ({ candles, intervalSeconds: 60 }) })
    attach(primitive)
    primitive.setDrawings({
      lines: [
        line(),
        line({ id: 'byIndex', from: { index: 3, price: 100 }, to: { index: 4.5, price: 100 } }),
        line({ id: 'future', from: { time: 1000 + 9 * 60, price: 100 }, to: { time: 1000 + 12 * 60, price: 100 } })
      ]
    })
    primitive.updateAllViews()
    const drawn = internals(primitive)._above as unknown as { item: StudyLine; a: { x: number; y: number }; b: { x: number } }[]
    expect(drawn.map((item) => item.item.id)).toEqual(['l1', 'byIndex', 'future'])
    expect(drawn[0]?.a).toEqual({ x: 0, y: 100 })
    expect(drawn[1]?.b.x).toBe(45)
    expect(drawn[2]?.b.x).toBe(120)
  })

  it('splits drawings into the layer each asks for', () => {
    const primitive = new StudyDrawingPrimitive({ timeline: () => ({ candles, intervalSeconds: 60 }) })
    attach(primitive)
    const box: StudyBox = { id: 'b1', from: { index: 1, price: 120 }, to: { index: 3, price: 100 }, layer: 'below' }
    const label: StudyLabel = { id: 'x1', point: { index: 2, price: 100 }, text: 'Hi' }
    primitive.setDrawings({ lines: [line()], boxes: [box], labels: [label] })
    primitive.updateAllViews()
    expect(internals(primitive)._below.map((item) => item.kind)).toEqual(['box'])
    expect(internals(primitive)._above.map((item) => item.kind)).toEqual(['line', 'label'])
  })

  it('anchors labels above and below the bar', () => {
    const primitive = new StudyDrawingPrimitive({ timeline: () => ({ candles, intervalSeconds: 60 }) })
    attach(primitive)
    primitive.setDrawings({
      labels: [
        { id: 'up', point: { index: 2, price: 0 }, anchor: 'aboveBar', text: 'A', shape: 'labelUp' },
        { id: 'down', point: { time: 1120, price: 0 }, anchor: 'belowBar', text: 'B' }
      ]
    })
    primitive.updateAllViews()
    const [above, below] = internals(primitive)._above as unknown as {
      item: StudyLabel
      layout: { bounds: { top: number; bottom: number } }
    }[]
    // High 110 is at y = 90, low 90 at y = 110. Above the bar the bubble points down onto the high.
    expect(above?.item.shape).toBe('labelDown')
    expect(above?.layout.bounds.bottom).toBe(90)
    expect(below?.item.shape).toBe('labelUp')
    expect(below?.layout.bounds.top).toBe(110)
  })

  it('skips drawings far outside the visible range and points without a price', () => {
    const primitive = new StudyDrawingPrimitive({ timeline: () => ({ candles, intervalSeconds: 60 }) })
    attach(primitive)
    primitive.setDrawings({
      labels: [{ id: 'far', point: { index: 500, price: 100 }, text: 'far' }],
      boxes: [{ id: 'gone', from: { index: -50, price: 1 }, to: { index: -40, price: 2 } }],
      lines: [line({ id: 'nan', to: { time: 1060, price: Number.NaN } })]
    })
    primitive.updateAllViews()
    expect(internals(primitive)._above).toEqual([])
    expect(internals(primitive)._below).toEqual([])
  })

  it('keeps an extended box whose corners are off screen', () => {
    const primitive = new StudyDrawingPrimitive({ timeline: () => ({ candles, intervalSeconds: 60 }) })
    attach(primitive)
    primitive.setDrawings({
      boxes: [{ id: 'zone', from: { index: -50, price: 1 }, to: { index: -40, price: 2 }, extend: 'right' }]
    })
    primitive.updateAllViews()
    expect(internals(primitive)._above.map((item) => item.item.id)).toEqual(['zone'])
  })

  it('updates incrementally: one changed label is the only one prepared again', () => {
    const primitive = new StudyDrawingPrimitive({ timeline: () => ({ candles, intervalSeconds: 60 }) })
    const { updates } = attach(primitive)
    const labels: StudyLabel[] = Array.from({ length: 200 }, (_, index) => ({
      id: `x${index}`,
      point: { index: index % 10, price: 100 },
      text: `label ${index}`
    }))
    const lines = [line()]
    expect(primitive.setDrawings({ labels, lines }).labels).toEqual({ added: 200, updated: 0, removed: 0, kept: 0 })
    const next = labels.slice(0, 199)
    next[7] = { ...labels[7], text: 'moved' } as StudyLabel
    const result = primitive.setDrawings({ labels: next, lines })
    expect(result.labels).toEqual({ added: 0, updated: 1, removed: 1, kept: 198 })
    expect(result.lines).toEqual({ added: 0, updated: 0, removed: 0, kept: 1 })
    expect(primitive.count).toBe(200)
    expect(updates()).toBe(2)
  })

  it('fills between two lines only while both exist', () => {
    const primitive = new StudyDrawingPrimitive({ timeline: () => ({ candles, intervalSeconds: 60 }) })
    attach(primitive)
    const lines = [line({ id: 'top' }), line({ id: 'bottom', from: { time: 1000, price: 90 }, to: { time: 1060, price: 95 } })]
    const lineFills = [{ id: 'f', line1: 'top', line2: 'bottom', color: 'rgba(0,0,255,0.2)' }]
    primitive.setDrawings({ lines, lineFills })
    primitive.updateAllViews()
    expect(internals(primitive)._above.map((item) => item.kind)).toEqual(['fill', 'line', 'line'])
    primitive.setDrawings({ lines: lines.slice(0, 1), lineFills })
    primitive.updateAllViews()
    expect(internals(primitive)._above.map((item) => item.kind)).toEqual(['line'])
  })

  it('widens the price scale with drawings in the visible range when asked', () => {
    const primitive = new StudyDrawingPrimitive({
      timeline: () => ({ candles, intervalSeconds: 60 }),
      autoscale: true
    })
    attach(primitive)
    primitive.setDrawings({
      lines: [line()],
      labels: [{ id: 'late', point: { index: 8, price: 500 } }]
    })
    expect(primitive.autoscaleInfo(0 as never, 3 as never)).toEqual({ priceRange: { minValue: 100, maxValue: 110 } })
    expect(primitive.autoscaleInfo(0 as never, 9 as never)).toEqual({ priceRange: { minValue: 100, maxValue: 500 } })
    const plain = new StudyDrawingPrimitive({ timeline: () => ({ candles, intervalSeconds: 60 }) })
    plain.setDrawings({ lines: [line()] })
    expect(plain.autoscaleInfo(0 as never, 9 as never)).toBeNull()
  })
})

describe('drawingsPriceRange', () => {
  it('spans every drawing price and skips missing ones', () => {
    expect(
      drawingsPriceRange({
        labels: [{ id: 'a', point: { index: 1, price: 5 } }],
        lines: [line({ to: { index: 2, price: Number.NaN } })],
        boxes: [{ id: 'b', from: { index: 0, price: 120 }, to: { index: 1, price: 40 } }],
        polylines: [{ id: 'p', points: [{ index: 0, price: 300 }] }]
      })
    ).toEqual({ min: 5, max: 300 })
    expect(drawingsPriceRange({})).toBeNull()
  })
})
