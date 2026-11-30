import type { Candle } from '../../candleUtils'
import { VWAP } from 'trading-signals'
import {
  emptyStudy,
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint
} from '../studyTypes'

const COLOR = '#2962FF'

function hasVolume(candle: Candle): candle is Candle & { volume: number } {
  return typeof candle.volume === 'number' && Number.isFinite(candle.volume)
}

export const definition: StudyIndicatorDefinition = {
  id: 'vwap',
  label: 'VWAP',
  group: 'Volume',
  color: COLOR,
  kind: 'study',
  pane: 'price',
  plots: [{ id: 'vwap', title: 'VWAP', kind: 'line', style: { color: COLOR, lineWidth: 1, lineStyle: 0 } }],
  fills: [],
  levels: [],
  compute(candles: Candle[]) {
    if (candles.some((candle) => !hasVolume(candle))) return emptyStudy(definition)
    const vwap: StudyPoint[] = []
    forEachStable(
      new VWAP(),
      candles,
      (candle) => ({
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: candle.volume ?? 0
      }),
      (candle, result) => {
        vwap.push({ time: candle.time, value: result })
      }
    )
    return finishStudy(definition, { vwap })
  }
}
