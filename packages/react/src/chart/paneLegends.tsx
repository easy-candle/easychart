import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { IChartApi } from 'lightweight-charts'

/**
 * Which pane a legend is rendered in. `pane` 0 is the price pane; oscillator studies get
 * panes 1, 2, … in overlay order. `split` is true when the host also gave `paneLegend`, so
 * each pane lists only its own studies.
 */
export type LegendPane = {
  pane: number
  split: boolean
  /** Pane of a study overlay (instance id). Overlays on the price pane, and unknown ids, are 0. */
  paneOf: (id: string) => number
}

export const LegendPaneContext = createContext<LegendPane | null>(null)

/** The pane the legend content is rendered in, or null outside an `EasyChart` legend. */
export function useLegendPane(): LegendPane | null {
  return useContext(LegendPaneContext)
}

/** True when a legend in `ctx` should list the study `id`. Without a context it lists everything. */
export function legendListsId(ctx: LegendPane | null, id: string): boolean {
  if (!ctx || !ctx.split) return true
  return ctx.paneOf(id) === ctx.pane
}

const SLOT_STYLE: CSSProperties = {
  position: 'absolute',
  left: 4,
  zIndex: 5,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 2,
  pointerEvents: 'none'
}

/** Top of each pane (index 1…), in px from the chart container's top. */
function paneTops(chart: IChartApi, container: HTMLElement, count: number): number[] {
  const panes = chart.panes()
  const origin = container.getBoundingClientRect().top
  const tops: number[] = []
  for (let index = 1; index <= count; index += 1) {
    const element = panes[index]?.getHTMLElement()
    tops.push(element ? element.getBoundingClientRect().top - origin : Number.NaN)
  }
  return tops
}

function sameTops(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((value, index) => Object.is(Math.round(value), Math.round(b[index] ?? Number.NaN)))
}

/** Renders `content` at the top-left of each oscillator pane, tracking pane resizes. */
export function PaneLegendSlots({
  chart,
  container,
  oscillatorIds,
  paneOf,
  content,
  scale = 1
}: {
  chart: IChartApi
  container: HTMLElement
  /** Oscillator study ids in pane order: `oscillatorIds[0]` is pane 1. */
  oscillatorIds: readonly string[]
  paneOf: (id: string) => number
  content: ReactNode
  /** Legend zoom, from the chart font size (1 = default). */
  scale?: number
}) {
  const [tops, setTops] = useState<number[]>([])
  const count = oscillatorIds.length

  useEffect(() => {
    let frame = 0
    const measure = (): void => {
      const next = paneTops(chart, container, count)
      setTops((prev) => (sameTops(prev, next) ? prev : next))
    }
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    })
    observer.observe(container)
    // Panes are created when the overlays sync, after this effect: watch them on the next frames.
    const observed = new Set<Element>()
    const watchPanes = (): void => {
      for (const pane of chart.panes()) {
        const element = pane.getHTMLElement()
        if (element && !observed.has(element)) {
          observed.add(element)
          observer.observe(element)
        }
      }
      measure()
    }
    frame = requestAnimationFrame(watchPanes)
    const late = window.setTimeout(watchPanes, 120)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(late)
      observer.disconnect()
    }
  }, [chart, container, count, oscillatorIds])

  return (
    <>
      {oscillatorIds.map((id, index) => {
        const top = tops[index]
        if (top == null || !Number.isFinite(top)) return null
        return (
          <div key={id} style={scale === 1 ? { ...SLOT_STYLE, top: top + 4 } : { ...SLOT_STYLE, top: (top + 4) / scale, zoom: scale }}>
            <LegendPaneContext.Provider value={{ pane: index + 1, split: true, paneOf }}>
              {content}
            </LegendPaneContext.Provider>
          </div>
        )
      })}
    </>
  )
}
