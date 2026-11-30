import { describe, expect, it } from 'vitest'
import type { Candle } from '../candleUtils'
import {
  firstCandleTouchingPrice,
  logicalToUnixTime,
  shiftTimeByLogical,
  unixTimeToLogical,
  isTimeInSeriesRange
} from './drawingTimeScale'
import { mapDrawingAnchors, type TrendDrawing } from './drawingGeometry'

function candle(time: number): Candle {
  return { time, open: 1, high: 1, low: 1, close: 1, volume: 0 }
}

const INTERVAL = 60
const BARS = [1000, 1060, 1120].map(candle)

describe('drawingTimeScale', () => {
  it('extrapolates time past the last bar', () => {
    expect(logicalToUnixTime(2, BARS, INTERVAL)).toBe(1120)
    expect(logicalToUnixTime(4, BARS, INTERVAL)).toBe(1240)
    expect(logicalToUnixTime(2.5, BARS, INTERVAL)).toBe(1150)
  })

  it('extrapolates time before the first bar', () => {
    expect(logicalToUnixTime(-1, BARS, INTERVAL)).toBe(940)
  })

  it('maps future unix time back to a logical past the last index', () => {
    expect(unixTimeToLogical(1240, BARS, INTERVAL)).toBe(4)
    expect(unixTimeToLogical(1150, BARS, INTERVAL)).toBe(2.5)
  })

  it('round-trips times in empty space after the last candle', () => {
    const logical = 5
    const time = logicalToUnixTime(logical, BARS, INTERVAL)
    expect(time).not.toBeNull()
    expect(unixTimeToLogical(time as number, BARS, INTERVAL)).toBe(logical)
  })

  it('round-trips fractional logicals in empty space', () => {
    const logical = 2.25
    const time = logicalToUnixTime(logical, BARS, INTERVAL)
    expect(time).toBe(1135)
    expect(unixTimeToLogical(time as number, BARS, INTERVAL)).toBe(logical)
  })

  it('maps in-range times to their bar index', () => {
    expect(unixTimeToLogical(1060, BARS, INTERVAL)).toBe(1)
    expect(logicalToUnixTime(1, BARS, INTERVAL)).toBe(1060)
  })
})

describe('shiftTimeByLogical', () => {
  it('leaves the time unchanged when the logical delta is 0', () => {
    expect(shiftTimeByLogical(1060, 0, BARS, INTERVAL)).toBe(1060)
  })

  it('moves a timestamp by a whole bar', () => {
    expect(shiftTimeByLogical(1000, 1, BARS, INTERVAL)).toBe(1060)
  })

  it('keeps a trendline bar span when sliding across a weekend gap', () => {
    const friday = 1_000
    const monday = friday + 3 * 86_400
    const gapped = [friday, monday, monday + 86_400].map(candle)
    const day = 86_400
    const line: TrendDrawing = {
      id: 'd-trend',
      type: 'trendline',
      t1: friday,
      p1: 100,
      t2: monday,
      p2: 110
    }
    const unixMoved = mapDrawingAnchors(line, (time) => time + day, 0)
    expect(unixTimeToLogical(unixMoved.t2, gapped, day)! - unixTimeToLogical(unixMoved.t1, gapped, day)!).not.toBe(1)

    const barMoved = mapDrawingAnchors(
      line,
      (time) => shiftTimeByLogical(time, 1, gapped, day),
      0
    )
    expect(unixTimeToLogical(barMoved.t1, gapped, day)).toBe(1)
    expect(unixTimeToLogical(barMoved.t2, gapped, day)).toBe(2)
    expect(barMoved.p2 - barMoved.p1).toBe(10)
  })
})

describe('firstCandleTouchingPrice', () => {
  function bar(time: number, low: number, high: number): Candle {
    return { time, open: low, high, low, close: high }
  }

  it('walks 1m bars and stops on the first one that trades the fill', () => {
    const start = 1_000_000
    const minutes = Array.from({ length: 15 }, (_, i) => bar(start + i * 60, 100, 101))
    minutes[7] = bar(start + 7 * 60, 90, 102)
    const hit = firstCandleTouchingPrice(minutes, start, 95, 60)
    expect(hit?.time).toBe(start + 7 * 60)
  })

  it('stays on the same bar when that bar already contains the price', () => {
    const start = 1_000_000
    const bars = [bar(start, 90, 110), bar(start + 3600, 90, 110)]
    expect(firstCandleTouchingPrice(bars, start, 100, 3600)?.time).toBe(start)
  })

  it('uses the coarser bar that contains the fill time', () => {
    const hour = 1_000_000 - (1_000_000 % 3600)
    const bars = [bar(hour, 90, 110), bar(hour + 3600, 90, 110)]
    expect(firstCandleTouchingPrice(bars, hour + 15 * 60, 100, 3600)?.time).toBe(hour)
  })

  it('does not scan past one day when the price never prints', () => {
    const start = 1_000_000
    const minutes = Array.from({ length: 2000 }, (_, i) => bar(start + i * 60, 1, 2))
    expect(firstCandleTouchingPrice(minutes, start, 50, 60)).toBeNull()
  })
})

describe('isTimeInSeriesRange', () => {
  it('treats the last bar as covering its full interval', () => {
    expect(isTimeInSeriesRange(1120, BARS, INTERVAL)).toBe(true)
    expect(isTimeInSeriesRange(1179, BARS, INTERVAL)).toBe(true)
    expect(isTimeInSeriesRange(1180, BARS, INTERVAL)).toBe(false)
  })

  it('does not snap times before the first bar', () => {
    expect(isTimeInSeriesRange(999, BARS, INTERVAL)).toBe(false)
  })
})
