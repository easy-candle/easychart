/** Market session windows in each venue's wall clock. Candle times stay UTC unix seconds. */

import { parseSessionParts, sessionDateTimeParts } from './chartTimezone'

export type TradingSessionId = 'sydney' | 'tokyo' | 'london' | 'newyork'

export type TradingSessionConfig = {
  id: TradingSessionId
  label: string
  timeZone: string
  start: string
  end: string
  color: string
  enabled: boolean
}

export type TradingSessionSettings = {
  sessions: TradingSessionConfig[]
  skipWeekends: boolean
}

const SESSION_TEMPLATES: readonly TradingSessionConfig[] = [
  {
    id: 'sydney',
    label: 'Sydney',
    timeZone: 'Australia/Sydney',
    start: '08:00',
    end: '17:00',
    color: '#22d3ee',
    enabled: false
  },
  {
    id: 'tokyo',
    label: 'Tokyo',
    timeZone: 'Asia/Tokyo',
    start: '09:00',
    end: '18:00',
    color: '#a78bfa',
    enabled: false
  },
  {
    id: 'london',
    label: 'London',
    timeZone: 'Europe/London',
    start: '08:00',
    end: '16:30',
    color: '#fbbf24',
    enabled: true
  },
  {
    id: 'newyork',
    label: 'New York',
    timeZone: 'America/New_York',
    start: '08:00',
    end: '17:00',
    color: '#34d399',
    enabled: true
  }
]

function cloneSessions(): TradingSessionConfig[] {
  return SESSION_TEMPLATES.map((session) => ({ ...session }))
}

export const DEFAULT_TRADING_SESSION_SETTINGS: TradingSessionSettings = {
  sessions: cloneSessions(),
  skipWeekends: true
}

const CLOCK_TIME = /^(\d{2}):(\d{2})$/
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
const DAY_SECONDS = 86400

type Ymd = {
  year: number
  month: number
  day: number
}

type SessionWindow = {
  open: number
  close: number
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isSessionId(value: unknown): value is TradingSessionId {
  return value === 'sydney' || value === 'tokyo' || value === 'london' || value === 'newyork'
}

/** Minutes from local midnight, or null when the clock string is not HH:mm. */
function clockMinutes(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const match = CLOCK_TIME.exec(value)
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) return null
  return hour * 60 + minute
}

function isOvernight(session: TradingSessionConfig): boolean {
  const start = clockMinutes(session.start)
  const end = clockMinutes(session.end)
  if (start == null || end == null) return false
  return end <= start
}

function formatYmd(date: Ymd): string {
  return `${date.year}-${pad2(date.month)}-${pad2(date.day)}`
}

function shiftDate(date: Ymd, days: number): Ymd {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days))
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate()
  }
}

function dateKey(date: Ymd): number {
  return date.year * 10000 + date.month * 100 + date.day
}

/** Weekday of a session-local calendar date. Saturday and Sunday are 6 and 0. */
function isWeekend(date: Ymd): boolean {
  const weekday = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay()
  return weekday === 0 || weekday === 6
}

function formatClock(unixSeconds: number, timeZone: string): string | null {
  const parts = sessionDateTimeParts(unixSeconds, timeZone)
  if (!parts) return null
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`
}

function sessionWindow(session: TradingSessionConfig, openDay: Ymd): SessionWindow | null {
  const start = clockMinutes(session.start)
  const end = clockMinutes(session.end)
  if (start == null || end == null) return null
  const closeDay = end <= start ? shiftDate(openDay, 1) : openDay
  const open = parseSessionParts(formatYmd(openDay), session.start, session.timeZone)
  const close = parseSessionParts(formatYmd(closeDay), session.end, session.timeZone)
  if (open == null || close == null || close <= open) return null
  return { open, close }
}

function sessionOverrides(value: unknown): Map<TradingSessionId, Record<string, unknown>> {
  const overrides = new Map<TradingSessionId, Record<string, unknown>>()
  if (!isPlainRecord(value) || !Array.isArray(value.sessions)) return overrides
  for (const item of value.sessions) {
    if (!isPlainRecord(item) || !isSessionId(item.id) || overrides.has(item.id)) continue
    overrides.set(item.id, item)
  }
  return overrides
}

export function sanitizeTradingSessionSettings(value: unknown): TradingSessionSettings {
  const overrides = sessionOverrides(value)
  const sessions = SESSION_TEMPLATES.map((template) => {
    const raw = overrides.get(template.id)
    if (!raw) return { ...template }
    return {
      id: template.id,
      label: template.label,
      timeZone: template.timeZone,
      start: clockMinutes(raw.start) == null ? template.start : String(raw.start),
      end: clockMinutes(raw.end) == null ? template.end : String(raw.end),
      color:
        typeof raw.color === 'string' && HEX_COLOR.test(raw.color) ? raw.color : template.color,
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : template.enabled
    }
  })
  const skipWeekends =
    isPlainRecord(value) && typeof value.skipWeekends === 'boolean' ? value.skipWeekends : true
  return { sessions, skipWeekends }
}

export type SessionMark = {
  id: string
  sessionId: TradingSessionId
  label: string
  time: number
  kind: 'open' | 'close'
  color: string
}

function forEachOpenDay(
  fromUnix: number,
  toUnix: number,
  timeZone: string,
  visit: (day: Ymd) => void
): void {
  const fromParts = sessionDateTimeParts(fromUnix, timeZone)
  const toParts = sessionDateTimeParts(toUnix, timeZone)
  if (!fromParts || !toParts) return

  let cursor = shiftDate(
    { year: fromParts.year, month: fromParts.month, day: fromParts.day },
    -1
  )
  const end = shiftDate({ year: toParts.year, month: toParts.month, day: toParts.day }, 1)
  const endKey = dateKey(end)

  while (dateKey(cursor) <= endKey) {
    visit(cursor)
    const next = shiftDate(cursor, 1)
    if (dateKey(next) <= dateKey(cursor)) return
    cursor = next
  }
}

function pushMark(
  marks: SessionMark[],
  session: TradingSessionConfig,
  kind: 'open' | 'close',
  time: number,
  spanFrom: number,
  spanTo: number,
  chartTimeZone: string
): void {
  if (time < spanFrom || time > spanTo) return
  const clock = formatClock(time, chartTimeZone)
  if (!clock) return
  marks.push({
    id: `${session.id}-${kind}-${time}`,
    sessionId: session.id,
    label: `${session.label} ${clock}`,
    time,
    kind,
    color: session.color
  })
}

export function sessionMarksInRange(
  fromUnix: number,
  toUnix: number,
  settings: TradingSessionSettings,
  chartTimeZone: string
): SessionMark[] {
  if (!Number.isFinite(fromUnix) || !Number.isFinite(toUnix)) return []

  const spanFrom = fromUnix - DAY_SECONDS
  const spanTo = toUnix + DAY_SECONDS
  const marks: SessionMark[] = []

  for (const session of settings.sessions) {
    if (!session.enabled) continue
    forEachOpenDay(spanFrom, spanTo, session.timeZone, (openDay) => {
      if (settings.skipWeekends && isWeekend(openDay)) return
      const window = sessionWindow(session, openDay)
      if (!window) return
      pushMark(marks, session, 'open', window.open, spanFrom, spanTo, chartTimeZone)
      pushMark(marks, session, 'close', window.close, spanFrom, spanTo, chartTimeZone)
    })
  }

  marks.sort((a, b) => a.time - b.time || a.sessionId.localeCompare(b.sessionId))
  return marks
}

export type ActiveSession = {
  id: TradingSessionId
  label: string
  color: string
  windowLabel: string
}

export function sessionsActiveAt(
  unixSeconds: number,
  settings: TradingSessionSettings,
  chartTimeZone: string
): ActiveSession[] {
  if (!Number.isFinite(unixSeconds)) return []

  const active: ActiveSession[] = []
  for (const session of settings.sessions) {
    if (!session.enabled) continue
    const parts = sessionDateTimeParts(unixSeconds, session.timeZone)
    if (!parts) continue

    const today: Ymd = { year: parts.year, month: parts.month, day: parts.day }
    const openDays = [today]
    if (isOvernight(session)) openDays.push(shiftDate(today, -1))

    for (const openDay of openDays) {
      if (settings.skipWeekends && isWeekend(openDay)) continue
      const window = sessionWindow(session, openDay)
      if (!window || unixSeconds < window.open || unixSeconds >= window.close) continue
      const openClock = formatClock(window.open, chartTimeZone)
      const closeClock = formatClock(window.close, chartTimeZone)
      if (!openClock || !closeClock) continue
      active.push({
        id: session.id,
        label: session.label,
        color: session.color,
        windowLabel: `${openClock}\u2013${closeClock}`
      })
      break
    }
  }

  return active
}
