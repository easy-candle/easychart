import { describe, expect, it } from 'vitest'
import { parseDrawing } from './drawingSerialize'
import { drawingPriceAt, drawingValues } from './drawingValues'

describe('drawingValues', () => {
  it('lists fib level prices from p2 (ratio 0) back toward p1 (ratio 1)', () => {
    const values = drawingValues(
      { id: 'f', type: 'fib', t1: 0, p1: 100, t2: 10, p2: 200 },
      { fibLevels: [{ ratio: 0 }, { ratio: 0.5 }, { ratio: 1 }] }
    )
    expect(values).toEqual({
      type: 'fib',
      levels: [
        { ratio: 0, price: 200 },
        { ratio: 0.5, price: 150 },
        { ratio: 1, price: 100 }
      ]
    })
  })

  it('prefers the drawing’s own fib levels', () => {
    const values = drawingValues({
      id: 'f',
      type: 'fib',
      t1: 0,
      p1: 0,
      t2: 1,
      p2: 10,
      levels: [{ ratio: 0.618 }]
    })
    expect(values?.type).toBe('fib')
    if (values?.type === 'fib') {
      expect(values.levels).toHaveLength(1)
      expect(values.levels[0].ratio).toBe(0.618)
      expect(values.levels[0].price).toBeCloseTo(3.82)
    }
  })

  it('computes long risk, reward and risk/reward', () => {
    const values = drawingValues({
      id: 'p',
      type: 'long',
      t: 0,
      entry: 100,
      target: 130,
      stop: 90,
      span: 6
    })
    expect(values).toMatchObject({ entry: 100, risk: 10, reward: 30, riskReward: 3 })
  })

  it('computes short risk and reward on the opposite sides', () => {
    const values = drawingValues({
      id: 'p',
      type: 'short',
      t: 0,
      entry: 100,
      target: 80,
      stop: 105,
      span: 6
    })
    expect(values).toMatchObject({ risk: 5, reward: 20, riskReward: 4 })
  })

  it('leaves risk/reward null without a stop', () => {
    const values = drawingValues({
      id: 'p',
      type: 'long',
      t: 0,
      entry: 100,
      target: 120,
      stop: null,
      span: 6
    })
    expect(values).toMatchObject({ stop: null, risk: null, riskReward: null })
  })

  it('normalizes rectangle bounds', () => {
    expect(drawingValues({ id: 'r', type: 'rect', t1: 50, p1: 1, t2: 10, p2: 5 })).toEqual({
      type: 'rect',
      top: 5,
      bottom: 1,
      from: 10,
      to: 50
    })
  })
})

describe('drawingPriceAt', () => {
  const trend = { id: 't', type: 'trendline' as const, t1: 100, p1: 10, t2: 200, p2: 20 }

  it('interpolates and extrapolates along a trendline', () => {
    expect(drawingPriceAt(trend, 150)).toBe(15)
    expect(drawingPriceAt(trend, 300)).toBe(30)
  })

  it('uses the bar index mapping when given', () => {
    // Times 100 and 200 are bars 0 and 1; time 250 is bar 3 (a gap at 150).
    const index = (t: number): number => ({ 100: 0, 200: 1, 250: 3 })[t] ?? Number.NaN
    expect(drawingPriceAt(trend, 250, index)).toBe(40)
  })

  it('returns the level of a horizontal line and null for other types', () => {
    expect(drawingPriceAt({ id: 'h', type: 'hline', price: 42 }, 0)).toBe(42)
    expect(drawingPriceAt({ id: 'v', type: 'vline', time: 1 }, 1)).toBeNull()
  })
})

describe('parseDrawing', () => {
  it('drops invalid drawings and unknown style fields', () => {
    expect(parseDrawing({ id: 'x', type: 'hline', price: 'nope' })).toBeNull()
    expect(parseDrawing({ id: '', type: 'hline', price: 1 })).toBeNull()
    expect(parseDrawing({ id: 'x', type: 'circle' })).toBeNull()
    expect(parseDrawing({ id: 'x', type: 'hline', price: 1, style: { color: '#fff', bogus: 1 } })).toEqual({
      id: 'x',
      type: 'hline',
      price: 1,
      style: { color: '#fff' }
    })
  })

  it('fills position defaults', () => {
    expect(parseDrawing({ id: 'p', type: 'long', t: 1, entry: 2 })).toEqual({
      id: 'p',
      type: 'long',
      t: 1,
      entry: 2,
      target: null,
      stop: null,
      span: 6
    })
  })
})
