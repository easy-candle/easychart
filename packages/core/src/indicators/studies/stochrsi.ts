import type { Candle } from '../../candleUtils'
import { SMA, StochasticRSI } from 'trading-signals'
import {
  LEVEL_STYLE,
  finishStudy,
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
  id: 'stochrsi',
  label: 'Stochastic RSI',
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
    const period = readPeriod(settings, 'period', 14)
    const kLength = readPeriod(settings, 'k', 3)
    const dLength = readPeriod(settings, 'd', 3)
    const k: StudyPoint[] = []
    const d: StudyPoint[] = []
    const oscillator =
      kLength === 3 && dLength === 3
        ? new StochasticRSI(period)
        : new StochasticRSI(period, undefined, { k: new SMA(kLength), d: new SMA(dLength) })
    for (const candle of candles) {
      oscillator.add(candle.close)
      if (!oscillator.smoothing.k.isStable || !oscillator.smoothing.d.isStable) continue
      const kValue = oscillator.smoothing.k.getResult()
      const dValue = oscillator.smoothing.d.getResult()
      if (kValue == null || dValue == null) continue
      k.push({ time: candle.time, value: kValue * 100 })
      d.push({ time: candle.time, value: dValue * 100 })
    }
    return finishStudy(definition, { k, d })
  }
}

Object.assign(definition, {
  inputs: [
    { key: 'period', label: 'Period', type: 'number' as const, defaultValue: 14, min: 1, step: 1 },
    { key: 'k', label: '%K', type: 'number' as const, defaultValue: 3, min: 1, step: 1 },
    { key: 'd', label: '%D', type: 'number' as const, defaultValue: 3, min: 1, step: 1 }
  ]
})
