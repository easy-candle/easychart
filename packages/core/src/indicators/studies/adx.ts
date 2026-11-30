import type { Candle } from '../../candleUtils'
import { ADX } from 'trading-signals'
import {
  LEVEL_STYLE,
  finishStudy,
  type StudyIndicatorDefinition,
  type StudyPoint
} from '../studyTypes'

const ADX_COLOR = '#FF6D00'
const PLUS = '#2962FF'
const MINUS = '#EF5350'

type IndicatorSettings = Record<string, number | string | boolean>

function readPeriod(settings: IndicatorSettings | undefined, key: string, fallback: number): number {
  const raw = settings?.[key]
  if (typeof raw === 'boolean' || raw == null || raw === '') return fallback
  const period = Math.floor(Number(raw))
  return Number.isFinite(period) && period >= 1 ? period : fallback
}

export const definition: StudyIndicatorDefinition = {
  id: 'adx',
  label: 'Average Directional Index',
  group: 'Trend',
  color: ADX_COLOR,
  kind: 'study',
  pane: 'oscillator',
  plots: [
    { id: 'adx', title: 'ADX', kind: 'line', style: { color: ADX_COLOR, lineWidth: 1, lineStyle: 0 } },
    { id: 'plus', title: '+DI', kind: 'line', style: { color: PLUS, lineWidth: 1, lineStyle: 0 } },
    { id: 'minus', title: '−DI', kind: 'line', style: { color: MINUS, lineWidth: 1, lineStyle: 0 } }
  ],
  fills: [],
  levels: [{ id: 'trend', title: 'Trend', value: 20, style: { ...LEVEL_STYLE } }],
  compute(candles: Candle[], settings?: IndicatorSettings) {
    const period = readPeriod(settings, 'period', 14)
    const adx: StudyPoint[] = []
    const plus: StudyPoint[] = []
    const minus: StudyPoint[] = []
    const indicator = new ADX(period)
    for (const candle of candles) {
      indicator.add(candle)
      if (typeof indicator.pdi === 'number' && typeof indicator.mdi === 'number') {
        plus.push({ time: candle.time, value: indicator.pdi * 100 })
        minus.push({ time: candle.time, value: indicator.mdi * 100 })
      }
      if (!indicator.isStable) continue
      const value = indicator.getResult()
      if (value == null) continue
      adx.push({ time: candle.time, value })
    }
    return finishStudy(definition, { adx, plus, minus })
  }
}

Object.assign(definition, {
  inputs: [{ key: 'period', label: 'Period', type: 'number' as const, defaultValue: 14, min: 1, step: 1 }]
})
