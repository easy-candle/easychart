import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import { createReplayEngine, replayTickMs, type ReplayStatus } from '@easy-candle/easychart-core/replayEngine'
import type { EasyChartSync } from '../chart/EasyChart'
import type { EventEmitter, EventSource, SourceTracker } from '../api/events'

export type ReplayStartOptions = {
  /** UTC seconds of the first revealed bar (the bar at or before it). Defaults to the first bar. */
  from?: number
  /** One of `REPLAY_SPEEDS`; other values fall back to 1. */
  speed?: number
  /** Start playing right away. Default false. */
  autoplay?: boolean
}

export type ReplayPlayOptions = { speed?: number }

export type ReplayInfo = {
  status: ReplayStatus
  isPlaying: boolean
  speed: number
  /** Index of the last revealed bar in the source candles. */
  index: number
  total: number
  /** Open time of the last revealed bar. */
  time: number | null
}

/** What the chart renders while a replay is active. */
export type ReplayView = {
  visible: Candle[]
  current: Candle | null
  sync: EasyChartSync
}

export type ReplayController = {
  start(options?: ReplayStartOptions): ReplayInfo | null
  play(options?: ReplayPlayOptions): ReplayInfo | null
  pause(): ReplayInfo | null
  step(count?: number): ReplayInfo | null
  stepBack(count?: number): ReplayInfo | null
  seek(time: number): ReplayInfo | null
  setSpeed(speed: number): ReplayInfo | null
  stop(): void
  /** Null when no replay is active. */
  state(): ReplayInfo | null
  /** Host candles changed. Appends keep the cursor; other changes re-seek by time. */
  setSource(candles: Candle[]): void
  /** Null when no replay is active; stable between changes. */
  view(): ReplayView | null
  subscribe(listener: () => void): () => void
  dispose(): void
}

export function createReplayController(deps: {
  emitter: EventEmitter
  source: SourceTracker
}): ReplayController {
  const engine = createReplayEngine({ prefetchThreshold: 0 })
  const listeners = new Set<() => void>()
  let source: Candle[] = []
  let active = false
  let view: ReplayView | null = null
  let revision = 0
  let timer: ReturnType<typeof setInterval> | null = null
  /** Source of the call that started playback; ticks inherit it. */
  let playSource: EventSource = 'user'

  function notify(): void {
    for (const listener of [...listeners]) listener()
  }

  function publish(kind: EasyChartSync['kind'], fitContent = false): void {
    revision += 1
    view = active
      ? {
          visible: engine.getVisibleCandles(),
          current: engine.getCurrentCandle(),
          sync: { kind, revision, fitContent }
        }
      : null
    notify()
  }

  function state(): ReplayInfo | null {
    if (!active) return null
    const s = engine.getState()
    return {
      status: s.status,
      isPlaying: s.isPlaying,
      speed: s.speed,
      index: s.index,
      total: s.candles.length,
      time: s.candles[s.index]?.time ?? null
    }
  }

  function emitBar(from: EventSource): void {
    const candle = engine.getCurrentCandle()
    if (!candle || !deps.emitter.has('replayBar')) return
    const s = engine.getState()
    deps.emitter.emit('replayBar', { candle, index: s.index, status: s.status, source: from })
  }

  function clearTimer(): void {
    if (timer == null) return
    clearInterval(timer)
    timer = null
  }

  function schedule(): void {
    clearTimer()
    timer = setInterval(tick, replayTickMs(engine.getState().speed))
  }

  function tick(): void {
    const before = engine.getState().index
    engine.stepForward()
    const s = engine.getState()
    if (s.index !== before) {
      publish('append')
      emitBar(playSource)
    }
    if (!s.isPlaying) {
      clearTimer()
      notify()
    }
  }

  /** Move the cursor, then publish and emit once if it changed. */
  function move(fn: () => void, kind: EasyChartSync['kind']): ReplayInfo | null {
    if (!active) return null
    const before = engine.getState().index
    fn()
    if (!engine.getState().isPlaying) clearTimer()
    if (engine.getState().index !== before) {
      publish(kind)
      emitBar(deps.source.current())
    } else {
      notify()
    }
    return state()
  }

  function play(options: ReplayPlayOptions = {}): ReplayInfo | null {
    if (!active) return null
    if (options.speed != null) engine.setSpeed(options.speed)
    engine.play()
    if (engine.getState().isPlaying) {
      playSource = deps.source.current()
      schedule()
    }
    notify()
    return state()
  }

  return {
    start(options = {}) {
      clearTimer()
      if (!source.length) return null
      engine.load(source)
      if (options.speed != null) engine.setSpeed(options.speed)
      if (options.from != null) engine.seekToTime(options.from)
      active = true
      publish('replace', true)
      emitBar(deps.source.current())
      if (options.autoplay) return play()
      return state()
    },
    play,
    pause() {
      if (!active) return null
      clearTimer()
      engine.pause()
      notify()
      return state()
    },
    step(count = 1) {
      const n = Math.max(1, Math.floor(count))
      return move(() => {
        for (let i = 0; i < n && engine.getState().status !== 'ended'; i += 1) engine.stepForward()
      }, n === 1 ? 'append' : 'replace')
    },
    stepBack(count = 1) {
      const n = Math.max(1, Math.floor(count))
      return move(() => {
        for (let i = 0; i < n; i += 1) engine.stepBackward()
      }, 'replace')
    },
    seek(time) {
      return move(() => engine.seekToTime(time), 'replace')
    },
    setSpeed(speed) {
      if (!active) return null
      engine.setSpeed(speed)
      if (timer != null) schedule()
      notify()
      return state()
    },
    stop() {
      clearTimer()
      if (!active) return
      active = false
      engine.load([])
      publish('replace')
    },
    state,
    setSource(candles) {
      const previous = source
      source = candles
      if (!active) return
      const first = previous[0]?.time
      if (candles.length >= previous.length && candles[0]?.time === first) {
        engine.appendCandles(candles)
        notify()
        return
      }
      const time = engine.getCurrentCandle()?.time
      clearTimer()
      engine.load(candles)
      if (!candles.length) {
        active = false
        publish('replace')
        return
      }
      if (time != null) engine.seekToTime(time)
      publish('replace')
    },
    view: () => view,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    dispose() {
      clearTimer()
      engine.pause()
    }
  }
}
