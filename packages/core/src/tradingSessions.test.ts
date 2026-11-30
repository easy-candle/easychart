import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_TRADING_SESSION_SETTINGS,
  sanitizeTradingSessionSettings,
  sessionMarksInRange,
  sessionsActiveAt
} from './tradingSessions'
import type { TradingSessionConfig, TradingSessionSettings } from './tradingSessions'

/** Fixed replay instants. Session math must not call Date.now(). */
function utcSeconds(year: number, month: number, day: number, hour = 0, minute = 0): number {
  return Math.floor(Date.UTC(year, month - 1, day, hour, minute) / 1000)
}

const REPLAY_UNIX = utcSeconds(2024, 1, 15, 14)

function withSessions(
  patch: (session: TradingSessionConfig) => TradingSessionConfig,
  skipWeekends = DEFAULT_TRADING_SESSION_SETTINGS.skipWeekends
): TradingSessionSettings {
  return {
    skipWeekends,
    sessions: DEFAULT_TRADING_SESSION_SETTINGS.sessions.map(patch)
  }
}

describe('sanitizeTradingSessionSettings', () => {
  it('returns the four default sessions in order', () => {
    expect(sanitizeTradingSessionSettings(null)).toEqual(DEFAULT_TRADING_SESSION_SETTINGS)
    expect(
      sanitizeTradingSessionSettings(undefined).sessions.map((session) => session.id)
    ).toEqual(['sydney', 'tokyo', 'london', 'newyork'])
    expect(sanitizeTradingSessionSettings({}).skipWeekends).toBe(true)
    const sanitized = sanitizeTradingSessionSettings(DEFAULT_TRADING_SESSION_SETTINGS)
    expect(sanitized.sessions[0]).not.toBe(DEFAULT_TRADING_SESSION_SETTINGS.sessions[0])
  })

  it('keeps valid clocks and colors without retargeting id, label, or timeZone', () => {
    const sanitized = sanitizeTradingSessionSettings({
      skipWeekends: false,
      sessions: [
        {
          id: 'newyork',
          label: 'NYC',
          timeZone: 'UTC',
          start: '09:30',
          end: '16:00',
          color: '#abc',
          enabled: false
        },
        { id: 'london', start: '24:00', end: '16:30', color: 'red' },
        { id: 'tokyo', start: '09:00', end: '8:00', color: '#112233' }
      ]
    })

    expect(sanitized.skipWeekends).toBe(false)
    expect(sanitized.sessions.map((session) => session.id)).toEqual([
      'sydney',
      'tokyo',
      'london',
      'newyork'
    ])
    expect(sanitized.sessions[0]).toEqual(DEFAULT_TRADING_SESSION_SETTINGS.sessions[0])
    expect(sanitized.sessions[1]).toMatchObject({
      id: 'tokyo',
      label: 'Tokyo',
      timeZone: 'Asia/Tokyo',
      start: '09:00',
      end: '18:00',
      color: '#112233'
    })
    expect(sanitized.sessions[2]).toMatchObject({
      id: 'london',
      label: 'London',
      timeZone: 'Europe/London',
      start: '08:00',
      end: '16:30',
      color: '#fbbf24'
    })
    expect(sanitized.sessions[3]).toEqual({
      id: 'newyork',
      label: 'New York',
      timeZone: 'America/New_York',
      start: '09:30',
      end: '16:00',
      color: '#abc',
      enabled: false
    })
  })
})

describe('sessionMarksInRange', () => {
  it('places London 08:00 at 08:00 UTC in winter and 07:00 UTC in summer', () => {
    const winter = utcSeconds(2024, 1, 15, 8)
    const summer = utcSeconds(2024, 7, 15, 7)
    const winterMarks = sessionMarksInRange(
      winter,
      winter,
      DEFAULT_TRADING_SESSION_SETTINGS,
      'UTC'
    )
    const summerMarks = sessionMarksInRange(
      summer,
      summer,
      DEFAULT_TRADING_SESSION_SETTINGS,
      'Europe/London'
    )
    const winterOpen = winterMarks.find((mark) => mark.id === `london-open-${winter}`)
    const summerOpen = summerMarks.find((mark) => mark.id === `london-open-${summer}`)

    expect(winterOpen?.time).toBe(winter)
    expect(winterOpen?.label).toBe('London 08:00')
    expect(summerOpen?.time).toBe(summer)
    expect(summerOpen?.label).toBe('London 08:00')
    expect(
      winterMarks.find((mark) => mark.id === `london-close-${utcSeconds(2024, 1, 15, 16, 30)}`)
        ?.label
    ).toBe('London 16:30')
  })

  it('shifts New York 08:00 between EST and EDT', () => {
    const winter = utcSeconds(2024, 1, 15, 13)
    const summer = utcSeconds(2024, 7, 15, 12)
    const winterOpen = sessionMarksInRange(
      winter,
      winter,
      DEFAULT_TRADING_SESSION_SETTINGS,
      'America/New_York'
    ).find((mark) => mark.sessionId === 'newyork' && mark.kind === 'open' && mark.time === winter)
    const summerOpen = sessionMarksInRange(
      summer,
      summer,
      DEFAULT_TRADING_SESSION_SETTINGS,
      'UTC'
    ).find((mark) => mark.sessionId === 'newyork' && mark.kind === 'open' && mark.time === summer)

    expect(winterOpen?.time).toBe(winter)
    expect(winterOpen?.label).toBe('New York 08:00')
    expect(summerOpen?.time).toBe(summer)
    expect(summerOpen?.label).toBe('New York 12:00')
  })

  it('keeps Tokyo 09:00 at 00:00 UTC in January and July', () => {
    const january = utcSeconds(2024, 1, 15)
    const july = utcSeconds(2024, 7, 15)
    const tokyoOn = withSessions((session) =>
      session.id === 'tokyo' ? { ...session, enabled: true } : session
    )
    for (const open of [january, july]) {
      const mark = sessionMarksInRange(open, open, tokyoOn, 'UTC').find(
        (item) => item.sessionId === 'tokyo' && item.kind === 'open' && item.time === open
      )
      expect(mark?.time).toBe(open)
      expect(mark?.label).toBe('Tokyo 00:00')
    }
  })

  it('closes an overnight session on the next local day', () => {
    const settings = withSessions(
      (session) =>
        session.id === 'tokyo'
          ? { ...session, start: '22:00', end: '06:00', enabled: true }
          : { ...session, enabled: false },
      false
    )
    const open = utcSeconds(2024, 1, 15, 13)
    const close = utcSeconds(2024, 1, 15, 21)
    const marks = sessionMarksInRange(open, close, settings, 'UTC')

    expect(marks.some((mark) => mark.kind === 'open' && mark.time === open)).toBe(true)
    expect(marks.some((mark) => mark.kind === 'close' && mark.time === close)).toBe(true)
    expect(sessionsActiveAt(open, settings, 'Asia/Tokyo')).toEqual([
      {
        id: 'tokyo',
        label: 'Tokyo',
        color: '#a78bfa',
        windowLabel: '22:00\u201306:00'
      }
    ])
    expect(sessionsActiveAt(utcSeconds(2024, 1, 15, 18), settings, 'UTC')[0]?.windowLabel).toBe(
      '13:00\u201321:00'
    )
    expect(sessionsActiveAt(close, settings, 'UTC')).toEqual([])
    expect(sessionsActiveAt(utcSeconds(2024, 1, 15, 12), settings, 'UTC')).toEqual([])
  })

  it('treats an equal start and end as a close on the next local day', () => {
    const settings = withSessions(
      (session) =>
        session.id === 'london'
          ? { ...session, start: '17:00', end: '17:00' }
          : { ...session, enabled: false },
      false
    )
    const open = utcSeconds(2024, 1, 15, 17)
    const close = utcSeconds(2024, 1, 16, 17)
    const marks = sessionMarksInRange(open, open, settings, 'UTC')

    expect(marks.some((mark) => mark.id === `london-open-${open}`)).toBe(true)
    expect(marks.some((mark) => mark.id === `london-close-${close}`)).toBe(true)
    expect(sessionsActiveAt(utcSeconds(2024, 1, 16, 9), settings, 'UTC')[0]?.windowLabel).toBe(
      '17:00\u201317:00'
    )
  })

  it('skips Saturday and Sunday local opens when skipWeekends is set', () => {
    const saturdayLondon = utcSeconds(2024, 1, 13, 8)
    const sydneySaturday = utcSeconds(2024, 1, 12, 21)
    const sydneyMonday = utcSeconds(2024, 1, 14, 21)

    expect(new Date(sydneyMonday * 1000).getUTCDay()).toBe(0)

    const withSydney = withSessions((session) =>
      session.id === 'sydney' ? { ...session, enabled: true } : session
    )
    const skipped = sessionMarksInRange(saturdayLondon, sydneyMonday, withSydney, 'UTC')
    expect(
      skipped.some((mark) => mark.sessionId === 'london' && mark.time === saturdayLondon)
    ).toBe(false)
    expect(
      skipped.some((mark) => mark.sessionId === 'sydney' && mark.time === sydneySaturday)
    ).toBe(false)
    expect(
      skipped.some(
        (mark) => mark.sessionId === 'sydney' && mark.kind === 'open' && mark.time === sydneyMonday
      )
    ).toBe(true)
    expect(
      sessionsActiveAt(sydneyMonday, withSydney, 'UTC').map(
        (session) => session.id
      )
    ).toEqual(['sydney'])

    const kept = sessionMarksInRange(
      saturdayLondon,
      saturdayLondon,
      { ...DEFAULT_TRADING_SESSION_SETTINGS, skipWeekends: false },
      'UTC'
    )
    expect(
      kept.some(
        (mark) =>
          mark.sessionId === 'london' && mark.kind === 'open' && mark.time === saturdayLondon
      )
    ).toBe(true)
    const weekendSessions = { ...DEFAULT_TRADING_SESSION_SETTINGS, skipWeekends: false }
    expect(
      sessionsActiveAt(saturdayLondon, weekendSessions, 'UTC')
        .map((session) => session.id)
        .includes('london')
    ).toBe(true)
    expect(
      sessionsActiveAt(saturdayLondon, DEFAULT_TRADING_SESSION_SETTINGS, 'UTC')
        .map((session) => session.id)
        .includes('london')
    ).toBe(false)
  })

  it('returns only marks inside the one-day padded span, sorted by time then session id', () => {
    const day = utcSeconds(2024, 1, 16, 12)
    const marks = sessionMarksInRange(day, day, DEFAULT_TRADING_SESSION_SETTINGS, 'UTC')
    expect(
      marks.every((mark) => mark.time >= day - 86400 && mark.time <= day + 86400)
    ).toBe(true)
    expect(
      marks.some((mark) => mark.sessionId === 'london' && mark.time === utcSeconds(2024, 1, 15, 8))
    ).toBe(false)
    expect(
      marks.some(
        (mark) =>
          mark.sessionId === 'london' &&
          mark.kind === 'close' &&
          mark.time === utcSeconds(2024, 1, 15, 16, 30)
      )
    ).toBe(true)

    const onPadEdge = sessionMarksInRange(
      utcSeconds(2024, 1, 16, 8),
      utcSeconds(2024, 1, 16, 8),
      DEFAULT_TRADING_SESSION_SETTINGS,
      'UTC'
    )
    expect(onPadEdge.some((mark) => mark.id === `london-open-${utcSeconds(2024, 1, 15, 8)}`)).toBe(
      true
    )

    for (let i = 1; i < marks.length; i += 1) {
      const prev = marks[i - 1]
      const curr = marks[i]
      if (!prev || !curr) continue
      const ordered =
        prev.time < curr.time || (prev.time === curr.time && prev.sessionId <= curr.sessionId)
      expect(ordered).toBe(true)
    }

    const tied = utcSeconds(2024, 1, 15)
    const tiedMarks = sessionMarksInRange(
      tied,
      tied,
      withSessions((session) => {
        if (session.id === 'london') return { ...session, start: '00:00', end: '08:00' }
        if (session.id === 'tokyo') return { ...session, enabled: true }
        if (session.id === 'sydney' || session.id === 'newyork') {
          return { ...session, enabled: false }
        }
        return session
      }),
      'UTC'
    ).filter((mark) => mark.time === tied && mark.kind === 'open')
    expect(tiedMarks.map((mark) => mark.sessionId)).toEqual(['london', 'tokyo'])
  })

  it('omits disabled sessions', () => {
    const settings = withSessions((session) =>
      session.id === 'london' ? { ...session, enabled: false } : session
    )
    expect(
      sessionMarksInRange(REPLAY_UNIX, REPLAY_UNIX, settings, 'UTC').some(
        (mark) => mark.sessionId === 'london'
      )
    ).toBe(false)
    expect(sessionsActiveAt(REPLAY_UNIX, settings, 'UTC').map((session) => session.id)).toEqual([
      'newyork'
    ])
  })

  it('returns nothing for non-finite unix inputs', () => {
    expect(
      sessionMarksInRange(Number.NaN, REPLAY_UNIX, DEFAULT_TRADING_SESSION_SETTINGS, 'UTC')
    ).toEqual([])
    expect(
      sessionMarksInRange(
        REPLAY_UNIX,
        Number.POSITIVE_INFINITY,
        DEFAULT_TRADING_SESSION_SETTINGS,
        'UTC'
      )
    ).toEqual([])
    expect(sessionsActiveAt(Number.NaN, DEFAULT_TRADING_SESSION_SETTINGS, 'UTC')).toEqual([])
  })
})

describe('sessionsActiveAt', () => {
  it('returns both London and New York when their local windows overlap', () => {
    const active = sessionsActiveAt(REPLAY_UNIX, DEFAULT_TRADING_SESSION_SETTINGS, 'UTC')
    expect(active.map((session) => session.id)).toEqual(['london', 'newyork'])
    expect(active.find((session) => session.id === 'london')?.windowLabel).toBe('08:00\u201316:30')
    expect(active.find((session) => session.id === 'newyork')?.windowLabel).toBe('13:00\u201322:00')
    const londonClose = utcSeconds(2024, 1, 15, 16, 30)
    expect(
      sessionsActiveAt(londonClose, DEFAULT_TRADING_SESSION_SETTINGS, 'UTC').map(
        (session) => session.id
      )
    ).toEqual(['newyork'])
  })

  it('formats window labels in the chart timezone and does not call Date.now', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(0)
    try {
      const utc = sessionsActiveAt(REPLAY_UNIX, DEFAULT_TRADING_SESSION_SETTINGS, 'UTC')
      const newYork = sessionsActiveAt(
        REPLAY_UNIX,
        DEFAULT_TRADING_SESSION_SETTINGS,
        'America/New_York'
      )
      expect(utc.find((session) => session.id === 'london')?.windowLabel).toBe('08:00\u201316:30')
      expect(newYork.find((session) => session.id === 'london')?.windowLabel).toBe(
        '03:00\u201311:30'
      )
      expect(newYork.find((session) => session.id === 'newyork')?.windowLabel).toBe(
        '08:00\u201317:00'
      )

      const londonOpen = utcSeconds(2024, 1, 15, 8)
      const utcMark = sessionMarksInRange(
        REPLAY_UNIX,
        REPLAY_UNIX,
        DEFAULT_TRADING_SESSION_SETTINGS,
        'UTC'
      ).find((mark) => mark.id === `london-open-${londonOpen}`)
      const nyMark = sessionMarksInRange(
        REPLAY_UNIX,
        REPLAY_UNIX,
        DEFAULT_TRADING_SESSION_SETTINGS,
        'America/New_York'
      ).find((mark) => mark.id === `london-open-${londonOpen}`)
      expect(utcMark?.label).toBe('London 08:00')
      expect(nyMark?.label).toBe('London 03:00')
      expect(now).not.toHaveBeenCalled()
    } finally {
      now.mockRestore()
    }
  })
})
