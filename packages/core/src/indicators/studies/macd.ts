import type { Candle } from '../../candleUtils'
import { EMA, MACD } from 'trading-signals'
import {
  HISTOGRAM_PALETTE,
  LEVEL_STYLE,
  finishStudy,
  histogramRole,
  type StudyIndicatorDefinition,
  type StudyPoint
} from '../studyTypes'

const MACD_COLOR = '#2962FF'
const SIGNAL = '#FF6D00'

type IndicatorSettings = Record<string, number | string | boolean>

function readPeriod(settings: IndicatorSettings | undefined, key: string, fallback: number): number {
  const raw = settings?.[key]
  if (typeof raw === 'boolean' || raw == null || raw === '') return fallback
  const period = Math.floor(Number(raw))
  return Number.isFinite(period) && period >= 1 ? period : fallback
}

export const definition: StudyIndicatorDefinition = {
  id: 'macd',
  label: 'MACD',
  group: 'Oscillators',
  color: MACD_COLOR,
  kind: 'study',
  pane: 'oscillator',
  plots: [
    { id: 'macd', title: 'MACD', kind: 'line', style: { color: MACD_COLOR, lineWidth: 1, lineStyle: 0 } },
    { id: 'signal', title: 'Signal', kind: 'line', style: { color: SIGNAL, lineWidth: 1, lineStyle: 0 } },
    {
      id: 'histogram',
      title: 'Histogram',
      kind: 'histogram',
      style: { color: HISTOGRAM_PALETTE.growAbove, lineWidth: 1, lineStyle: 0 },
      palette: HISTOGRAM_PALETTE
    }
  ],
  fills: [],
  levels: [{ id: 'zero', title: 'Zero', value: 0, style: { ...LEVEL_STYLE } }],
  compute(candles: Candle[], settings?: IndicatorSettings) {
    const fast = readPeriod(settings, 'fast', 12)
    const slow = readPeriod(settings, 'slow', 26)
    const signalPeriod = readPeriod(settings, 'signal', 9)
    const macd: StudyPoint[] = []
    const signal: StudyPoint[] = []
    const histogram: StudyPoint[] = []
    let previous = 0
    const indicator = new MACD(new EMA(fast), new EMA(slow), new EMA(signalPeriod))
    for (const candle of candles) {
      indicator.add(candle.close)
      if (!indicator.isStable) continue
      const result = indicator.getResult()
      if (!result) continue
      macd.push({ time: candle.time, value: result.macd })
      signal.push({ time: candle.time, value: result.signal })
      histogram.push({
        time: candle.time,
        value: result.histogram,
        role: histogramRole(result.histogram, previous)
      })
      previous = result.histogram
    }
    return finishStudy(definition, { macd, signal, histogram })
  }
}

Object.assign(definition, {
  inputs: [
    { key: 'fast', label: 'Fast length', type: 'number' as const, defaultValue: 12, min: 1, step: 1 },
    { key: 'slow', label: 'Slow length', type: 'number' as const, defaultValue: 26, min: 1, step: 1 },
    { key: 'signal', label: 'Signal', type: 'number' as const, defaultValue: 9, min: 1, step: 1 }
  ]
})
