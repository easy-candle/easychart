import type { Candle } from '../../candleUtils'
import { Aroon } from 'trading-signals'
import {
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint
} from '../studyTypes'

const UP = '#2962FF'
const DOWN = '#FF6D00'

type IndicatorSettings = Record<string, number | string | boolean>

function readPeriod(settings: IndicatorSettings | undefined, key: string, fallback: number): number {
  const raw = settings?.[key]
  if (typeof raw === 'boolean' || raw == null || raw === '') return fallback
  const period = Math.floor(Number(raw))
  return Number.isFinite(period) && period >= 1 ? period : fallback
}

export const definition: StudyIndicatorDefinition = {
  id: 'aroon',
  label: 'Aroon',
  group: 'Trend',
  color: UP,
  kind: 'study',
  pane: 'oscillator',
  scale: { min: 0, max: 100 },
  plots: [
    { id: 'up', title: 'Aroon Up', kind: 'line', style: { color: UP, lineWidth: 1, lineStyle: 0 } },
    { id: 'down', title: 'Aroon Down', kind: 'line', style: { color: DOWN, lineWidth: 1, lineStyle: 0 } }
  ],
  fills: [],
  levels: [],
  compute(candles: Candle[], settings?: IndicatorSettings) {
    const period = readPeriod(settings, 'period', 14)
    const up: StudyPoint[] = []
    const down: StudyPoint[] = []
    forEachStable(new Aroon(period), candles, (candle) => candle, (candle, result) => {
      up.push({ time: candle.time, value: result.aroonUp })
      down.push({ time: candle.time, value: result.aroonDown })
    })
    return finishStudy(definition, { up, down })
  }
}

Object.assign(definition, {
  inputs: [{ key: 'period', label: 'Period', type: 'number' as const, defaultValue: 14, min: 1, step: 1 }]
})
