import type { Candle } from '../../candleUtils'
import { ROC } from 'trading-signals'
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
  id: 'roc',
  label: 'Rate of Change',
  group: 'Oscillators',
  color: COLOR,
  kind: 'study',
  pane: 'oscillator',
  plots: [{ id: 'roc', title: 'ROC', kind: 'line', style: { color: COLOR, lineWidth: 1, lineStyle: 0 } }],
  fills: [],
  levels: [{ id: 'zero', title: 'Zero', value: 0, style: { ...LEVEL_STYLE } }],
  compute(candles: Candle[], settings?: IndicatorSettings) {
    const period = readPeriod(settings, 'period', 9)
    const roc: StudyPoint[] = []
    forEachStable(new ROC(period), candles, (candle) => candle.close, (candle, value) => {
      roc.push({ time: candle.time, value: value * 100 })
    })
    return finishStudy(definition, { roc })
  }
}

Object.assign(definition, {
  inputs: [{ key: 'period', label: 'Period', type: 'number' as const, defaultValue: 9, min: 1, step: 1 }]
})
