import type { Candle } from '../../candleUtils'
import { AO } from 'trading-signals'
import {
  HISTOGRAM_PALETTE,
  finishStudy,
  histogramRole,
  type StudyIndicatorDefinition,
  type StudyPoint
} from '../studyTypes'

type IndicatorSettings = Record<string, number | string | boolean>

function readPeriod(settings: IndicatorSettings | undefined, key: string, fallback: number): number {
  const raw = settings?.[key]
  if (typeof raw === 'boolean' || raw == null || raw === '') return fallback
  const period = Math.floor(Number(raw))
  return Number.isFinite(period) && period >= 1 ? period : fallback
}

export const definition: StudyIndicatorDefinition = {
  id: 'ao',
  label: 'Awesome Oscillator',
  group: 'Oscillators',
  color: HISTOGRAM_PALETTE.growAbove,
  kind: 'study',
  pane: 'oscillator',
  plots: [
    {
      id: 'ao',
      title: 'AO',
      kind: 'histogram',
      style: { color: HISTOGRAM_PALETTE.growAbove, lineWidth: 1, lineStyle: 0 },
      palette: HISTOGRAM_PALETTE
    }
  ],
  fills: [],
  levels: [],
  compute(candles: Candle[], settings?: IndicatorSettings) {
    const fast = readPeriod(settings, 'fast', 5)
    const slow = readPeriod(settings, 'slow', 34)
    const ao: StudyPoint[] = []
    let previous = 0
    const indicator = new AO(fast, slow)
    for (const candle of candles) {
      indicator.add(candle)
      if (!indicator.isStable) continue
      const value = indicator.getResult()
      if (value == null) continue
      ao.push({ time: candle.time, value, role: histogramRole(value, previous) })
      previous = value
    }
    return finishStudy(definition, { ao })
  }
}

Object.assign(definition, {
  inputs: [
    { key: 'fast', label: 'Fast length', type: 'number' as const, defaultValue: 5, min: 1, step: 1 },
    { key: 'slow', label: 'Slow length', type: 'number' as const, defaultValue: 34, min: 1, step: 1 }
  ]
})
