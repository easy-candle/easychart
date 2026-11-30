import type { Candle } from '../../candleUtils'
import { KeltnerChannels } from 'trading-signals'
import {
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint,
  type StudyOverlay
} from '../studyTypes'

const BASIS = '#FF6D00'
const BAND = '#2962FF'
const FILL = 'rgba(33, 150, 243, 0.05)'

const PERIOD = 20
const ATR_LENGTH = 10
const MULTIPLIER = 2

type StudySettings = Record<string, number | string | boolean>

const inputs = [
  {
    key: 'period',
    label: 'Period',
    type: 'number' as const,
    defaultValue: PERIOD,
    min: 1,
    step: 1
  },
  {
    key: 'atrLength',
    label: 'ATR length',
    type: 'number' as const,
    defaultValue: ATR_LENGTH,
    min: 1,
    step: 1
  },
  {
    key: 'multiplier',
    label: 'Multiplier',
    type: 'number' as const,
    defaultValue: MULTIPLIER,
    min: 0,
    step: 0.1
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
  id: 'keltner',
  label: 'Keltner Channels',
  group: 'Volatility',
  color: BASIS,
  kind: 'study',
  pane: 'price',
  plots: [
    {
      id: 'basis',
      title: 'Basis',
      kind: 'line',
      style: { color: BASIS, lineWidth: 1, lineStyle: 0 }
    },
    {
      id: 'upper',
      title: 'Upper',
      kind: 'line',
      style: { color: BAND, lineWidth: 1, lineStyle: 0 }
    },
    {
      id: 'lower',
      title: 'Lower',
      kind: 'line',
      style: { color: BAND, lineWidth: 1, lineStyle: 0 }
    }
  ],
  fills: [{ id: 'background', title: 'Background', from: 'upper', to: 'lower', color: FILL }],
  levels: [],
  compute(candles: Candle[], settings?: StudySettings): StudyOverlay {
    const period = numberSetting(settings, 'period', PERIOD, 1, true)
    const atrLength = numberSetting(settings, 'atrLength', ATR_LENGTH, 1, true)
    const multiplier = numberSetting(settings, 'multiplier', MULTIPLIER, 0)
    const basis: StudyPoint[] = []
    const upper: StudyPoint[] = []
    const lower: StudyPoint[] = []
    const channels = new KeltnerChannels({
      emaInterval: period,
      atrInterval: atrLength,
      multiplier
    })
    forEachStable(
      channels,
      candles,
      (candle) => candle,
      (candle, result) => {
        basis.push({ time: candle.time, value: result.middle })
        upper.push({ time: candle.time, value: result.upper })
        lower.push({ time: candle.time, value: result.lower })
      }
    )
    return finishStudy(base, { basis, upper, lower })
  }
} satisfies StudyIndicatorDefinition

export const definition = Object.assign(base, { inputs })
