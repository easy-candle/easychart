import { useCallback, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { LineStyle } from 'lightweight-charts'
import { resolveChartPalette, type ChartSettingsState } from '../state/chartSettings'
import { useChartSettings } from '../EasyChartProvider'
import {
  mergeColorOverrides,
  mergeCrosshairSettings,
  useChartAppearanceOverrides
} from '../chart/chartAppearance'
import { PASSIVE } from '../drawing/svgStyles'
import { useChartLayer, type Point } from './ChartLayers'

export function crosshairDasharray(style: LineStyle): string | undefined {
  switch (style) {
    case LineStyle.Dotted:
      return '2 3'
    case LineStyle.Dashed:
      return '6 4'
    case LineStyle.LargeDashed:
      return '8 6'
    case LineStyle.SparseDotted:
      return '1 4'
    default:
      return undefined
  }
}

export type Haircross = {
  hRef: RefObject<SVGLineElement | null>
  vRef: RefObject<SVGLineElement | null>
  /** Moves the lines without a React render; `null` hides them. */
  apply(point: Point | null): void
}

export function useHaircross(): Haircross {
  const hRef = useRef<SVGLineElement>(null)
  const vRef = useRef<SVGLineElement>(null)
  const apply = useCallback((point: Point | null) => {
    const h = hRef.current
    const v = vRef.current
    if (!h || !v) return
    if (!point) {
      h.setAttribute('visibility', 'hidden')
      v.setAttribute('visibility', 'hidden')
      return
    }
    h.setAttribute('visibility', 'visible')
    h.setAttribute('y1', String(point.y))
    h.setAttribute('y2', String(point.y))
    v.setAttribute('visibility', 'visible')
    v.setAttribute('x1', String(point.x))
    v.setAttribute('x2', String(point.x))
  }, [])
  return useMemo(() => ({ hRef, vRef, apply }), [apply])
}

/** Crosshair lines drawn inside a layer SVG, styled from chart settings. */
export function HaircrossLines({ haircross }: { haircross: Haircross }): ReactNode {
  const { theme, coords } = useChartLayer()
  const overrides = useChartAppearanceOverrides()
  const colors = useChartSettings((s: ChartSettingsState) => s.colors)
  const storedCrosshair = useChartSettings((s: ChartSettingsState) => s.crosshair)
  const crosshair = mergeCrosshairSettings(storedCrosshair, overrides.crosshair)
  const palette = resolveChartPalette(theme, mergeColorOverrides(colors, overrides.colors))
  const { plotRight, height } = coords.plotSize()
  return (
    <g
      style={PASSIVE}
      stroke={palette.crosshairColor}
      strokeWidth={crosshair.lineWidth}
      strokeDasharray={crosshairDasharray(crosshair.lineStyle)}
    >
      <line ref={haircross.hRef} visibility="hidden" x1={0} y1={0} x2={plotRight} y2={0} />
      <line ref={haircross.vRef} visibility="hidden" x1={0} y1={0} x2={0} y2={height} />
    </g>
  )
}
