import { describe, expect, it } from 'vitest'
import type { Candle } from '../candleUtils'
import {
  applyMagnetSnap,
  candleAtTime,
  closerCandleHighLow,
  snapToCandleHighLow
} from './drawingMagnet'

function bar(time: number, low: number, high: number): Candle {
  return { time, open: low, high, low, close: high, volume: 0 }
}

const INTERVAL = 60
const BARS = [bar(1000, 90, 110), bar(1060, 80, 100), bar(1120, 95, 120)]

describe('candleAtTime', () => {
  it('returns the bar whose interval contains the time', () => {
    expect(candleAtTime(BARS, 1000, INTERVAL)?.time).toBe(1000)
    expect(candleAtTime(BARS, 1059, INTERVAL)?.time).toBe(1000)
    expect(candleAtTime(BARS, 1060, INTERVAL)?.time).toBe(1060)
  })

  it('returns null before the first bar and past the last bar close', () => {
    expect(candleAtTime(BARS, 999, INTERVAL)).toBeNull()
    expect(candleAtTime(BARS, 1180, INTERVAL)).toBeNull()
  })

  it('treats the margin after the last bar right edge as empty space', () => {
    expect(candleAtTime(BARS, 1149, INTERVAL)?.time).toBe(1120)
    expect(candleAtTime(BARS, 1150, INTERVAL)).toBeNull()
    expect(candleAtTime(BARS, 1179, INTERVAL)).toBeNull()
  })

  it('does not snap into a missing-bar gap', () => {
    const gapped = [bar(1000, 90, 110), bar(1180, 90, 110)]
    expect(candleAtTime(gapped, 1100, INTERVAL)).toBeNull()
  })
})

describe('closerCandleHighLow', () => {
  it('picks the nearer wick and prefers high on a tie', () => {
    const candle = bar(1000, 90, 110)
    expect(closerCandleHighLow(candle, 101)).toBe(110)
    expect(closerCandleHighLow(candle, 99)).toBe(90)
    expect(closerCandleHighLow(candle, 100)).toBe(110)
  })
})

describe('snapToCandleHighLow', () => {
  it('sticks time to the bar open and price to high or low', () => {
    expect(snapToCandleHighLow(BARS, 1040, 108, INTERVAL)).toEqual({ time: 1000, price: 110 })
    expect(snapToCandleHighLow(BARS, 1075, 85, INTERVAL)).toEqual({ time: 1060, price: 80 })
  })

  it('returns null when there is no candle under the pointer', () => {
    expect(snapToCandleHighLow(BARS, 2000, 100, INTERVAL)).toBeNull()
  })
})

describe('applyMagnetSnap', () => {
  it('leaves the point unchanged when magnet is off', () => {
    expect(applyMagnetSnap(false, BARS, 1040, 108, INTERVAL)).toEqual({ time: 1040, price: 108 })
  })

  it('snaps when magnet is on', () => {
    expect(applyMagnetSnap(true, BARS, 1040, 108, INTERVAL)).toEqual({ time: 1000, price: 110 })
  })

  it('keeps the raw point when magnet is on but no bar is under the pointer', () => {
    expect(applyMagnetSnap(true, BARS, 2000, 108, INTERVAL)).toEqual({ time: 2000, price: 108 })
  })

  it('does not pull a point in the blank margin back onto the last bar', () => {
    expect(applyMagnetSnap(true, BARS, 1160, 108, INTERVAL)).toEqual({ time: 1160, price: 108 })
  })
})
