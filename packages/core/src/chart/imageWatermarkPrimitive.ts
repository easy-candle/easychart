import type {
  IPanePrimitive,
  IPanePrimitivePaneView,
  IPrimitivePaneRenderer,
  PaneAttachedParameter,
  Time
} from 'lightweight-charts'

export type ImageWatermarkLayout = {
  /** Image width as a share of the pane width. */
  widthRatio: number
  /** Cap on the image width in CSS pixels. */
  maxWidth: number
  /** Vertical center as a share of the pane height. */
  centerY: number
  /** Image height / width. */
  aspect: number
  opacity: number
}

/** Wordmark placement: below the centered symbol text, faint. */
export const WORDMARK_LAYOUT: ImageWatermarkLayout = Object.freeze({
  widthRatio: 0.48,
  maxWidth: 380,
  centerY: 0.58,
  aspect: 220 / 900,
  opacity: 0.08
})

export type WatermarkRect = { x: number; y: number; width: number; height: number }

/** Where the image sits inside a pane of `width` × `height` CSS pixels. */
export function imageWatermarkRect(width: number, height: number, layout: ImageWatermarkLayout): WatermarkRect | null {
  if (!(width > 0) || !(height > 0)) return null
  const w = Math.min(width * layout.widthRatio, layout.maxWidth)
  const h = w * layout.aspect
  return { x: width / 2 - w / 2, y: height * layout.centerY - h / 2, width: w, height: h }
}

/**
 * Image drawn on the pane canvas, so `chart.takeScreenshot()` includes it.
 * Attach with `chart.panes()[0].attachPrimitive(...)`.
 */
export class ImageWatermarkPrimitive implements IPanePrimitive<Time> {
  private _requestUpdate: (() => void) | null = null
  private _image: HTMLImageElement | null = null
  private _url: string | null = null
  private _layout: ImageWatermarkLayout
  private readonly _renderer: IPrimitivePaneRenderer
  private readonly _paneViews: readonly IPanePrimitivePaneView[]

  constructor(layout: ImageWatermarkLayout = WORDMARK_LAYOUT) {
    this._layout = layout
    this._renderer = { draw: (target) => this.draw(target) }
    this._paneViews = [{ zOrder: () => 'top', renderer: () => (this._image ? this._renderer : null) }]
  }

  attached(param: PaneAttachedParameter<Time>): void {
    this._requestUpdate = param.requestUpdate
  }

  detached(): void {
    this._requestUpdate = null
  }

  paneViews(): readonly IPanePrimitivePaneView[] {
    return this._paneViews
  }

  /** Load and show `url`; null hides the watermark. */
  setImage(url: string | null): void {
    if (url === this._url) return
    this._url = url
    this._image = null
    this._requestUpdate?.()
    if (!url || typeof Image === 'undefined') return
    const image = new Image()
    image.onload = () => {
      if (this._url !== url) return
      this._image = image
      this._requestUpdate?.()
    }
    image.src = url
  }

  setLayout(layout: ImageWatermarkLayout): void {
    this._layout = layout
    this._requestUpdate?.()
  }

  private draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const image = this._image
    if (!image) return
    const layout = this._layout
    target.useBitmapCoordinateSpace((scope) => {
      const rect = imageWatermarkRect(
        scope.bitmapSize.width / scope.horizontalPixelRatio,
        scope.bitmapSize.height / scope.verticalPixelRatio,
        layout
      )
      if (!rect) return
      const ctx = scope.context
      ctx.save()
      ctx.globalAlpha = layout.opacity
      ctx.drawImage(
        image,
        rect.x * scope.horizontalPixelRatio,
        rect.y * scope.verticalPixelRatio,
        rect.width * scope.horizontalPixelRatio,
        rect.height * scope.verticalPixelRatio
      )
      ctx.restore()
    })
  }
}
