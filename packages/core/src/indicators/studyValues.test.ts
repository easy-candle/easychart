import { describe, expect, it } from 'vitest'
import { formatStudyValue, indexAtTime, studyValuesAt } from './studyValues'
import type { StudyOverlay } from './studyTypes'

describe('formatStudyValue', () => {
  it('writes prices, percents and volumes', () => {
    expect(formatStudyValue(1.23456, undefined, 2)).toBe('1.23')
    expect(formatStudyValue(1.23456, { precision: 4 }, 2)).toBe('1.2346')
    expect(formatStudyValue(12.5, { type: 'percent' }, 1)).toBe('12.5%')
    expect(formatStudyValue(1234567, { type: 'volume' }, 5)).toBe('1.23M')
    expect(formatStudyValue(1500, { type: 'volume', precision: 0 }, 5)).toBe('2K')
    expect(formatStudyValue(-2_000_000_000, { type: 'volume' }, 5)).toBe('-2B')
    expect(formatStudyValue(950, { type: 'volume' }, 5)).toBe('950')
    expect(formatStudyValue(Number.NaN, undefined, 2)).toBe('∅')
  })
})

describe('indexAtTime', () => {
  it('finds a time in a sorted list', () => {
    const items = [{ time: 1 }, { time: 3 }, { time: 7 }]
    expect(indexAtTime(items, 3)).toBe(1)
    expect(indexAtTime(items, 7)).toBe(2)
    expect(indexAtTime(items, 4)).toBe(-1)
    expect(indexAtTime([], 4)).toBe(-1)
  })
})

describe('studyValuesAt', () => {
  const overlay: StudyOverlay = {
    id: 's',
    type: 'study',
    pane: 'oscillator',
    precision: 3,
    plots: [
      {
        id: 'a',
        title: 'A',
        kind: 'line',
        data: [
          { time: 1, value: 1.5 },
          { time: 2, value: 2.25, color: '#FF0000' }
        ],
        style: { color: '#0000FF', lineWidth: 1, lineStyle: 0 }
      },
      {
        id: 'b',
        title: 'B',
        kind: 'line',
        data: [{ time: 2, value: 50 }],
        style: { color: '#00FF00', lineWidth: 1, lineStyle: 0, visible: false },
        format: { type: 'percent', precision: 0 },
        legendValue: false
      }
    ],
    fills: [],
    levels: [],
    candles: [
      {
        id: 'c',
        title: 'Candles',
        style: 'candle',
        data: [{ time: 2, open: 1, high: 4, low: 0.5, close: 3 }],
        dataWindowValue: false
      }
    ]
  }

  it('gives each plot value at the bar with its color and format', () => {
    expect(studyValuesAt(overlay, 2, 'dataWindow', 2)).toEqual([
      { id: 'a', title: 'A', color: '#FF0000', value: 2.25, text: '2.250' },
      { id: 'b', title: 'B', color: '#00FF00', value: 50, text: '50%' }
    ])
  })

  it('leaves out plots hidden from the legend and splits candles into O H L C', () => {
    const rows = studyValuesAt(overlay, 2, 'legend', 2)
    expect(rows.map((row) => `${row.label ?? row.title} ${row.text}`)).toEqual([
      'A 2.250',
      'O 1.000',
      'H 4.000',
      'L 0.500',
      'C 3.000'
    ])
    expect(rows[1].color).toBe('#26A69A')
  })

  it('writes ∅ on a bar without a value', () => {
    const rows = studyValuesAt(overlay, 1, 'legend', 2)
    expect(rows.map((row) => row.text)).toEqual(['1.500', '∅', '∅', '∅', '∅'])
  })
})
