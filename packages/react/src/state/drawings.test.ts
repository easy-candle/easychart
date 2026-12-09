import { describe, expect, it } from 'vitest'
import { memoryStorage } from '../storage'
import { DEFAULT_VOLUME_PROFILE_SETTINGS } from '@easy-candle/easychart-core/chart/volumeProfile'
import {
  createDrawingSettingsStore,
  DEFAULT_TOOL_DEFAULTS,
  toolDefaultStyle,
  toolDefaultVolumeProfile
} from './drawingSettings'
import { createDrawingsStore, type DrawingsSliceOptions } from './drawings'

function options(overrides: Partial<DrawingsSliceOptions> = {}): DrawingsSliceOptions {
  return {
    defaultStyle: (tool) => ({ ...DEFAULT_TOOL_DEFAULTS[tool] }),
    defaultFibLevels: () => [{ ratio: 0.5 }],
    ...overrides
  }
}

describe('createDrawingsStore', () => {
  it('places a trendline over two clicks and selects it', () => {
    const store = createDrawingsStore(options())
    store.getState().setDrawTool('trendline')
    store.getState().addTwoPoint({ time: 100, price: 1 })
    expect(store.getState().pendingTrend).toEqual({ time: 100, price: 1 })
    store.getState().addTwoPoint({ time: 200, price: 2 })
    const [line] = store.getState().drawings
    expect(line).toMatchObject({ id: 'd-1', type: 'trendline', t1: 100, p1: 1, t2: 200, p2: 2 })
    expect(store.getState().drawTool).toBe('select')
    expect(store.getState().selectedDrawingId).toBe('d-1')
  })

  it('gives fibs the default level set', () => {
    const store = createDrawingsStore(options())
    store.getState().setDrawTool('fib')
    store.getState().addTwoPoint({ time: 1, price: 1 })
    store.getState().addTwoPoint({ time: 2, price: 2 })
    expect(store.getState().drawings[0]).toMatchObject({ type: 'fib', levels: [{ ratio: 0.5 }] })
  })

  it('ignores edits while locked but still selects', () => {
    let locked = false
    const store = createDrawingsStore(options({ isLocked: () => locked }))
    store.getState().addHorizontalLine(10)
    locked = true
    store.getState().addHorizontalLine(20)
    store.getState().updateHorizontalLine('d-1', 30)
    store.getState().deleteDrawing('d-1')
    expect(store.getState().cloneDrawing('d-1')).toBeNull()
    store.getState().selectDrawing(null)
    expect(store.getState().drawings).toMatchObject([{ id: 'd-1', price: 10 }])
    expect(store.getState().selectedDrawingId).toBeNull()
  })

  it('drops position levels on the wrong side of entry', () => {
    const store = createDrawingsStore(options())
    store.getState().setDrawTool('long')
    store.getState().addPosition({ time: 1, price: 100 }, { target: 90, stop: 95 })
    expect(store.getState().drawings[0]).toMatchObject({ type: 'long', entry: 100, target: null, stop: 95 })
  })

  it('clones with a fresh id and deletes', () => {
    const store = createDrawingsStore(options())
    store.getState().addVerticalLine(5)
    const copyId = store.getState().cloneDrawing('d-1')
    expect(copyId).toBe('d-2')
    store.getState().deleteDrawing('d-2')
    expect(store.getState().drawings.map((d) => d.id)).toEqual(['d-1'])
    expect(store.getState().selectedDrawingId).toBeNull()
  })

  it('uses the drawing settings store for new styles', () => {
    const settings = createDrawingSettingsStore(memoryStorage())
    settings.getState().setToolDefault('hline', { color: '#123456' })
    const store = createDrawingsStore(
      options({ defaultStyle: (tool) => toolDefaultStyle(settings.getState(), tool) })
    )
    store.getState().addHorizontalLine(1)
    expect(store.getState().drawings[0].style?.color).toBe('#123456')
  })
})

describe('volume profile drawings', () => {
  it('places a fixed range profile over two clicks with default inputs', () => {
    const store = createDrawingsStore(
      options({ defaultVolumeProfile: () => ({ ...DEFAULT_VOLUME_PROFILE_SETTINGS, rowSize: 40 }) })
    )
    store.getState().setDrawTool('vpfixed')
    store.getState().addTwoPoint({ time: 100, price: 1 })
    store.getState().addTwoPoint({ time: 500, price: 2 })
    expect(store.getState().drawings[0]).toMatchObject({
      type: 'vpfixed',
      t1: 100,
      t2: 500,
      vp: { rowSize: 40 }
    })
    store.getState().updateTwoPointEndpoint('d-1', 'end', { time: 900, price: 3 })
    expect(store.getState().drawings[0]).toMatchObject({ t2: 900, p2: 3 })
  })

  it('places an anchored profile on one click only with its tool active', () => {
    const store = createDrawingsStore(options())
    store.getState().addAnchoredVolumeProfile({ time: 100, price: 1 })
    expect(store.getState().drawings).toHaveLength(0)
    store.getState().setDrawTool('vpanchored')
    store.getState().addAnchoredVolumeProfile({ time: 100, price: 1 })
    expect(store.getState().drawings[0]).toMatchObject({
      type: 'vpanchored',
      t: 100,
      price: 1,
      vp: { rowSize: DEFAULT_VOLUME_PROFILE_SETTINGS.rowSize }
    })
    expect(store.getState().drawTool).toBe('select')
    store.getState().updateVolumeProfileAnchor('d-1', { time: 200, price: 5 })
    expect(store.getState().drawings[0]).toMatchObject({ t: 200, price: 5 })
  })

  it('patches and sanitizes profile inputs', () => {
    const store = createDrawingsStore(options())
    store.getState().setDrawTool('vpanchored')
    store.getState().addAnchoredVolumeProfile({ time: 100, price: 1 })
    store.getState().updateVolumeProfileSettings('d-1', { valueAreaPct: 250, volumeMode: 'delta' })
    expect(store.getState().drawings[0]).toMatchObject({ vp: { valueAreaPct: 100, volumeMode: 'delta' } })
  })

  it('fills missing inputs on insert', () => {
    const store = createDrawingsStore(options())
    store.getState().insertDrawing({ type: 'vpanchored', t: 1, price: 2 })
    expect(store.getState().drawings[0]).toMatchObject({ vp: { valueAreaPct: 70 } })
  })
})

describe('volume profile defaults in drawing settings', () => {
  it('persists and resets the default inputs', () => {
    const storage = memoryStorage()
    const settings = createDrawingSettingsStore(storage)
    settings.getState().setVolumeProfileDefaults({ rowSize: 60, placement: 'right' })
    const reloaded = createDrawingSettingsStore(storage)
    expect(toolDefaultVolumeProfile(reloaded.getState())).toMatchObject({ rowSize: 60, placement: 'right' })
    reloaded.getState().resetVolumeProfileDefaults()
    expect(reloaded.getState().volumeProfile).toEqual(DEFAULT_VOLUME_PROFILE_SETTINGS)
  })
})
