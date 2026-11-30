import type { Candle } from '../../candleUtils'
import { PSAR } from 'trading-signals'
import {
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint,
  type StudyOverlay
} from '../studyTypes'

const COLOR = '#2962FF'
const STEP = 0.02
const MAX = 0.2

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
    id: 'psar',
    label: 'Parabolic SAR',
    group: 'Trend',
    color: COLOR,
    kind: 'study' as const,
    pane: 'price' as const,
    plots: [{ id: 'psar', title: 'SAR', kind: 'dots' as const, style: { color: COLOR, lineWidth: 1, lineStyle: 0 as const } }],
    fills: [],
    levels: [],
    compute(candles: Candle[], settings?: Record<string, number | string | boolean>): StudyOverlay {
      const psar: StudyPoint[] = []
      const indicator = new PSAR({
        accelerationStep: readNumber(settings, 'step', STEP),
        accelerationMax: readNumber(settings, 'max', MAX)
      })
      forEachStable(indicator, candles, (candle) => candle, (candle, value) => {
        psar.push({ time: candle.time, value })
      })
      return finishStudy(definition, { psar })
    }
  } satisfies StudyIndicatorDefinition,
  {
    inputs: [
      { key: 'step', label: 'Step', type: 'number' as const, defaultValue: STEP, min: 0.01, step: 0.01 },
      { key: 'max', label: 'Maximum', type: 'number' as const, defaultValue: MAX, min: 0.01, step: 0.01 }
    ]
  }
)
