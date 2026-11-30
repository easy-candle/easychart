import type { Candle } from '../../candleUtils'
import { IchimokuCloud } from 'trading-signals'
import {
  finishStudy,
  forEachStable,
  type StudyFill,
  type StudyIndicatorDefinition,
  type StudyPoint,
  type StudyOverlay
} from '../studyTypes'

const TENKAN = '#2962FF'
const KIJUN = '#B71C1C'
const CHIKOU = '#43A047'
const SPAN_A = '#A5D6A7'
const SPAN_B = '#EF9A9A'
const CLOUD_UP = 'rgba(165, 214, 167, 0.2)'
const CLOUD_DOWN = 'rgba(239, 154, 154, 0.2)'
const TENKAN_PERIOD = 9
const KIJUN_PERIOD = 26
const SENKOU_PERIOD = 52
const DISPLACEMENT = 26

function readNumber(
  settings: Record<string, number | string | boolean> | undefined,
  key: string,
  fallback: number
): number {
  const value = settings?.[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export const definition = Object.assign(
  {
    id: 'ichimoku',
    label: 'Ichimoku Cloud',
    group: 'Trend',
    color: TENKAN,
    kind: 'study' as const,
    pane: 'price' as const,
    plots: [
      { id: 'tenkan', title: 'Tenkan', kind: 'line' as const, style: { color: TENKAN, lineWidth: 1, lineStyle: 0 as const } },
      { id: 'kijun', title: 'Kijun', kind: 'line' as const, style: { color: KIJUN, lineWidth: 1, lineStyle: 0 as const } },
      { id: 'chikou', title: 'Chikou', kind: 'line' as const, style: { color: CHIKOU, lineWidth: 1, lineStyle: 0 as const } },
      { id: 'spanA', title: 'Senkou A', kind: 'line' as const, style: { color: SPAN_A, lineWidth: 1, lineStyle: 0 as const } },
      { id: 'spanB', title: 'Senkou B', kind: 'line' as const, style: { color: SPAN_B, lineWidth: 1, lineStyle: 0 as const } }
    ],
    fills: [{ id: 'cloud', title: 'Cloud', from: 'spanA', to: 'spanB', color: CLOUD_UP }],
    levels: [],
    compute(candles: Candle[], settings?: Record<string, number | string | boolean>): StudyOverlay {
      const displacement = readNumber(settings, 'displacement', DISPLACEMENT)
      const tenkan: StudyPoint[] = []
      const kijun: StudyPoint[] = []
      const chikou: StudyPoint[] = []
      const spanA: StudyPoint[] = []
      const spanB: StudyPoint[] = []
      const step =
        candles.length > 1 ? candles[candles.length - 1].time - candles[candles.length - 2].time : 0
      for (let index = displacement; index < candles.length; index += 1) {
        const source = candles[index]
        const target = candles[index - displacement]
        if (!source || !target) continue
        chikou.push({ time: target.time, value: source.close })
      }
      const cloud = new IchimokuCloud({
        conversionInterval: readNumber(settings, 'tenkan', TENKAN_PERIOD),
        baseInterval: readNumber(settings, 'kijun', KIJUN_PERIOD),
        spanBInterval: readNumber(settings, 'senkou', SENKOU_PERIOD)
      })
      forEachStable(cloud, candles, (candle) => candle, (candle, result, index) => {
        tenkan.push({ time: candle.time, value: result.conversion })
        kijun.push({ time: candle.time, value: result.base })
        const future = candles[index + displacement]
        const time = future ? future.time : candle.time + displacement * step
        spanA.push({ time, value: result.spanA })
        spanB.push({ time, value: result.spanB })
      })
      const fills: StudyFill[] = [
        {
          id: 'cloud',
          title: 'Cloud',
          from: 'spanA',
          to: 'spanB',
          color: CLOUD_UP,
          segments: spanA.map((point, index) => ({
            time: point.time,
            color: point.value >= (spanB[index]?.value ?? point.value) ? CLOUD_UP : CLOUD_DOWN
          }))
        }
      ]
      return finishStudy(definition, { tenkan, kijun, chikou, spanA, spanB }, fills)
    }
  } satisfies StudyIndicatorDefinition,
  {
    inputs: [
      { key: 'tenkan', label: 'Tenkan period', type: 'number' as const, defaultValue: TENKAN_PERIOD, min: 1, step: 1 },
      { key: 'kijun', label: 'Kijun period', type: 'number' as const, defaultValue: KIJUN_PERIOD, min: 1, step: 1 },
      { key: 'senkou', label: 'Senkou B period', type: 'number' as const, defaultValue: SENKOU_PERIOD, min: 1, step: 1 },
      { key: 'displacement', label: 'Displacement', type: 'number' as const, defaultValue: DISPLACEMENT, min: 1, step: 1 }
    ]
  }
)
