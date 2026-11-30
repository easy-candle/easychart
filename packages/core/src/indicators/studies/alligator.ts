import type { Candle } from '../../candleUtils'
import { Alligator } from 'trading-signals'
import {
  finishStudy,
  forEachStable,
  type StudyIndicatorDefinition,
  type StudyPoint,
  type StudyOverlay
} from '../studyTypes'

const LIPS = '#26A69A'
const TEETH = '#EF5350'
const JAW = '#2962FF'
const JAW_LENGTH = 13
const JAW_SHIFT = 8
const TEETH_LENGTH = 8
const TEETH_SHIFT = 5
const LIPS_LENGTH = 5
const LIPS_SHIFT = 3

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
    id: 'alligator',
    label: 'Alligator',
    group: 'Trend',
    color: LIPS,
    kind: 'study' as const,
    pane: 'price' as const,
    plots: [
      { id: 'lips', title: 'Lips', kind: 'line' as const, style: { color: LIPS, lineWidth: 1, lineStyle: 0 as const } },
      { id: 'teeth', title: 'Teeth', kind: 'line' as const, style: { color: TEETH, lineWidth: 1, lineStyle: 0 as const } },
      { id: 'jaw', title: 'Jaw', kind: 'line' as const, style: { color: JAW, lineWidth: 1, lineStyle: 0 as const } }
    ],
    fills: [],
    levels: [],
    compute(candles: Candle[], settings?: Record<string, number | string | boolean>): StudyOverlay {
      const lips: StudyPoint[] = []
      const teeth: StudyPoint[] = []
      const jaw: StudyPoint[] = []
      const alligator = new Alligator({
        lipsInterval: readNumber(settings, 'lipsLength', LIPS_LENGTH),
        lipsShift: readNumber(settings, 'lipsShift', LIPS_SHIFT),
        teethInterval: readNumber(settings, 'teethLength', TEETH_LENGTH),
        teethShift: readNumber(settings, 'teethShift', TEETH_SHIFT),
        jawInterval: readNumber(settings, 'jawLength', JAW_LENGTH),
        jawShift: readNumber(settings, 'jawShift', JAW_SHIFT)
      })
      forEachStable(alligator, candles, (candle) => candle, (candle, result) => {
        lips.push({ time: candle.time, value: result.lips })
        teeth.push({ time: candle.time, value: result.teeth })
        jaw.push({ time: candle.time, value: result.jaw })
      })
      return finishStudy(definition, { lips, teeth, jaw })
    }
  } satisfies StudyIndicatorDefinition,
  {
    inputs: [
      { key: 'jawLength', label: 'Jaw length', type: 'number' as const, defaultValue: JAW_LENGTH, min: 1, step: 1 },
      { key: 'jawShift', label: 'Jaw shift', type: 'number' as const, defaultValue: JAW_SHIFT, min: 0, step: 1 },
      { key: 'teethLength', label: 'Teeth length', type: 'number' as const, defaultValue: TEETH_LENGTH, min: 1, step: 1 },
      { key: 'teethShift', label: 'Teeth shift', type: 'number' as const, defaultValue: TEETH_SHIFT, min: 0, step: 1 },
      { key: 'lipsLength', label: 'Lips length', type: 'number' as const, defaultValue: LIPS_LENGTH, min: 1, step: 1 },
      { key: 'lipsShift', label: 'Lips shift', type: 'number' as const, defaultValue: LIPS_SHIFT, min: 0, step: 1 }
    ]
  }
)
