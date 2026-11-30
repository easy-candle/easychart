import type { Candle } from '../../candleUtils'
import { RSI } from 'trading-signals'
import {
  LEVEL_STYLE,
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint
} from '../studyTypes'

const COLOR = '#7E57C2'
const FILL = 'rgba(126, 87, 194, 0.1)'

type IndicatorSettings = Record<string, number | string | boolean>

function readPeriod(settings: IndicatorSettings | undefined, key: string, fallback: number): number {
  const raw = settings?.[key]
  if (typeof raw === 'boolean' || raw == null || raw === '') return fallback
  const period = Math.floor(Number(raw))
  return Number.isFinite(period) && period >= 1 ? period : fallback
}

export const definition: StudyIndicatorDefinition = {
  id: 'rsi',
  label: 'Relative Strength Index',
  group: 'Oscillators',
  color: COLOR,
  kind: 'study',
  pane: 'oscillator',
  scale: { min: 0, max: 100 },
  plots: [
    { id: 'rsi', title: 'RSI', kind: 'line', style: { color: COLOR, lineWidth: 1, lineStyle: 0 } },
    {
      id: 'bandUpper',
      title: 'Upper band',
      kind: 'line',
      style: { color: COLOR, lineWidth: 1, lineStyle: 0, visible: false }
    },
    {
      id: 'bandLower',
      title: 'Lower band',
      kind: 'line',
      style: { color: COLOR, lineWidth: 1, lineStyle: 0, visible: false }
    }
  ],
  fills: [{ id: 'background', title: 'Background', from: 'bandUpper', to: 'bandLower', color: FILL }],
  levels: [
    { id: 'overbought', title: 'Overbought', value: 70, style: { ...LEVEL_STYLE } },
    { id: 'oversold', title: 'Oversold', value: 30, style: { ...LEVEL_STYLE } }
  ],
  compute(candles: Candle[], settings?: IndicatorSettings) {
    const period = readPeriod(settings, 'period', 14)
    const rsi: StudyPoint[] = []
    const bandUpper: StudyPoint[] = []
    const bandLower: StudyPoint[] = []
    forEachStable(new RSI(period), candles, (candle) => candle.close, (candle, value) => {
      rsi.push({ time: candle.time, value })
      bandUpper.push({ time: candle.time, value: 70 })
      bandLower.push({ time: candle.time, value: 30 })
    })
    return finishStudy(definition, { rsi, bandUpper, bandLower })
  }
}

Object.assign(definition, {
  inputs: [{ key: 'period', label: 'Period', type: 'number' as const, defaultValue: 14, min: 1, step: 1 }]
})
