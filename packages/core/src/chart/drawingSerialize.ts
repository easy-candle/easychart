import {
  POSITION_SPAN_DEFAULT,
  type Drawing,
  type DrawingStyle,
  type FibLevelConfig
} from './drawingGeometry'
import { sanitizeVolumeProfileSettings, type VolumeProfileSettings } from './volumeProfile'

/** Profile inputs from untrusted JSON; undefined when absent. */
export function parseVolumeProfileSettings(raw: unknown): VolumeProfileSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  return sanitizeVolumeProfileSettings(raw)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

/** Keep the known style fields with valid values; undefined when none survive. */
export function parseDrawingStyle(raw: unknown): DrawingStyle | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const rec = raw as Record<string, unknown>
  const style: Partial<DrawingStyle> = {}
  if (nonEmptyString(rec.color)) style.color = rec.color
  if (isFiniteNumber(rec.lineWidth)) style.lineWidth = rec.lineWidth
  if (typeof rec.lineStyle === 'number') style.lineStyle = rec.lineStyle as DrawingStyle['lineStyle']
  if (nonEmptyString(rec.fillColor)) style.fillColor = rec.fillColor
  if (nonEmptyString(rec.tpColor)) style.tpColor = rec.tpColor
  if (nonEmptyString(rec.slColor)) style.slColor = rec.slColor
  return Object.keys(style).length > 0 ? (style as DrawingStyle) : undefined
}

export function parseFibLevels(raw: unknown): FibLevelConfig[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const levels: FibLevelConfig[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    if (!isFiniteNumber(rec.ratio)) continue
    const level: FibLevelConfig = { ratio: rec.ratio }
    if (nonEmptyString(rec.color)) level.color = rec.color
    if (typeof rec.lineStyle === 'number') level.lineStyle = rec.lineStyle as FibLevelConfig['lineStyle']
    levels.push(level)
  }
  return levels.length > 0 ? levels : undefined
}

/** A drawing from untrusted JSON, or null when its type or anchors are invalid. */
export function parseDrawing(raw: unknown): Drawing | null {
  if (!raw || typeof raw !== 'object') return null
  const rec = raw as Record<string, unknown>
  if (!nonEmptyString(rec.id)) return null
  const style = parseDrawingStyle(rec.style)
  const withStyle = style ? { style } : {}
  const hasTwoPoints =
    isFiniteNumber(rec.t1) && isFiniteNumber(rec.p1) && isFiniteNumber(rec.t2) && isFiniteNumber(rec.p2)

  switch (rec.type) {
    case 'hline':
      if (!isFiniteNumber(rec.price)) return null
      return { id: rec.id, type: 'hline', price: rec.price, ...withStyle }
    case 'vline':
      if (!isFiniteNumber(rec.time)) return null
      return { id: rec.id, type: 'vline', time: rec.time, ...withStyle }
    case 'trendline':
    case 'rect':
      if (!hasTwoPoints) return null
      return {
        id: rec.id,
        type: rec.type,
        t1: rec.t1 as number,
        p1: rec.p1 as number,
        t2: rec.t2 as number,
        p2: rec.p2 as number,
        ...withStyle
      }
    case 'fib': {
      if (!hasTwoPoints) return null
      const levels = parseFibLevels(rec.levels)
      return {
        id: rec.id,
        type: 'fib',
        t1: rec.t1 as number,
        p1: rec.p1 as number,
        t2: rec.t2 as number,
        p2: rec.p2 as number,
        ...withStyle,
        ...(levels ? { levels } : {})
      }
    }
    case 'fibchannel': {
      if (!hasTwoPoints || !isFiniteNumber(rec.t3) || !isFiniteNumber(rec.p3)) return null
      const levels = parseFibLevels(rec.levels)
      return {
        id: rec.id,
        type: 'fibchannel',
        t1: rec.t1 as number,
        p1: rec.p1 as number,
        t2: rec.t2 as number,
        p2: rec.p2 as number,
        t3: rec.t3,
        p3: rec.p3,
        ...withStyle,
        ...(levels ? { levels } : {})
      }
    }
    case 'long':
    case 'short':
      if (!isFiniteNumber(rec.t) || !isFiniteNumber(rec.entry)) return null
      return {
        id: rec.id,
        type: rec.type,
        t: rec.t,
        entry: rec.entry,
        target: isFiniteNumber(rec.target) ? rec.target : null,
        stop: isFiniteNumber(rec.stop) ? rec.stop : null,
        span: isFiniteNumber(rec.span) ? rec.span : POSITION_SPAN_DEFAULT,
        ...withStyle
      }
    case 'vpfixed': {
      if (!hasTwoPoints) return null
      const vp = parseVolumeProfileSettings(rec.vp)
      return {
        id: rec.id,
        type: 'vpfixed',
        t1: rec.t1 as number,
        p1: rec.p1 as number,
        t2: rec.t2 as number,
        p2: rec.p2 as number,
        ...withStyle,
        ...(vp ? { vp } : {})
      }
    }
    case 'vpanchored': {
      if (!isFiniteNumber(rec.t) || !isFiniteNumber(rec.price)) return null
      const vp = parseVolumeProfileSettings(rec.vp)
      return {
        id: rec.id,
        type: 'vpanchored',
        t: rec.t,
        price: rec.price,
        ...withStyle,
        ...(vp ? { vp } : {})
      }
    }
    default:
      return null
  }
}
