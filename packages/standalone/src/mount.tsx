import { createRef } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import type { Candle } from '@easy-candle/easychart-core/candleUtils'
import type { DrawTool } from '@easy-candle/easychart-core/chart/drawingGeometry'
import {
  createEasyChartStores,
  DrawingLayer,
  EasyChart,
  EasyChartProvider,
  localStorageAdapter,
  type EasyChartHandle,
  type EasyChartProps,
  type EasyChartStorage
} from '@easy-candle/easychart-react'

export type MountOptions = Pick<
  EasyChartProps,
  | 'candles'
  | 'symbol'
  | 'timeframe'
  | 'chartType'
  | 'pricePrecision'
  | 'watermarkUrl'
  | 'licenseKey'
  | 'appId'
  | 'showOhlcLegend'
  | 'markers'
  | 'emptyMessage'
> & {
  /** Default `dark`. */
  theme?: EasyChartProps['theme']
  /**
   * Where indicators, drawings and settings persist. `'local'` uses localStorage
   * (keys prefixed `easychart:`); omitted keeps everything in memory.
   */
  storage?: 'local' | EasyChartStorage
}

export type ChartOptions = Omit<MountOptions, 'storage'>

/** The `<EasyChart>` ref API plus controls for the mounted chart. */
export type EasyChartInstance = EasyChartHandle & {
  setCandles(candles: Candle[]): void
  /** Merge `options` into the current ones and re-render. */
  setOptions(options: Partial<ChartOptions>): void
  /** `select` for pan/edit, or a drawing tool such as `trendline`. */
  setDrawTool(tool: DrawTool): void
  /** Unmount and remove the chart from its element. */
  destroy(): void
}

const mounted = new WeakMap<HTMLElement, EasyChartInstance>()

function resolveElement(target: HTMLElement | string): HTMLElement {
  const element = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target
  if (!element) throw new Error(`[easychart] mount target not found: ${String(target)}`)
  return element
}

function resolveStorage(storage: MountOptions['storage']): EasyChartStorage | undefined {
  return storage === 'local' ? localStorageAdapter() : storage
}

/**
 * Render a chart into `target` (an element or a selector). The element needs a height.
 * Mounting into an element that already has a chart replaces it.
 */
export function mount(target: HTMLElement | string, options: MountOptions): EasyChartInstance {
  const element = resolveElement(target)
  mounted.get(element)?.destroy()
  if (element.clientHeight === 0) {
    console.warn('[easychart] mount target has no height; the chart will be invisible until it gets one.')
  }

  const host = document.createElement('div')
  host.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden'
  element.appendChild(host)

  const { storage, ...initial } = options
  let current: ChartOptions = initial
  const stores = createEasyChartStores({ storage: resolveStorage(storage) })
  const ref = createRef<EasyChartHandle>()
  const root = createRoot(host)

  const render = (): void => {
    root.render(
      <EasyChartProvider stores={stores}>
        <EasyChart ref={ref} theme="dark" {...current}>
          <DrawingLayer />
        </EasyChart>
      </EasyChartProvider>
    )
  }
  // Synchronous so the ref API exists when mount returns.
  flushSync(render)
  const handle = ref.current
  if (!handle) throw new Error('[easychart] chart failed to mount')

  let destroyed = false
  const instance: EasyChartInstance = {
    ...handle,
    setCandles(candles) {
      if (destroyed) return
      current = { ...current, candles }
      render()
    },
    setOptions(next) {
      if (destroyed) return
      current = { ...current, ...next }
      render()
    },
    setDrawTool(tool) {
      stores.drawings.getState().setDrawTool(tool)
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      mounted.delete(element)
      handle.replay.stop()
      root.unmount()
      host.remove()
    }
  }
  mounted.set(element, instance)
  return instance
}
