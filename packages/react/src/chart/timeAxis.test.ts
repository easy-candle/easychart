import { TickMarkType, type Time } from 'lightweight-charts'
import { describe, expect, it } from 'vitest'
import { chartTickMarkFormatter } from './timeAxis'

describe('chartTickMarkFormatter', () => {
  it('labels the time axis in the chart time zone, not UTC', () => {
    // 2024-07-15 12:00 UTC is 15:00 in Istanbul (UTC+3).
    const time = Date.UTC(2024, 6, 15, 12, 0) / 1000
    expect(chartTickMarkFormatter('Europe/Istanbul')(time as Time, TickMarkType.Time)).toBe('15:00')
    expect(chartTickMarkFormatter('UTC')(time as Time, TickMarkType.Time)).toBe('12:00')
  })
})
