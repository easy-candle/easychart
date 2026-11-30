import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import { createEmitter, createSourceTracker } from '../api/events'
import { createReplayController } from './controller'

const MIN = 60

function candles(count: number, start = 1_700_000_000): Candle[] {
  return Array.from({ length: count }, (_, i) => ({
    time: start + i * MIN,
    open: 1,
    high: 2,
    low: 0.5,
    close: 1.5
  }))
}

function setup(bars = candles(10)) {
  const emitter = createEmitter()
  const source = createSourceTracker()
  const replay = createReplayController({ emitter, source })
  replay.setSource(bars)
  const events: { index: number; source: string; status: string }[] = []
  emitter.on('replayBar', (event) => events.push({ index: event.index, source: event.source, status: event.status }))
  return { replay, source, events, bars }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('createReplayController', () => {
  it('does nothing without candles or before start', () => {
    const { replay } = setup([])
    expect(replay.start()).toBeNull()
    expect(replay.play()).toBeNull()
    expect(replay.step()).toBeNull()
    expect(replay.view()).toBeNull()
  })

  it('starts at the bar at or before `from` and reveals only up to it', () => {
    const { replay, bars } = setup()
    const info = replay.start({ from: bars[3].time + 30 })
    expect(info).toMatchObject({ index: 3, total: 10, time: bars[3].time, status: 'paused' })
    expect(replay.view()?.visible).toEqual(bars.slice(0, 4))
    expect(replay.view()?.current).toEqual(bars[3])
    expect(replay.view()?.sync).toMatchObject({ kind: 'replace', fitContent: true })
  })

  it('plays one bar per tick, appends, and stops at the last bar', () => {
    const { replay, events } = setup()
    replay.start({ from: 1_700_000_000 + 7 * MIN })
    replay.play({ speed: 2 })
    vi.advanceTimersByTime(250)
    expect(replay.state()?.index).toBe(8)
    expect(replay.view()?.sync.kind).toBe('append')
    vi.advanceTimersByTime(250)
    expect(replay.state()?.index).toBe(9)
    vi.advanceTimersByTime(250)
    expect(replay.state()).toMatchObject({ index: 9, status: 'ended', isPlaying: false })
    expect(vi.getTimerCount()).toBe(0)
    expect(events.map((e) => e.index)).toEqual([7, 8, 9])
  })

  it('tags ticks with the source that started playback', () => {
    const { replay, source, events } = setup()
    replay.start()
    replay.play()
    vi.advanceTimersByTime(500)
    replay.pause()
    source.run(() => replay.play())
    vi.advanceTimersByTime(500)
    // start, user-started tick, api-started tick
    expect(events.map((e) => e.source)).toEqual(['user', 'user', 'api'])
  })

  it('reschedules the timer when the speed changes', () => {
    const { replay } = setup()
    replay.start()
    replay.play()
    replay.setSpeed(4)
    vi.advanceTimersByTime(125)
    expect(replay.state()?.index).toBe(1)
    replay.pause()
    vi.advanceTimersByTime(1000)
    expect(replay.state()).toMatchObject({ index: 1, status: 'paused' })
  })

  it('steps, steps back and seeks, pausing playback on manual moves back', () => {
    const { replay, bars } = setup()
    replay.start()
    expect(replay.step(3)?.index).toBe(3)
    expect(replay.view()?.sync.kind).toBe('replace')
    expect(replay.step(50)).toMatchObject({ index: 9, status: 'ended' })
    replay.play()
    expect(replay.stepBack()?.index).toBe(8)
    expect(replay.state()?.isPlaying).toBe(false)
    expect(replay.seek(bars[2].time)?.index).toBe(2)
    expect(replay.stepBack(10)?.index).toBe(0)
  })

  it('keeps a stable view between changes', () => {
    const { replay } = setup()
    replay.start()
    const view = replay.view()
    expect(replay.view()).toBe(view)
    replay.step()
    expect(replay.view()).not.toBe(view)
  })

  it('keeps the cursor when the host appends bars and re-seeks on other changes', () => {
    const { replay, bars } = setup()
    replay.start({ from: bars[4].time })
    replay.setSource(candles(20))
    expect(replay.state()).toMatchObject({ index: 4, total: 20 })

    const older = candles(30, bars[0].time - 10 * MIN)
    replay.setSource(older)
    expect(replay.state()).toMatchObject({ index: 14, total: 30, time: bars[4].time })
    expect(replay.view()?.visible.at(-1)).toEqual(bars[4])

    replay.setSource([])
    expect(replay.state()).toBeNull()
    expect(replay.view()).toBeNull()
  })

  it('stop clears the view and notifies subscribers', () => {
    const { replay } = setup()
    const listener = vi.fn()
    replay.subscribe(listener)
    replay.start()
    replay.play()
    replay.stop()
    expect(replay.view()).toBeNull()
    expect(replay.state()).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
    expect(listener).toHaveBeenCalled()
  })
})
