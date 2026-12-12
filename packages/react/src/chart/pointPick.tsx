import { useEffect, type CSSProperties } from 'react'
import { useStore } from 'zustand'
import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import { logicalToUnixTime } from '@easy-candle/easychart-core/chart/drawingTimeScale'
import type { ChartInteractionStore, PickedPoint } from '../state/chartInteraction'
import { UI_FONT_STACK } from '../drawing/svgStyles'

/**
 * The point a click picks: the time of the bar under it (past the last bar too, one interval per
 * bar) and the price, rounded to the chart's precision. Null when either is unknown.
 */
export function pickedPointAt(
  logical: number | undefined,
  price: number | null | undefined,
  candles: Candle[],
  intervalSeconds: number,
  pricePrecision: number
): PickedPoint | null {
  if (logical == null || price == null || !Number.isFinite(price)) return null
  const time = logicalToUnixTime(Math.round(logical), candles, intervalSeconds)
  if (time == null) return null
  const digits = Math.max(0, Math.min(12, Math.floor(pricePrecision)))
  return { time, price: Number(price.toFixed(digits)) }
}

const BANNER_STYLE: CSSProperties = {
  position: 'absolute',
  top: 8,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 30,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '4px 6px 4px 10px',
  borderRadius: 4,
  border: '1px solid rgba(251, 191, 36, 0.6)',
  background: 'rgba(9, 9, 11, 0.92)',
  color: '#f4f4f5',
  fontFamily: UI_FONT_STACK,
  fontSize: 12,
  pointerEvents: 'auto',
  whiteSpace: 'nowrap'
}

const CANCEL_STYLE: CSSProperties = {
  border: '1px solid #52525b',
  borderRadius: 3,
  background: 'transparent',
  color: '#d4d4d8',
  fontSize: 11,
  padding: '1px 6px',
  cursor: 'pointer'
}

/** While a pick waits: a prompt over the chart, a crosshair cursor, and Escape to cancel. */
export function PointPickBanner({ store, container }: { store: ChartInteractionStore; container: HTMLElement | null }) {
  const pick = useStore(store, (s) => s.pick)
  useEffect(() => {
    if (!pick) return undefined
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      store.getState().finishPick(null)
    }
    // Capture, so a dialog's own Escape handler does not see it.
    window.addEventListener('keydown', onKey, true)
    const previous = container?.style.cursor ?? ''
    if (container) container.style.cursor = 'crosshair'
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (container) container.style.cursor = previous
    }
  }, [pick, store, container])
  if (!pick) return null
  return (
    <div style={BANNER_STYLE} role="status" data-testid="point-pick-banner">
      <span>{pick.prompt}</span>
      <button type="button" style={CANCEL_STYLE} onClick={() => store.getState().finishPick(null)}>
        Cancel
      </button>
    </div>
  )
}
