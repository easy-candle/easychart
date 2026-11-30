import type { Candle } from '../../candleUtils'
import { WilliamsR } from 'trading-signals'
import {
  LEVEL_STYLE,
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint
} from '../studyTypes'

const COLOR = '#7E57C2'

type IndicatorSettings = Record<string, number | string | boolean>

function readPeriod(settings: IndicatorSettings | undefined, key: string, fallback: number): number {
  const raw = settings?.[key]
  if (typeof raw === 'boolean' || raw == null || raw === '') return fallback
  const period = Math.floor(Number(raw))
  return Number.isFinite(period) && period >= 1 ? period : fallback
}

export const definition: StudyIndicatorDefinition = {
  id: 'willr',
  label: 'Williams %R',
  group: 'Oscillators',
  color: COLOR,
  kind: 'study',
  pane: 'oscillator',
  scale: { min: -100, max: 0 },
  plots: [{ id: 'willr', title: '%R', kind: 'line', style: { color: COLOR, lineWidth: 1, lineStyle: 0 } }],
  fills: [],
  levels: [
    { id: 'overbought', title: 'Overbought', value: -20, style: { ...LEVEL_STYLE } },
    { id: 'oversold', title: 'Oversold', value: -80, style: { ...LEVEL_STYLE } }
  ],
  compute(candles: Candle[], settings?: IndicatorSettings) {
    const period = readPeriod(settings, 'period', 14)
    const willr: StudyPoint[] = []
    forEachStable(new WilliamsR(period), candles, (candle) => candle, (candle, value) => {
      willr.push({ time: candle.time, value })
    })
    return finishStudy(definition, { willr })
  }
}

Object.assign(definition, {
  inputs: [{ key: 'period', label: 'Period', type: 'number' as const, defaultValue: 14, min: 1, step: 1 }]
})
