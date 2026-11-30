import { describe, expect, it } from 'vitest'
import {
  alignTimeToInterval,
  bucketCoverEnd,
  bucketOpenSeconds,
  coarserTouchedCover,
  defaultSecondaryTimeframe,
  followerPlayheadCover,
  playheadCoverEnd,
  TIMEFRAME_GROUPS,
  TIMEFRAME_IDS,
  TIMEFRAMES,
  stepReplayClock,
  timeframeSwitchAnchor
} from './timeframes'

describe('playheadCoverEnd', () => {
  it('covers five 1m opens inside one 5m candle', () => {
    const open = alignTimeToInterval(1_700_000_000, TIMEFRAMES['5m'].seconds)
    const cover = playheadCoverEnd(open, TIMEFRAMES['5m'].seconds)
    const first = alignTimeToInterval(open, 60)
    const last = alignTimeToInterval(cover, 60)
    expect((last - first) / 60 + 1).toBe(5)
  })

  it('keeps a coarser follower on the same bar while finer TF steps inside it', () => {
    const fiveOpen = alignTimeToInterval(1_700_000_000, TIMEFRAMES['5m'].seconds)
    const oneOpen = fiveOpen + 60 * 2
    const cover = playheadCoverEnd(oneOpen, TIMEFRAMES['1m'].seconds)
    expect(alignTimeToInterval(cover, TIMEFRAMES['5m'].seconds)).toBe(fiveOpen)
  })
})

describe('followerPlayheadCover', () => {
  it('reveals every finer follower bar covered by a coarser driver', () => {
    const fiveOpen = alignTimeToInterval(1_700_000_000, TIMEFRAMES['5m'].seconds)
    expect(
      followerPlayheadCover(fiveOpen, TIMEFRAMES['5m'].seconds, TIMEFRAMES['1m'].seconds)
    ).toBe(playheadCoverEnd(fiveOpen, TIMEFRAMES['5m'].seconds))
  })

  it('reveals a coarser follower as soon as any finer bar of that period plays', () => {
    const hourOpen = alignTimeToInterval(1_700_000_000, TIMEFRAMES['1h'].seconds)
    const firstFive = hourOpen
    const midFive = hourOpen + TIMEFRAMES['5m'].seconds * 6
    const lastFive = hourOpen + TIMEFRAMES['5m'].seconds * 11
    const hourEnd = playheadCoverEnd(hourOpen, TIMEFRAMES['1h'].seconds)

    expect(
      followerPlayheadCover(firstFive, TIMEFRAMES['5m'].seconds, TIMEFRAMES['1h'].seconds)
    ).toBe(hourEnd)
    expect(
      followerPlayheadCover(midFive, TIMEFRAMES['5m'].seconds, TIMEFRAMES['1h'].seconds)
    ).toBe(hourEnd)
    expect(
      followerPlayheadCover(lastFive, TIMEFRAMES['5m'].seconds, TIMEFRAMES['1h'].seconds)
    ).toBe(hourEnd)
  })

  it('reveals the coarser bar that contains a mid-period touch', () => {
    const hourOpen = alignTimeToInterval(1_700_000_000, TIMEFRAMES['1h'].seconds)
    const midFive = hourOpen + TIMEFRAMES['5m'].seconds * 4
    expect(coarserTouchedCover(midFive, TIMEFRAMES['1h'].seconds)).toBe(
      playheadCoverEnd(hourOpen, TIMEFRAMES['1h'].seconds)
    )
  })

  it('reveals a 15m follower on the first 5m bar of that period', () => {
    const fifteenOpen = alignTimeToInterval(1_700_000_000, TIMEFRAMES['15m'].seconds)
    const firstFive = fifteenOpen
    const lastFive = fifteenOpen + TIMEFRAMES['5m'].seconds * 2
    const fifteenEnd = playheadCoverEnd(fifteenOpen, TIMEFRAMES['15m'].seconds)

    expect(
      followerPlayheadCover(firstFive, TIMEFRAMES['5m'].seconds, TIMEFRAMES['15m'].seconds)
    ).toBe(fifteenEnd)
    expect(
      followerPlayheadCover(lastFive, TIMEFRAMES['5m'].seconds, TIMEFRAMES['15m'].seconds)
    ).toBe(fifteenEnd)
  })

  it('caps a finer follower at the UTC replay clock', () => {
    const fiveOpen = alignTimeToInterval(1_700_000_000, TIMEFRAMES['5m'].seconds)
    const thirdMinute = playheadCoverEnd(fiveOpen + 60 * 2, 60)
    expect(
      followerPlayheadCover(fiveOpen, TIMEFRAMES['5m'].seconds, TIMEFRAMES['1m'].seconds, thirdMinute)
    ).toBe(thirdMinute)
    expect(
      alignTimeToInterval(
        followerPlayheadCover(
          fiveOpen,
          TIMEFRAMES['5m'].seconds,
          TIMEFRAMES['1m'].seconds,
          thirdMinute
        ),
        60
      ) - fiveOpen
    ).toBe(2 * 60)
  })
})

describe('timeframeSwitchAnchor', () => {
  it('keeps a mid-bar clock so 1m #3 does not jump to the 5m close', () => {
    const fiveOpen = alignTimeToInterval(1_700_000_000, TIMEFRAMES['5m'].seconds)
    const clock = playheadCoverEnd(fiveOpen + 60 * 2, 60)
    const anchor = timeframeSwitchAnchor(clock)
    expect(alignTimeToInterval(anchor, TIMEFRAMES['5m'].seconds)).toBe(fiveOpen)
    expect(alignTimeToInterval(anchor, 60)).toBe(fiveOpen + 60 * 2)
  })

  it('still lands on the last 1m after a completed 15m clock', () => {
    const open = alignTimeToInterval(1_700_000_000, TIMEFRAMES['15m'].seconds)
    const clock = playheadCoverEnd(open, TIMEFRAMES['15m'].seconds)
    const anchor = timeframeSwitchAnchor(clock)
    expect(alignTimeToInterval(anchor, 60) - open).toBe(14 * 60)
  })
})

describe('stepReplayClock', () => {
  it('moves by one UTC minute, not a chart-timezone wall minute', () => {
    const clock = playheadCoverEnd(1_699_999_200 + 120, 60)
    expect(stepReplayClock(clock, 1)).toBe(clock + 60)
    expect(stepReplayClock(clock, -1)).toBe(clock - 60)
  })
})

describe('defaultSecondaryTimeframe', () => {
  it('pairs 1m with 5m and other TFs with 1m', () => {
    expect(defaultSecondaryTimeframe('1m')).toBe('5m')
    expect(defaultSecondaryTimeframe('15m')).toBe('1m')
  })
})

describe('timeframe catalog', () => {
  it('keeps the canonical intervals in group order', () => {
    expect(TIMEFRAME_IDS).toEqual([
      '1m',
      '3m',
      '5m',
      '15m',
      '30m',
      '1h',
      '2h',
      '4h',
      '6h',
      '8h',
      '12h',
      '1d',
      '3d',
      '1w',
      '1M'
    ])
    expect(TIMEFRAME_GROUPS.map((group) => [...group.ids])).toEqual([
      ['1m', '3m', '5m', '15m', '30m'],
      ['1h', '2h', '4h', '6h', '8h', '12h'],
      ['1d', '3d', '1w', '1M']
    ])
    expect(TIMEFRAMES['1M'].binanceInterval).toBe('1M')
    expect(TIMEFRAMES['1M'].seconds).toBe(30 * 86400)
  })
})

describe('week and month buckets', () => {
  it('floors a Thursday to the previous Monday 00:00 UTC', () => {
    const thursday = Date.parse('2020-03-05T15:30:00.000Z') / 1000
    const monday = Date.parse('2020-03-02T00:00:00.000Z') / 1000
    const nextMonday = Date.parse('2020-03-09T00:00:00.000Z') / 1000
    const week = TIMEFRAMES['1w'].seconds

    expect(new Date(thursday * 1000).getUTCDay()).toBe(4)
    expect(bucketOpenSeconds(thursday, week)).toBe(monday)
    expect(alignTimeToInterval(thursday, week)).toBe(monday)
    expect(new Date(monday * 1000).toISOString()).toBe('2020-03-02T00:00:00.000Z')
    expect(bucketCoverEnd(monday, week)).toBe(nextMonday - 1)
    expect(playheadCoverEnd(monday, week)).toBe(nextMonday - 1)
    expect(new Date((nextMonday - 1) * 1000).toISOString()).toBe('2020-03-08T23:59:59.000Z')
  })

  it('uses calendar UTC months for 31-day March and leap February', () => {
    const month = TIMEFRAMES['1M'].seconds
    const marchMid = Date.parse('2020-03-31T12:00:00.000Z') / 1000
    const marchOpen = Date.parse('2020-03-01T00:00:00.000Z') / 1000
    const marchEnd = Date.parse('2020-03-31T23:59:59.000Z') / 1000

    expect(bucketOpenSeconds(marchMid, month)).toBe(marchOpen)
    expect(alignTimeToInterval(marchMid, month)).toBe(marchOpen)
    expect(new Date(marchOpen * 1000).toISOString()).toBe('2020-03-01T00:00:00.000Z')
    expect(bucketCoverEnd(marchOpen, month)).toBe(marchEnd)
    expect(playheadCoverEnd(marchOpen, month)).toBe(marchEnd)
    expect(new Date(marchEnd * 1000).toISOString()).toBe('2020-03-31T23:59:59.000Z')

    const febMid = Date.parse('2020-02-15T08:00:00.000Z') / 1000
    const febOpen = Date.parse('2020-02-01T00:00:00.000Z') / 1000
    const febEnd = Date.parse('2020-02-29T23:59:59.000Z') / 1000

    expect(bucketOpenSeconds(febMid, month)).toBe(febOpen)
    expect(alignTimeToInterval(febOpen, month)).toBe(febOpen)
    expect(new Date(febOpen * 1000).toISOString()).toBe('2020-02-01T00:00:00.000Z')
    expect(bucketCoverEnd(febOpen, month)).toBe(febEnd)
    expect(playheadCoverEnd(febOpen, month)).toBe(febEnd)
    expect(new Date(febEnd * 1000).toISOString()).toBe('2020-02-29T23:59:59.000Z')
  })
})
