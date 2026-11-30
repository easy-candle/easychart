import { describe, expect, it } from 'vitest'
import type { PositionDrawing } from '@easy-candle/easychart-core/chart/drawingGeometry'
import type { ChartCoords } from '../layers/ChartLayers'
import { positionBox } from './DrawingLayer'

/** 1 px per minute, price 0 at y = 1000. */
function linearCoords(range: { from: number; to: number } | null = null): ChartCoords {
  const timeToX = (time: number): number => time / 60
  const priceToY = (price: number): number => 1000 - price
  return {
    timeToX,
    priceToY,
    yToPrice: (y) => 1000 - y,
    xToTime: (x) => x * 60,
    toXY: (time, price) => ({ x: timeToX(time), y: priceToY(price) }),
    clientToLocal: (x, y) => ({ x, y }),
    plotSize: () => ({ width: 2000, height: 1000, plotRight: 1900, plotBottom: 1000 }),
    visiblePriceRange: () => range,
    lastCandleAtOrBefore: () => null,
    syncCrosshair: () => undefined
  }
}

function position(patch: Partial<PositionDrawing> = {}): PositionDrawing {
  return {
    id: 'p1',
    type: 'long',
    t: 60_000,
    entry: 500,
    target: 600,
    stop: 450,
    span: 20,
    ...patch
  }
}

describe('positionBox', () => {
  it('spans the armed levels and the configured bar count', () => {
    const box = positionBox(position(), linearCoords(), 60, 2, 1900)
    expect(box).not.toBeNull()
    expect(box!.anchor).toEqual({ x: 1000, y: 500 })
    expect(box!.targetY).toBe(400)
    expect(box!.stopY).toBe(550)
    expect(box!.topY).toBe(400)
    expect(box!.bottomY).toBe(550)
    expect(box!.boxRightTime).toBe(60_000 + 60 * 20)
    expect(box!.boxRight).toBeGreaterThanOrEqual(box!.boxLeft + 140)
  })

  it('clamps the right edge to the plot', () => {
    const box = positionBox(position(), linearCoords(), 60, 2, 1050)
    expect(box!.boxRight).toBe(1050)
  })

  it('fills missing levels from the visible range', () => {
    const box = positionBox(
      position({ target: null, stop: null }),
      linearCoords({ from: 0, to: 1000 }),
      60,
      2,
      1900
    )
    expect(box!.targetPrice).not.toBeNull()
    expect(box!.stopPrice).not.toBeNull()
    expect(box!.targetPrice!).toBeGreaterThan(500)
    expect(box!.stopPrice!).toBeLessThan(500)
  })

  it('keeps a minimum height when no levels are known', () => {
    const box = positionBox(position({ target: null, stop: null }), linearCoords(), 60, 2, 1900)
    expect(box!.bottomY - box!.topY).toBe(26)
    expect((box!.topY + box!.bottomY) / 2).toBe(500)
  })

  it('applies a level preview and mirrors the missing opposite', () => {
    const box = positionBox(position({ stop: null }), linearCoords(), 60, 2, 1900, {
      id: 'p1',
      level: 'target',
      price: 700,
      y: 300,
      mirrorPrice: 400,
      mirrorY: 600
    })
    expect(box!.targetPrice).toBe(700)
    expect(box!.targetY).toBe(300)
    expect(box!.stopPrice).toBe(400)
    expect(box!.stopY).toBe(600)
  })
})
