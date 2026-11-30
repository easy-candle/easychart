import { describe, expect, it, vi } from 'vitest'
import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import { createEasyChartStores } from '../state/createEasyChartStores'
import { createEmitter, createSourceTracker } from './events'
import { createEasyChartHandle } from './handle'
import { LAYOUT_VERSION } from './layout'
import { createReplayController } from '../replay/controller'

const HOUR = 3600

function candles(count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const close = 100 + i
    return { time: 1_700_000_000 + i * HOUR, open: close - 0.5, high: close + 1, low: close - 1, close }
  })
}

function setup(options: { gate?: (catalogId: string) => boolean } = {}) {
  const stores = createEasyChartStores()
  const bars = candles(60)
  const emitter = createEmitter()
  const source = createSourceTracker()
  const replay = createReplayController({ emitter, source })
  replay.setSource(bars)
  const handle = createEasyChartHandle({
    stores,
    emitter,
    source,
    replay,
    chart: () => null,
    series: () => null,
    // Mirrors EasyChart: during replay the chart holds only revealed bars.
    candles: () => replay.view()?.visible ?? bars,
    intervalSeconds: () => HOUR,
    isIndicatorAllowed: () => options.gate
  })
  return { stores, handle, bars }
}

describe('handle.indicators', () => {
  it('adds instances with inputs and lists them', () => {
    const { handle } = setup()
    const first = handle.indicators.add('rsi', { period: 5 })
    const second = handle.indicators.add('rsi')
    expect(first).toBe('rsi')
    expect(second).toBe('rsi::2')
    const [info] = handle.indicators.list()
    expect(info).toMatchObject({ id: 'rsi', type: 'rsi', label: 'Relative Strength Index', allowed: true })
    expect(info.inputs.period).toBe(5)
  })

  it('refuses unknown types, instance ids and gated indicators', () => {
    expect(setup().handle.indicators.add('nope')).toBeNull()
    expect(setup().handle.indicators.add('rsi::2')).toBeNull()
    expect(setup({ gate: (id) => id !== 'rsi' }).handle.indicators.add('rsi')).toBeNull()
  })

  it('computes series and the value on the bar containing a time', () => {
    const { handle, bars } = setup()
    const id = handle.indicators.add('ma', { period: 3 }) as string
    const series = handle.indicators.series(id)
    expect(series).not.toBeNull()
    const [plot] = Object.values(series ?? {})
    const last = plot[plot.length - 1]
    expect(last.time).toBe(bars[bars.length - 1].time)
    // Mid-bar time resolves to that bar's open.
    const values = handle.indicators.valueAt(id, last.time + HOUR / 2)
    expect(Object.values(values ?? {})).toContain(last.value)
    expect(handle.indicators.valueAt('rsi', last.time)).toBeNull()
  })

  it('updates and removes', () => {
    const { handle } = setup()
    handle.indicators.add('rsi')
    expect(handle.indicators.update('rsi', { period: 9 })).toBe(true)
    expect(handle.indicators.list()[0].inputs.period).toBe(9)
    expect(handle.indicators.remove('rsi')).toBe(true)
    expect(handle.indicators.list()).toEqual([])
    expect(handle.indicators.update('rsi', { period: 3 })).toBe(false)
  })
})

describe('handle.drawings', () => {
  it('adds with default style, updates, measures and removes', () => {
    const { handle, bars } = setup()
    const id = handle.drawings.add({
      type: 'trendline',
      t1: bars[0].time,
      p1: 100,
      t2: bars[10].time,
      p2: 110
    }) as string
    expect(id).toBeTruthy()
    expect(handle.drawings.get(id)?.drawing.style?.color).toBeTruthy()
    expect(handle.drawings.priceAt(id, bars[20].time)).toBeCloseTo(120)

    expect(handle.drawings.update(id, { p2: 120 })).toBe(true)
    expect(handle.drawings.priceAt(id, bars[5].time)).toBeCloseTo(110)
    expect(handle.drawings.update(id, { p2: 'bad' })).toBe(false)

    expect(handle.drawings.remove(id)).toBe(true)
    expect(handle.drawings.list()).toEqual([])
  })

  it('rejects invalid drawings and keeps ids unique', () => {
    const { handle } = setup()
    expect(handle.drawings.add({ type: 'hline', price: Number.NaN })).toBeNull()
    const a = handle.drawings.add({ id: 'mine', type: 'hline', price: 1 })
    const b = handle.drawings.add({ id: 'mine', type: 'hline', price: 2 })
    expect(a).toBe('mine')
    expect(b).not.toBe('mine')
  })

  it('reports fib level prices', () => {
    const { handle } = setup()
    const id = handle.drawings.add({ type: 'fib', t1: 0, p1: 0, t2: 1, p2: 100 }) as string
    const values = handle.drawings.get(id)?.values
    expect(values?.type).toBe('fib')
    if (values?.type === 'fib') {
      expect(values.levels.find((level) => level.ratio === 0.5)?.price).toBe(50)
    }
  })
})

describe('handle events', () => {
  it('tags handle changes as api and store changes as user', () => {
    const { handle, stores } = setup()
    const added = vi.fn()
    const created = vi.fn()
    const changed = vi.fn()
    handle.on('indicatorAdded', added)
    handle.on('drawingCreated', created)
    handle.on('indicatorChanged', changed)

    handle.indicators.add('rsi', { period: 7 })
    expect(added).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'rsi', source: 'api', inputs: expect.objectContaining({ period: 7 }) })
    )
    expect(changed).not.toHaveBeenCalled()

    stores.indicators.getState().toggleIndicator('macd')
    expect(added).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'macd', source: 'user' }))

    stores.indicatorInputs.getState().setValue('rsi', 'period', 3)
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'rsi', source: 'user' }))

    stores.drawings.getState().addHorizontalLine(5)
    expect(created).toHaveBeenLastCalledWith(
      expect.objectContaining({ source: 'user', values: { type: 'hline', price: 5 } })
    )
  })

  it('reports removals and stops after unsubscribe', () => {
    const { handle } = setup()
    const removed = vi.fn()
    const off = handle.on('drawingRemoved', removed)
    const id = handle.drawings.add({ type: 'hline', price: 1 }) as string
    handle.drawings.remove(id)
    expect(removed).toHaveBeenCalledWith(expect.objectContaining({ source: 'api' }))
    off()
    handle.drawings.add({ type: 'hline', price: 2 })
    handle.drawings.clear()
    expect(removed).toHaveBeenCalledTimes(1)
  })

  it('keeps going when a listener throws', () => {
    const { handle } = setup()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const after = vi.fn()
    handle.on('drawingCreated', () => {
      throw new Error('boom')
    })
    handle.on('drawingCreated', after)
    expect(handle.drawings.add({ type: 'hline', price: 1 })).toBeTruthy()
    expect(after).toHaveBeenCalled()
    error.mockRestore()
  })
})

describe('save / load', () => {
  it('round-trips indicators, inputs, styles and drawings', () => {
    const a = setup()
    a.handle.indicators.add('rsi', { period: 9 })
    a.stores.indicatorStyles.getState().setPlot('rsi', 'rsi', { color: '#123456' })
    a.handle.drawings.add({ type: 'hline', price: 3 })
    const layout = JSON.parse(JSON.stringify(a.handle.save()))
    expect(layout.version).toBe(LAYOUT_VERSION)

    const b = setup()
    b.handle.indicators.add('macd')
    expect(b.handle.load(layout)).toBe(true)
    expect(b.handle.indicators.list().map((info) => info.id)).toEqual(['rsi'])
    expect(b.handle.indicators.list()[0].inputs.period).toBe(9)
    expect(b.stores.indicatorStyles.getState().byId.rsi.plots.rsi.color).toBe('#123456')
    expect(b.handle.drawings.list().map((info) => info.drawing)).toEqual(layout.drawings)
  })

  it('migrates legacy indicator ids and rejects newer or invalid layouts', () => {
    const { handle } = setup()
    expect(handle.load({ version: LAYOUT_VERSION + 1, indicators: [], drawings: [] })).toBe(false)
    expect(handle.load('nope')).toBe(false)
    expect(
      handle.load({ version: 1, indicators: [{ id: 'sma20' }, { id: 'unknown' }], drawings: [{ id: 'x' }] })
    ).toBe(true)
    expect(handle.indicators.list().map((info) => info.id)).toEqual(['ma'])
    expect(handle.drawings.list()).toEqual([])
  })
})

describe('handle.replay', () => {
  it('computes indicators from revealed bars only', () => {
    const { handle, bars } = setup()
    const id = handle.indicators.add('ma', { period: 3 }) as string
    const plotOf = () => Object.values(handle.indicators.series(id) ?? {})[0]

    expect(handle.replay.state()).toBeNull()
    expect(handle.replay.start({ from: bars[20].time })?.index).toBe(20)
    expect(plotOf().at(-1)?.time).toBe(bars[20].time)
    expect(handle.indicators.valueAt(id, bars[40].time)).toEqual(handle.indicators.valueAt(id, bars[20].time))

    handle.replay.step(5)
    expect(plotOf().at(-1)?.time).toBe(bars[25].time)

    handle.replay.stop()
    expect(handle.replay.state()).toBeNull()
    expect(plotOf().at(-1)?.time).toBe(bars[59].time)
  })

  it('emits replayBar with source api for handle calls', () => {
    const { handle, bars } = setup()
    const bar = vi.fn()
    handle.on('replayBar', bar)
    handle.replay.start({ from: bars[10].time })
    handle.replay.step()
    handle.replay.stepBack(2)
    expect(bar.mock.calls.map(([event]) => [event.index, event.source])).toEqual([
      [10, 'api'],
      [11, 'api'],
      [9, 'api']
    ])
    expect(bar.mock.calls[1][0].candle).toEqual(bars[11])
  })
})
