import type { Candle } from '../../candleUtils'
import { SuperTrend } from 'trading-signals'
import {
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint,
  type StudyOverlay
} from '../studyTypes'

const UP = '#26A69A'
const DOWN = '#EF5350'
const PERIOD = 10
const MULTIPLIER = 3

function readNumber(
  settings: Record<string, number | string | boolean> | undefined,
  key: string,
  fallback: number
): number {
  const value = settings?.[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export const definition = Object.assign(
  {
    id: 'supertrend',
    label: 'SuperTrend',
    group: 'Trend',
    color: UP,
    kind: 'study' as const,
    pane: 'price' as const,
    plots: [
      {
        id: 'supertrend',
        title: 'SuperTrend',
        kind: 'line' as const,
        style: { color: UP, lineWidth: 1, lineStyle: 0 as const },
        downColor: DOWN
      }
    ],
    fills: [],
    levels: [],
    compute(candles: Candle[], settings?: Record<string, number | string | boolean>): StudyOverlay {
      const supertrend: StudyPoint[] = []
      const indicator = new SuperTrend({
        interval: readNumber(settings, 'period', PERIOD),
        multiplier: readNumber(settings, 'multiplier', MULTIPLIER)
      })
      forEachStable(indicator, candles, (candle) => candle, (candle, result) => {
        supertrend.push({
          time: candle.time,
          value: result.supertrend,
          role: result.trend === 'BULLISH' ? 'up' : 'down'
        })
      })
      return finishStudy(definition, { supertrend })
    }
  } satisfies StudyIndicatorDefinition,
  {
    inputs: [
      { key: 'period', label: 'Period', type: 'number' as const, defaultValue: PERIOD, min: 1, step: 1 },
      { key: 'multiplier', label: 'Multiplier', type: 'number' as const, defaultValue: MULTIPLIER, min: 0.1, step: 0.1 }
    ]
  }
)
