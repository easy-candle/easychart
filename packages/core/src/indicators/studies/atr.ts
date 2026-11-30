import type { Candle } from '../../candleUtils'
import { ATR } from 'trading-signals'
import {
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint,
  type StudyOverlay
} from '../studyTypes'

const COLOR = '#7E57C2'

const PERIOD = 14

type StudySettings = Record<string, number | string | boolean>

const inputs = [
  {
    key: 'period',
    label: 'ATR length',
    type: 'number' as const,
    defaultValue: PERIOD,
    min: 1,
    step: 1
  }
]

function numberSetting(
  settings: StudySettings | undefined,
  key: string,
  fallback: number,
  min: number,
  integer = false
): number {
  const raw = settings?.[key]
  const parsed = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : Number.NaN
  const value = Number.isFinite(parsed) ? parsed : fallback
  const bounded = Math.max(min, value)
  return integer ? Math.floor(bounded) : bounded
}

const base = {
  id: 'atr',
  label: 'Average True Range',
  group: 'Volatility',
  color: COLOR,
  kind: 'study',
  pane: 'oscillator',
  plots: [
    { id: 'atr', title: 'ATR', kind: 'line', style: { color: COLOR, lineWidth: 1, lineStyle: 0 } }
  ],
  fills: [],
  levels: [],
  compute(candles: Candle[], settings?: StudySettings): StudyOverlay {
    const period = numberSetting(settings, 'period', PERIOD, 1, true)
    const atr: StudyPoint[] = []
    forEachStable(
      new ATR(period),
      candles,
      (candle) => candle,
      (candle, value) => {
        atr.push({ time: candle.time, value })
      }
    )
    return finishStudy(base, { atr })
  }
} satisfies StudyIndicatorDefinition

export const definition = Object.assign(base, { inputs })
