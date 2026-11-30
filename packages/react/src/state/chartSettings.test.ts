import { describe, expect, it } from 'vitest'
import { CrosshairMode } from 'lightweight-charts'
import { DEFAULT_CHART_TIMEZONE } from '@easy-candle/easychart-core/chartTimezone'
import { memoryStorage, STORAGE_KEYS } from '../storage'
import {
  createChartSettingsStore,
  DEFAULT_CROSSHAIR,
  parseChartSettings,
  resolveChartPalette
} from './chartSettings'

describe('parseChartSettings', () => {
  it('falls back to defaults for garbage', () => {
    expect(parseChartSettings(null).crosshair).toEqual(DEFAULT_CROSSHAIR)
    expect(parseChartSettings('x').timezone).toBe(DEFAULT_CHART_TIMEZONE)
  })

  it('drops invalid colors and keeps valid ones', () => {
    const parsed = parseChartSettings({ colors: { upColor: '#00ff00', downColor: 'red', grid: 'rgba(1,2,3,0.5)' } })
    expect(parsed.colors).toEqual({ upColor: '#00ff00', grid: 'rgba(1,2,3,0.5)' })
  })
})

describe('createChartSettingsStore', () => {
  it('loads what the storage holds', () => {
    const storage = memoryStorage({
      [STORAGE_KEYS.chartSettings]: { crosshair: { mode: CrosshairMode.Magnet } }
    })
    const store = createChartSettingsStore(storage)
    expect(store.getState().crosshair.mode).toBe(CrosshairMode.Magnet)
  })

  it('persists every edit under its key', () => {
    const storage = memoryStorage()
    const store = createChartSettingsStore(storage, 'custom')
    store.getState().setColors({ upColor: '#123456' })
    const saved = storage.snapshot().custom as { colors: Record<string, string> }
    expect(saved.colors.upColor).toBe('#123456')
  })

  it('saves and restores presets', () => {
    const store = createChartSettingsStore(memoryStorage())
    store.getState().setColors({ upColor: '#111111' })
    expect(store.getState().savePreset('  Mine  ')).toBe(true)
    store.getState().setColors({ upColor: '#222222' })
    const [preset] = store.getState().presets
    expect(preset.name).toBe('Mine')
    expect(store.getState().restorePreset(preset.id)).toBe(true)
    expect(store.getState().colors.upColor).toBe('#111111')
  })

  it('toggles invert scale', () => {
    const store = createChartSettingsStore(memoryStorage())
    store.getState().toggleInvertScale()
    expect(store.getState().priceScale.invertScale).toBe(true)
  })
})

describe('resolveChartPalette', () => {
  it('layers overrides on the theme palette', () => {
    const palette = resolveChartPalette('dark', { background: '#000000' })
    expect(palette.background).toBe('#000000')
    expect(palette.crosshairColor).toBe(resolveChartPalette('dark').scaleBorder)
  })
})
