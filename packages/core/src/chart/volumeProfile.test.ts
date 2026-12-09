import { describe, expect, it } from 'vitest'
import type { Candle } from '../candleUtils'
import {
  computeVolumeProfile,
  DEFAULT_VOLUME_PROFILE_SETTINGS,
  sanitizeVolumeProfileSettings,
  VOLUME_PROFILE_MAX_ROWS,
  volumeProfileRowValue,
  volumeProfileSourceBars
} from './volumeProfile'
import { parseDrawing } from './drawingSerialize'
import { drawingValues } from './drawingValues'
import {
  isTwoPointTool,
  isVolumeProfileDrawing,
  mapDrawingAnchors,
  remapDrawingTimes,
  type Drawing
} from './drawingGeometry'

function bar(time: number, low: number, high: number, volume?: number, up = true): Candle {
  return {
    time,
    open: up ? low : high,
    close: up ? high : low,
    low,
    high,
    ...(volume == null ? {} : { volume })
  }
}

const rows = (rowSize: number, valueAreaPct = 70) => ({
  ...DEFAULT_VOLUME_PROFILE_SETTINGS,
  rowsLayout: 'rows' as const,
  rowSize,
  valueAreaPct
})

describe('computeVolumeProfile', () => {
  it('returns null without bars', () => {
    expect(computeVolumeProfile([], rows(10))).toBeNull()
  })

  it('splits a bar volume across rows by price overlap', () => {
    const profile = computeVolumeProfile([bar(0, 0, 10, 100)], rows(10))!
    expect(profile.rows).toHaveLength(10)
    for (const row of profile.rows) expect(row.up).toBeCloseTo(10)
    expect(profile.total).toBeCloseTo(100)
  })

  it('separates up and down volume by bar direction', () => {
    const profile = computeVolumeProfile(
      [bar(0, 0, 10, 100, true), bar(60, 0, 10, 50, false)],
      rows(2)
    )!
    expect(profile.rows[0].up).toBeCloseTo(50)
    expect(profile.rows[0].down).toBeCloseTo(25)
  })

  it('finds the POC and grows the value area toward the heavier side', () => {
    const bars = [
      bar(0, 0, 1, 10),
      bar(60, 1, 2, 30),
      bar(120, 2, 3, 100),
      bar(180, 3, 4, 50),
      bar(240, 4, 5, 10)
    ]
    const profile = computeVolumeProfile(bars, rows(5))!
    expect(profile.pocIndex).toBe(2)
    expect(profile.poc).toBeCloseTo(2.5)
    // 70% of 200 = 140: POC (100) + above (50) = 150.
    expect(profile.valueAreaLow).toBe(2)
    expect(profile.valueAreaHigh).toBe(3)
    expect(profile.val).toBeCloseTo(2)
    expect(profile.vah).toBeCloseTo(4)
  })

  it('covers every row at 100%', () => {
    const bars = [bar(0, 0, 1, 10), bar(60, 1, 2, 1), bar(120, 2, 3, 10)]
    const profile = computeVolumeProfile(bars, rows(3, 100))!
    expect(profile.valueAreaLow).toBe(0)
    expect(profile.valueAreaHigh).toBe(2)
  })

  it('keeps a single row for a flat range', () => {
    const profile = computeVolumeProfile([bar(0, 5, 5, 40)], rows(24), { tickSize: 0.01 })!
    expect(profile.rows).toHaveLength(1)
    expect(profile.rows[0].up).toBe(40)
    expect(profile.poc).toBeCloseTo(5)
  })

  it('reports zero total when bars carry no volume', () => {
    const profile = computeVolumeProfile([bar(0, 0, 10), bar(60, 2, 8)], rows(4))!
    expect(profile.total).toBe(0)
    expect(profile.maxRowValue).toBe(0)
  })

  it('sizes rows by ticks and caps the row count', () => {
    const ticks = { ...rows(1), rowsLayout: 'ticks' as const, rowSize: 10 }
    const profile = computeVolumeProfile([bar(0, 1, 2, 10)], ticks, { tickSize: 0.01 })!
    expect(profile.rows).toHaveLength(10)
    expect(profile.rowHeight).toBeCloseTo(0.1)

    const tiny = computeVolumeProfile([bar(0, 0, 1000, 10)], { ...ticks, rowSize: 1 }, { tickSize: 0.01 })!
    expect(tiny.rows).toHaveLength(VOLUME_PROFILE_MAX_ROWS)
  })

  it('uses |up - down| for delta mode', () => {
    const profile = computeVolumeProfile(
      [bar(0, 0, 1, 10, true), bar(60, 0, 1, 30, false)],
      { ...rows(1), volumeMode: 'delta' }
    )!
    expect(volumeProfileRowValue(profile.rows[0], 'delta')).toBeCloseTo(20)
    expect(profile.maxRowValue).toBeCloseTo(20)
  })
})

describe('volumeProfileSourceBars', () => {
  const chart = [bar(0, 1, 2, 5), bar(3600, 2, 3, 5), bar(7200, 3, 4, 5), bar(10800, 4, 5, 5)]

  it('keeps chart bars in an inclusive, order-free range', () => {
    expect(volumeProfileSourceBars(chart, 7200, 3600, 3600).map((b) => b.time)).toEqual([3600, 7200])
  })

  it('replaces bars with lower-timeframe bars and keeps uncovered bars', () => {
    const ltf = [bar(3600, 2, 2.5, 1), bar(3660, 2.5, 3, 1), bar(7260, 3, 3.5, 1), bar(14400, 9, 9, 1)]
    const calls: [number, number][] = []
    const out = volumeProfileSourceBars(chart, 0, 10800, 3600, (from, to) => {
      calls.push([from, to])
      return ltf
    })
    expect(calls).toEqual([[0, 14400]])
    expect(out.map((b) => b.time)).toEqual([0, 3600, 3660, 7260, 10800])
  })

  it('includes the bar an anchor falls inside', () => {
    expect(volumeProfileSourceBars(chart, 3700, 7300, 3600).map((b) => b.time)).toEqual([3600, 7200])
    expect(volumeProfileSourceBars(chart, 20000, 30000, 3600)).toEqual([])
  })

  it('patches or appends the playhead bar inside the range', () => {
    const forming = bar(10800, 4, 6, 9)
    expect(volumeProfileSourceBars(chart, 7200, Infinity, 3600, null, forming).at(-1)).toBe(forming)
    const next = bar(14400, 5, 6, 1)
    expect(volumeProfileSourceBars(chart, 7200, Infinity, 3600, null, next).map((b) => b.time)).toEqual([
      7200, 10800, 14400
    ])
    expect(volumeProfileSourceBars(chart, 0, 3600, 3600, null, next)).toHaveLength(2)
  })

  it('falls back to chart bars when the provider has nothing', () => {
    expect(volumeProfileSourceBars(chart, 0, 3600, 3600, () => null)).toHaveLength(2)
  })
})

describe('sanitizeVolumeProfileSettings', () => {
  it('clamps values and falls back on bad input', () => {
    const s = sanitizeVolumeProfileSettings({
      rowSize: 5000,
      valueAreaPct: 0,
      volumeMode: 'nope',
      upColor: 'not a color',
      showPoc: false
    })
    expect(s.rowSize).toBe(1000)
    expect(s.valueAreaPct).toBe(1)
    expect(s.volumeMode).toBe('updown')
    expect(s.upColor).toBe(DEFAULT_VOLUME_PROFILE_SETTINGS.upColor)
    expect(s.showPoc).toBe(false)
  })
})

describe('volume profile drawings', () => {
  const fixed: Drawing = { id: 'a', type: 'vpfixed', t1: 100, p1: 1, t2: 200, p2: 2 }
  const anchored: Drawing = { id: 'b', type: 'vpanchored', t: 100, price: 1 }

  it('treats the fixed range as a two-point tool', () => {
    expect(isTwoPointTool('vpfixed')).toBe(true)
    expect(isTwoPointTool('vpanchored')).toBe(false)
    expect(isVolumeProfileDrawing(fixed)).toBe(true)
    expect(isVolumeProfileDrawing(anchored)).toBe(true)
  })

  it('round-trips through parseDrawing with settings', () => {
    expect(parseDrawing({ ...fixed, vp: { rowSize: 50 } })).toMatchObject({
      type: 'vpfixed',
      t2: 200,
      vp: { rowSize: 50, valueAreaPct: 70 }
    })
    expect(parseDrawing(anchored)).toEqual(anchored)
    expect(parseDrawing({ id: 'c', type: 'vpanchored', t: 1 })).toBeNull()
  })

  it('moves and remaps the anchored anchor', () => {
    expect(mapDrawingAnchors(anchored, (t) => t + 60, 0.5)).toEqual({ ...anchored, t: 160, price: 1.5 })
    expect(remapDrawingTimes({ ...anchored, t: 130 }, 60)).toMatchObject({ t: 120 })
  })

  it('reports the covered span', () => {
    expect(drawingValues({ ...fixed, t1: 300 })).toEqual({ type: 'vpfixed', from: 200, to: 300 })
    expect(drawingValues(anchored)).toEqual({ type: 'vpanchored', from: 100, to: null })
  })
})
