import type { Candle } from '../../candleUtils'
import { CCI } from 'trading-signals'
import {
  LEVEL_STYLE,
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint
} from '../studyTypes'

const COLOR = '#2962FF'

type IndicatorSettings = Record<string, number | string | boolean>

function readPeriod(settings: IndicatorSettings | undefined, key: string, fallback: number): number {
  const raw = settings?.[key]
  if (typeof raw === 'boolean' || raw == null || raw === '') return fallback
  const period = Math.floor(Number(raw))
  return Number.isFinite(period) && period >= 1 ? period : fallback
}

export const definition: StudyIndicatorDefinition = {
  id: 'cci',
  label: 'Commodity Channel Index',
  group: 'Oscillators',
  color: COLOR,
  kind: 'study',
  pane: 'oscillator',
  plots: [{ id: 'cci', title: 'CCI', kind: 'line', style: { color: COLOR, lineWidth: 1, lineStyle: 0 } }],
  fills: [],
  levels: [
    { id: 'overbought', title: 'Overbought', value: 100, style: { ...LEVEL_STYLE } },
    { id: 'oversold', title: 'Oversold', value: -100, style: { ...LEVEL_STYLE } }
  ],
  compute(candles: Candle[], settings?: IndicatorSettings) {
    const period = readPeriod(settings, 'period', 20)
    const cci: StudyPoint[] = []
    forEachStable(new CCI(period), candles, (candle) => candle, (candle, value) => {
      cci.push({ time: candle.time, value })
    })
    return finishStudy(definition, { cci })
  }
}

Object.assign(definition, {
  inputs: [{ key: 'period', label: 'Period', type: 'number' as const, defaultValue: 20, min: 1, step: 1 }]
})
