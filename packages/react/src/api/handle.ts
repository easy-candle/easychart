import type { IChartApi, ISeriesApi, SeriesType } from 'lightweight-charts'
import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import type { Drawing, VisiblePriceRange } from '@easy-candle/easychart-core/chart/drawingGeometry'
import { parseDrawing } from '@easy-candle/easychart-core/chart/drawingSerialize'
import { unixTimeToLogical } from '@easy-candle/easychart-core/chart/drawingTimeScale'
import {
  drawingPriceAt,
  drawingValues,
  type DrawingValues
} from '@easy-candle/easychart-core/chart/drawingValues'
import {
  buildOverlays,
  catalogIdOf,
  getIndicator,
  migrateActiveIndicatorIds,
  nextInstanceId,
  type IndicatorGate,
  type IndicatorSettings
} from '@easy-candle/easychart-core/indicators'
import type { EasyChartStores } from '../state/createEasyChartStores'
import { toolDefaultFibLevels } from '../state/drawingSettings'
import type { DrawingInput } from '../state/drawings'
import { commitIndicatorMigration } from '../state/indicators'
import { createChartCoords, type ChartCoords } from '../layers/ChartLayers'
import type {
  EasyChartEventType,
  EasyChartListener,
  EventEmitter,
  IndicatorEvent,
  SourceTracker
} from './events'
import { indicatorEventOf, watchStoreEvents } from './storeEvents'
import { applyLayout, parseLayout, saveLayout, type EasyChartLayout } from './layout'
import type {
  ReplayController,
  ReplayPlayOptions,
  ReplayStartOptions,
  ReplayInfo
} from '../replay/controller'

export type IndicatorInfo = Omit<IndicatorEvent, 'source'> & {
  label: string
  /** False when the host's `isIndicatorAllowed` hides it. */
  allowed: boolean
}

/** Plot id → value. Single-line indicators use the key `value`. */
export type IndicatorValues = Record<string, number | null>

export type IndicatorSeries = Record<string, { time: number; value: number }[]>

export type DrawingInfo = { drawing: Drawing; values: DrawingValues }

/** Every field except `id` and `type` may be patched. */
export type DrawingPatch = Partial<Omit<DrawingInput, 'type'>> & Record<string, unknown>

export type EasyChartHandle = {
  indicators: {
    /** Add an instance of catalog indicator `type`. Returns its id, or null when unknown or not allowed. */
    add(type: string, inputs?: IndicatorSettings): string | null
    /** Patch input values. Returns false when the instance is not on the chart. */
    update(id: string, inputs: IndicatorSettings): boolean
    remove(id: string): boolean
    list(): IndicatorInfo[]
    /** Plot values on the bar containing `time` (UTC seconds). */
    valueAt(id: string, time: number): IndicatorValues | null
    /** Full computed series per plot, from the bars currently on the chart. */
    series(id: string): IndicatorSeries | null
  }
  drawings: {
    /** Returns the new id, or null when the drawing is invalid or drawing is locked. */
    add(drawing: DrawingInput): string | null
    update(id: string, patch: DrawingPatch): boolean
    remove(id: string): boolean
    clear(): void
    get(id: string): DrawingInfo | null
    list(): DrawingInfo[]
    /** Price on a horizontal line or trendline at `time`; null for other types. */
    priceAt(id: string, time: number): number | null
  }
  /** Chart-element pixel conversions. Return null until the chart has mounted. */
  coords: Pick<ChartCoords, 'timeToX' | 'priceToY' | 'xToTime' | 'yToPrice'>
  save(): EasyChartLayout
  /** Replace indicators and drawings. Returns false when the layout is invalid or too new. */
  load(layout: unknown): boolean
  on<K extends EasyChartEventType>(type: K, listener: EasyChartListener<K>): () => void
  /**
   * Bar-by-bar playback of `candles`. While active the chart shows only revealed bars,
   * so indicators, `series` and `valueAt` never see later data. Calls return null when
   * no replay is active.
   */
  replay: {
    start(options?: ReplayStartOptions): ReplayInfo | null
    play(options?: ReplayPlayOptions): ReplayInfo | null
    pause(): ReplayInfo | null
    step(count?: number): ReplayInfo | null
    stepBack(count?: number): ReplayInfo | null
    seek(time: number): ReplayInfo | null
    setSpeed(speed: number): ReplayInfo | null
    /** Leave replay and show all `candles` again. */
    stop(): void
    state(): ReplayInfo | null
  }
  /** The underlying lightweight-charts instance, for anything not covered here. */
  chart(): IChartApi | null
}

export type HandleDeps = {
  stores: EasyChartStores
  emitter: EventEmitter
  source: SourceTracker
  replay: ReplayController
  chart(): IChartApi | null
  series(): ISeriesApi<SeriesType> | null
  candles(): Candle[]
  intervalSeconds(): number
  isIndicatorAllowed(): IndicatorGate | undefined
}

/** Index of the last element whose time is <= `time`, or -1. */
function lastIndexAtOrBefore<T extends { time: number }>(items: readonly T[], time: number): number {
  let lo = 0
  let hi = items.length - 1
  let found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (items[mid].time <= time) {
      found = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return found
}

function pointAt(points: readonly { time: number; value: number }[], time: number): number | null {
  const index = lastIndexAtOrBefore(points, time)
  return index >= 0 && points[index].time === time ? points[index].value : null
}

export function createEasyChartHandle(deps: HandleDeps): EasyChartHandle {
  const { stores, emitter, source, replay } = deps
  let stopWatching: (() => void) | null = null

  const priceRange = (): VisiblePriceRange | null => {
    const range = deps.chart()?.priceScale('right').getVisibleRange()
    return range && range.to > range.from ? range : null
  }

  const valuesOf = (drawing: Drawing): DrawingValues =>
    drawingValues(drawing, {
      fibLevels: toolDefaultFibLevels(stores.drawingSettings.getState()),
      priceRange: priceRange()
    })

  const activeIds = (): string[] =>
    migrateActiveIndicatorIds(stores.indicators.getState().activeIndicators).ids

  const isActive = (id: string): boolean => activeIds().includes(id)

  const coords = (): ChartCoords | null => {
    const chart = deps.chart()
    const series = deps.series()
    if (!chart || !series) return null
    return createChartCoords(chart, series, { current: deps.candles() }, deps.intervalSeconds())
  }

  const computedSeries = (id: string): IndicatorSeries | null => {
    if (!isActive(id)) return null
    const settings = stores.indicatorInputs.getState().byId[id]
    const overlay = buildOverlays(deps.candles(), [id], settings ? { [id]: settings } : undefined)[0]
    if (!overlay || overlay.type === 'smc') return null
    if (overlay.type === 'line') return { value: overlay.data }
    const out: IndicatorSeries = {}
    for (const plot of overlay.plots) out[plot.id] = plot.data.map(({ time, value }) => ({ time, value }))
    return out
  }

  const findDrawing = (id: string): Drawing | null =>
    stores.drawings.getState().drawings.find((drawing) => drawing.id === id) ?? null

  return {
    indicators: {
      add(type, inputs) {
        const definition = getIndicator(type)
        if (!definition || catalogIdOf(type) !== type) return null
        return source.run(() => {
          commitIndicatorMigration(stores.indicators, stores.indicatorInputs)
          const id = nextInstanceId(type, stores.indicators.getState().activeIndicators)
          if (deps.isIndicatorAllowed()?.(type, id) === false) return null
          const inputStore = stores.indicatorInputs.getState()
          inputStore.reset(id)
          stores.indicatorStyles.getState().reset(id)
          for (const [key, value] of Object.entries(inputs ?? {})) inputStore.setValue(id, key, value)
          stores.indicators.getState().toggleIndicator(id)
          return isActive(id) ? id : null
        })
      },
      update(id, inputs) {
        if (!isActive(id)) return false
        source.run(() => {
          const inputStore = stores.indicatorInputs.getState()
          for (const [key, value] of Object.entries(inputs)) inputStore.setValue(id, key, value)
        })
        return true
      },
      remove(id) {
        if (!isActive(id)) return false
        source.run(() => {
          commitIndicatorMigration(stores.indicators, stores.indicatorInputs)
          const { activeIndicators, setActiveIndicators } = stores.indicators.getState()
          setActiveIndicators(activeIndicators.filter((item) => item !== id))
        })
        return true
      },
      list() {
        const gate = deps.isIndicatorAllowed()
        return activeIds().flatMap((id) => {
          const definition = getIndicator(id)
          if (!definition) return []
          const { source: _source, ...event } = indicatorEventOf(stores, id, 'api')
          return [{ ...event, label: definition.label, allowed: gate?.(catalogIdOf(id), id) ?? true }]
        })
      },
      valueAt(id, time) {
        const series = computedSeries(id)
        if (!series) return null
        const candles = deps.candles()
        const bar = candles[lastIndexAtOrBefore(candles, time)]
        if (!bar) return null
        const out: IndicatorValues = {}
        for (const [plotId, points] of Object.entries(series)) out[plotId] = pointAt(points, bar.time)
        return out
      },
      series: computedSeries
    },

    drawings: {
      add(drawing) {
        return source.run(() => stores.drawings.getState().insertDrawing(drawing))
      },
      update(id, patch) {
        const current = findDrawing(id)
        if (!current) return false
        const next = parseDrawing({ ...current, ...patch, id: current.id, type: current.type })
        if (!next) return false
        source.run(() => stores.drawings.getState().replaceDrawing(next))
        return findDrawing(id) === next
      },
      remove(id) {
        if (!findDrawing(id)) return false
        source.run(() => stores.drawings.getState().deleteDrawing(id))
        return !findDrawing(id)
      },
      clear() {
        source.run(() => stores.drawings.getState().clearDrawings())
      },
      get(id) {
        const drawing = findDrawing(id)
        return drawing ? { drawing, values: valuesOf(drawing) } : null
      },
      list() {
        return stores.drawings.getState().drawings.map((drawing) => ({ drawing, values: valuesOf(drawing) }))
      },
      priceAt(id, time) {
        const drawing = findDrawing(id)
        if (!drawing) return null
        const candles = deps.candles()
        const interval = deps.intervalSeconds()
        return drawingPriceAt(drawing, time, (t) =>
          candles.length > 0 ? unixTimeToLogical(t, candles, interval) : t
        )
      }
    },

    coords: {
      timeToX: (time, opts) => coords()?.timeToX(time, opts) ?? null,
      priceToY: (price) => coords()?.priceToY(price) ?? null,
      xToTime: (x) => coords()?.xToTime(x) ?? null,
      yToPrice: (y) => coords()?.yToPrice(y) ?? null
    },

    save: () => saveLayout(stores),

    load(raw) {
      const layout = parseLayout(raw)
      if (!layout) return false
      source.run(() => applyLayout(stores, layout))
      return true
    },

    on(type, listener) {
      stopWatching ??= watchStoreEvents(stores, emitter, source, valuesOf)
      const off = emitter.on(type, listener)
      return () => {
        off()
        if (emitter.size() === 0 && stopWatching) {
          stopWatching()
          stopWatching = null
        }
      }
    },

    replay: {
      start: (options) => source.run(() => replay.start(options)),
      play: (options) => source.run(() => replay.play(options)),
      pause: () => source.run(() => replay.pause()),
      step: (count) => source.run(() => replay.step(count)),
      stepBack: (count) => source.run(() => replay.stepBack(count)),
      seek: (time) => source.run(() => replay.seek(time)),
      setSpeed: (speed) => source.run(() => replay.setSpeed(speed)),
      stop: () => source.run(() => replay.stop()),
      state: () => replay.state()
    },

    chart: deps.chart
  }
}
