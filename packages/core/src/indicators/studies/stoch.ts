import type { Candle } from '../../candleUtils'
import { StochasticOscillator } from 'trading-signals'
import {
  LEVEL_STYLE,
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint
} from '../studyTypes'

const K = '#2962FF'
const D = '#FF6D00'

type IndicatorSettings = Record<string, number | string | boolean>

function readPeriod(settings: IndicatorSettings | undefined, key: string, fallback: number): number {
  const raw = settings?.[key]
  if (typeof raw === 'boolean' || raw == null || raw === '') return fallback
  const period = Math.floor(Number(raw))
  return Number.isFinite(period) && period >= 1 ? period : fallback
}

export const definition: StudyIndicatorDefinition = {
  id: 'stoch',
  label: 'Stochastic',
  group: 'Oscillators',
  color: K,
  kind: 'study',
  pane: 'oscillator',
  scale: { min: 0, max: 100 },
  plots: [
    { id: 'k', title: '%K', kind: 'line', style: { color: K, lineWidth: 1, lineStyle: 0 } },
    { id: 'd', title: '%D', kind: 'line', style: { color: D, lineWidth: 1, lineStyle: 0 } }
  ],
  fills: [],
  levels: [
    { id: 'overbought', title: 'Overbought', value: 80, style: { ...LEVEL_STYLE } },
    { id: 'oversold', title: 'Oversold', value: 20, style: { ...LEVEL_STYLE } }
  ],
  compute(candles: Candle[], settings?: IndicatorSettings) {
    const kPeriod = readPeriod(settings, 'k', 14)
    const smooth = readPeriod(settings, 'smooth', 3)
    const dPeriod = readPeriod(settings, 'd', 3)
    const k: StudyPoint[] = []
    const d: StudyPoint[] = []
    const oscillator = new StochasticOscillator({ kPeriod, kSlowingPeriod: smooth, dPeriod })
    forEachStable(oscillator, candles, (candle) => candle, (candle, result) => {
      k.push({ time: candle.time, value: result.stochK })
      d.push({ time: candle.time, value: result.stochD })
    })
    return finishStudy(definition, { k, d })
  }
}

Object.assign(definition, {
  inputs: [
    { key: 'k', label: '%K', type: 'number' as const, defaultValue: 14, min: 1, step: 1 },
    { key: 'smooth', label: 'Smooth', type: 'number' as const, defaultValue: 3, min: 1, step: 1 },
    { key: 'd', label: '%D', type: 'number' as const, defaultValue: 3, min: 1, step: 1 }
  ]
})
