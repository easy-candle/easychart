import { describe, expect, it } from 'vitest'
import type { Candle } from '../candleUtils'
import type { StudyCandlePlot, StudyOhlcPoint } from '../indicators/studyTypes'
import {
  StudyCandlePrimitive,
  candleBodyWidth,
  candlePlotsAnchorPrice,
  indexCandlePoints
} from './studyCandlePrimitive'

const candles: Candle[] = Array.from({ length: 10 }, (_, index) => ({
  time: 1000 + index * 60,
  open: 100,
  high: 110,
  low: 90,
  close: 105,
  volume: 1
}))

const point = (index: number, over: Partial<StudyOhlcPoint> = {}): StudyOhlcPoint => ({
  time: 1000 + index * 60,
  open: 10 + index,
  high: 20 + index,
  low: 5 + index,
  close: 15 + index,
  ...over
})

/** Logical index i at x = 10 * i; price p at y = 200 - p; bars 2 to 7 visible. */
function attach(primitive: StudyCandlePrimitive) {
  let updates = 0
  primitive.attached({
    chart: {
      timeScale: () => ({
        logicalToCoordinate: (logical: number) => logical * 10,
        getVisibleLogicalRange: () => ({ from: 3, to: 6 })
      })
    },
    series: { priceToCoordinate: (price: number) => 200 - price },
    requestUpdate: () => (updates += 1)
  } as never)
  return { updates: () => updates }
}

type Drawn = { style: string; bars: { x: number; open: number; high: number; body: string; wick: string; border: string }[] }
const internals = (primitive: StudyCandlePrimitive) =>
  primitive as unknown as { _above: Drawn[]; _below: Drawn[] }

const plot = (over: Partial<StudyCandlePlot> = {}): StudyCandlePlot => ({
  id: 'c',
  style: 'candle',
  data: Array.from({ length: 10 }, (_, index) => point(index)),
  ...over
})

describe('indexCandlePoints', () => {
  it('indexes only points after the last unchanged one', () => {
    const data = Array.from({ length: 1000 }, (_, index) => point(index))
    const first = indexCandlePoints(data)
    expect(first.indexed).toBe(1000)
    // A replay step: one more bar.
    const grown = [...data, point(1000)]
    const second = indexCandlePoints(grown, first)
    expect(second.indexed).toBe(1)
    expect(second.byTime.get(point(1000).time)).toBe(grown[1000])
    // The last bar changes.
    const changed = grown.slice()
    changed[1000] = point(1000, { close: 99 })
    const third = indexCandlePoints(changed, second)
    expect(third.indexed).toBe(1)
    expect(third.byTime.get(point(1000).time)?.close).toBe(99)
    // Bars removed from the end.
    const shorter = changed.slice(0, 998)
    const fourth = indexCandlePoints(shorter, third)
    expect(fourth.byTime.size).toBe(998)
    expect(fourth.byTime.has(point(999).time)).toBe(false)
    // A new array of new objects is indexed again.
    expect(indexCandlePoints(shorter.map((item) => ({ ...item })), fourth).indexed).toBe(998)
    // The same array costs nothing.
    expect(indexCandlePoints(shorter, fourth).indexed).toBe(0)
  })
})

describe('candleBodyWidth', () => {
  it('fits the spacing and centres the wick', () => {
    expect(candleBodyWidth(10, 1)).toBe(7)
    expect(candleBodyWidth(20, 2)).toBe(16)
    expect(candleBodyWidth(1, 1)).toBe(1)
    expect(candleBodyWidth(3, 1)).toBe(1)
  })
})

describe('candlePlotsAnchorPrice', () => {
  it('uses the last drawable bar of the first visible plot', () => {
    const data = [point(0), point(1, { close: Number.NaN })]
    expect(candlePlotsAnchorPrice([plot({ visible: false }), plot({ data })])).toBe(12.5)
    expect(candlePlotsAnchorPrice([])).toBeNull()
  })
})

describe('StudyCandlePrimitive', () => {
  it('draws the visible bars on the chart bars with the same time', () => {
    const primitive = new StudyCandlePrimitive({ timeline: () => ({ candles }) })
    attach(primitive)
    primitive.setPlots([plot()])
    primitive.updateAllViews()
    const [drawn] = internals(primitive)._above
    expect(drawn?.bars.map((bar) => bar.x)).toEqual([20, 30, 40, 50, 60, 70])
    expect(drawn?.bars[0]).toMatchObject({ open: 188, high: 178 })
  })

  it('colors bars up or down, per point, and wicks and borders per plot', () => {
    const primitive = new StudyCandlePrimitive({ timeline: () => ({ candles }) })
    attach(primitive)
    const data = Array.from({ length: 10 }, (_, index) => point(index))
    data[3] = point(3, { open: 20, close: 10 })
    data[4] = point(4, { color: '#123456', wickColor: '#abcdef' })
    primitive.setPlots([plot({ data, upColor: 'green', downColor: 'red', borderColor: 'black' })])
    primitive.updateAllViews()
    const bars = internals(primitive)._above[0]?.bars ?? []
    expect(bars[0]).toMatchObject({ body: 'green', wick: 'green', border: 'black' })
    expect(bars[1]).toMatchObject({ body: 'red', wick: 'red' })
    expect(bars[2]).toMatchObject({ body: '#123456', wick: '#abcdef' })
  })

  it('skips points that are not finite or have no bar, hidden plots, and splits layers', () => {
    const primitive = new StudyCandlePrimitive({ timeline: () => ({ candles }) })
    attach(primitive)
    const data = [point(3), point(4, { high: Number.NaN }), { ...point(5), time: 1001 }]
    primitive.setPlots([
      plot({ data, style: 'bar', layer: 'below' }),
      plot({ id: 'hidden', visible: false })
    ])
    primitive.updateAllViews()
    expect(internals(primitive)._above).toEqual([])
    const below = internals(primitive)._below
    expect(below).toHaveLength(1)
    expect(below[0]?.style).toBe('bar')
    expect(below[0]?.bars.map((bar) => bar.x)).toEqual([30])
  })

  it('widens the price scale over the bars in range', () => {
    const primitive = new StudyCandlePrimitive({ timeline: () => ({ candles }) })
    attach(primitive)
    primitive.setPlots([plot()])
    expect(primitive.autoscaleInfo(2 as never, 4 as never)).toEqual({ priceRange: { minValue: 7, maxValue: 24 } })
    const off = new StudyCandlePrimitive({ timeline: () => ({ candles }), autoscale: false })
    off.setPlots([plot()])
    expect(off.autoscaleInfo(2 as never, 4 as never)).toBeNull()
  })

  it('asks for a redraw only when a plot changed, and indexes only new bars', () => {
    const primitive = new StudyCandlePrimitive({ timeline: () => ({ candles }) })
    const { updates } = attach(primitive)
    const first = plot({ data: Array.from({ length: 9 }, (_, index) => point(index)) })
    primitive.setPlots([first])
    expect(primitive.indexedPoints('c')).toBe(9)
    primitive.setPlots([first])
    expect(updates()).toBe(1)
    primitive.setPlots([{ ...first, data: [...first.data, point(9)] }])
    expect(updates()).toBe(2)
    expect(primitive.indexedPoints('c')).toBe(1)
  })
})
