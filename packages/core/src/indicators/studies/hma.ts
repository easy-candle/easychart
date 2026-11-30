import type { Candle } from '../../candleUtils'
import { HMA } from 'trading-signals'
import {
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint,
  type StudyOverlay
} from '../studyTypes'

const COLOR = '#2962FF'
const PERIOD = 9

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
    id: 'hma',
    label: 'Hull MA',
    group: 'Moving averages',
    color: COLOR,
    kind: 'study' as const,
    pane: 'price' as const,
    plots: [{ id: 'hma', title: 'Hull MA', kind: 'line' as const, style: { color: COLOR, lineWidth: 1, lineStyle: 0 as const } }],
    fills: [],
    levels: [],
    compute(candles: Candle[], settings?: Record<string, number | string | boolean>): StudyOverlay {
      const hma: StudyPoint[] = []
      forEachStable(new HMA(readNumber(settings, 'period', PERIOD)), candles, (candle) => candle.close, (candle, result) => {
        hma.push({ time: candle.time, value: result })
      })
      return finishStudy(definition, { hma })
    }
  } satisfies StudyIndicatorDefinition,
  {
    inputs: [{ key: 'period', label: 'Period', type: 'number' as const, defaultValue: PERIOD, min: 1, step: 1 }]
  }
)
