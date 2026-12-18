import { describe, expect, it } from 'vitest'
import { LineStyle } from 'lightweight-charts'
import {
  DEFAULT_CHART_FONT_SIZE,
  HIDDEN_PRICE_TEXT,
  chartLegendScale,
  legendRightInset,
  LEGEND_SCALE_GAP,
  mergeColorOverrides,
  mergeCrosshairSettings,
  priceScaleVisibility,
  resolveChartFontSize
} from './chartAppearance'
import { DEFAULT_CROSSHAIR } from '../state/chartSettings'

describe('resolveChartFontSize', () => {
  it('defaults to the lightweight-charts size', () => {
    expect(DEFAULT_CHART_FONT_SIZE).toBe(12)
    expect(resolveChartFontSize()).toBe(12)
    expect(resolveChartFontSize(null)).toBe(12)
    expect(resolveChartFontSize({})).toBe(12)
  })

  it('passes a valid size through', () => {
    expect(resolveChartFontSize({ fontSize: 18 })).toBe(18)
    expect(resolveChartFontSize({ fontSize: 15.5 })).toBe(15.5)
  })

  it('ignores invalid sizes and clamps extreme ones', () => {
    expect(resolveChartFontSize({ fontSize: Number.NaN })).toBe(12)
    expect(resolveChartFontSize({ fontSize: 0 })).toBe(12)
    expect(resolveChartFontSize({ fontSize: -4 })).toBe(12)
    expect(resolveChartFontSize({ fontSize: 2 })).toBe(6)
    expect(resolveChartFontSize({ fontSize: 400 })).toBe(48)
  })
})

describe('chartLegendScale', () => {
  it('is 1 at the default size and grows with the font size', () => {
    expect(chartLegendScale()).toBe(1)
    expect(chartLegendScale({ fontSize: 12 })).toBe(1)
    expect(chartLegendScale({ fontSize: 18 })).toBe(1.5)
    expect(chartLegendScale({ fontSize: 21 })).toBe(1.75)
  })
})

describe('mergeCrosshairSettings', () => {
  it('returns the stored settings without an override', () => {
    expect(mergeCrosshairSettings(DEFAULT_CROSSHAIR)).toBe(DEFAULT_CROSSHAIR)
    expect(mergeCrosshairSettings(DEFAULT_CROSSHAIR, null)).toBe(DEFAULT_CROSSHAIR)
  })

  it('puts defined override values on top and leaves the stored object alone', () => {
    const merged = mergeCrosshairSettings(DEFAULT_CROSSHAIR, {
      lineWidth: 3,
      lineStyle: LineStyle.Solid,
      visible: undefined
    })
    expect(merged).toEqual({ ...DEFAULT_CROSSHAIR, lineWidth: 3, lineStyle: LineStyle.Solid })
    expect(DEFAULT_CROSSHAIR.lineWidth).toBe(1)
  })
})

describe('mergeColorOverrides', () => {
  it('keeps stored colors the override does not set', () => {
    const stored = { upColor: '#00ff00', text: '#cccccc' }
    expect(mergeColorOverrides(stored)).toBe(stored)
    expect(mergeColorOverrides(stored, { text: '#ffffff', grid: undefined })).toEqual({
      upColor: '#00ff00',
      text: '#ffffff'
    })
    expect(stored.text).toBe('#cccccc')
  })
})

describe('priceScaleVisibility', () => {
  it('hides the right scale, and the left one when a study uses it', () => {
    expect(priceScaleVisibility(true, false)).toEqual({ right: false, left: false })
    expect(priceScaleVisibility(true, true)).toEqual({ right: false, left: false })
  })

  it('shows the right scale, and the left one only when in use', () => {
    expect(priceScaleVisibility(false, false)).toEqual({ right: true, left: false })
    expect(priceScaleVisibility(false, true)).toEqual({ right: true, left: true })
  })

  it('has a visible placeholder for the legend values', () => {
    expect(HIDDEN_PRICE_TEXT.length).toBeGreaterThan(0)
    expect(HIDDEN_PRICE_TEXT).not.toMatch(/\d/)
  })
})

describe('legendRightInset', () => {
  it('ends the legend before the right price scale', () => {
    expect(legendRightInset(60, 1)).toBe(60 + LEGEND_SCALE_GAP)
  })

  it('divides by the legend zoom, since CSS zoom scales the offset too', () => {
    expect(legendRightInset(80, 1.75) * 1.75).toBeCloseTo(80 + LEGEND_SCALE_GAP, 10)
  })

  it('treats a hidden or unknown scale as no width', () => {
    expect(legendRightInset(0, 1)).toBe(LEGEND_SCALE_GAP)
    expect(legendRightInset(null, 1)).toBe(LEGEND_SCALE_GAP)
    expect(legendRightInset(Number.NaN, 0)).toBe(LEGEND_SCALE_GAP)
  })
})
