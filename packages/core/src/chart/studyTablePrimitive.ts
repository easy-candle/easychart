import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  MouseEventParams,
  SeriesAttachedParameter,
  SeriesType,
  Time
} from 'lightweight-charts'
import type { StudyTable, StudyTableCell } from '../indicators/studyTypes'
import { KeyedDrawingCache, type KeyedSyncResult } from './keyedDrawingCache'
import type { PixelRect } from './studyDrawingGeometry'
import { measureDrawingText } from './studyDrawingPrimitive'
import {
  layoutTable,
  measureTableCell,
  tableBorderStrips,
  tableSlotAt,
  type MeasuredTableCell,
  type TableLayout,
  type TableSlot,
  type TableTextMeasure
} from './studyTableLayout'

export type StudyTablePrimitiveOptions = {
  /** Text width for a CSS font; defaults to a canvas measurement. */
  measure?: TableTextMeasure
}

type PreparedTable = {
  /** Measured text by cell object: a cell that is the same object as before is not measured again. */
  cells: Map<StudyTableCell, MeasuredTableCell>
  /** Cells measured for this version of the table (the rest were reused). */
  measured: number
  /** Layout for the pane size in `layoutKey`. */
  layout: TableLayout | null
  layoutKey: string
}

const DEFAULT_TEXT_COLOR = '#131722'

/**
 * Tables of one overlay, fixed to positions in the pane and drawn above everything else in it.
 * Tables are kept by id: a table that is the same object is not laid out again, and in a changed
 * table only cells that are new objects are measured. `setTables` with nothing changed does not ask
 * for a redraw.
 */
export class StudyTablePrimitive implements ISeriesPrimitive<Time> {
  private _chart: SeriesAttachedParameter<Time>['chart'] | null = null
  private _series: ISeriesApi<SeriesType, Time> | null = null
  private _requestUpdate: (() => void) | null = null
  private readonly _measure: TableTextMeasure
  private readonly _tables: KeyedDrawingCache<StudyTable, PreparedTable>
  private _paneSize: { width: number; height: number } | null = null
  private _hoverPoint: { x: number; y: number } | null = null
  private _hovered: { layout: TableLayout; slot: TableSlot } | null = null
  private readonly _renderer: IPrimitivePaneRenderer
  private readonly _paneViews: readonly IPrimitivePaneView[]
  private readonly _onCrosshair = (param: MouseEventParams<Time>): void => this.onCrosshair(param)

  constructor(options: StudyTablePrimitiveOptions = {}) {
    this._measure = options.measure ?? measureDrawingText
    this._tables = new KeyedDrawingCache<StudyTable, PreparedTable>((table, previous) => {
      const cells = new Map<StudyTableCell, MeasuredTableCell>()
      let measured = 0
      for (const cell of table.cells) {
        let text = previous?.cells.get(cell) ?? cells.get(cell)
        if (!text) {
          text = measureTableCell(cell, this._measure)
          measured += 1
        }
        cells.set(cell, text)
      }
      return { cells, measured, layout: null, layoutKey: '' }
    })
    this._renderer = { draw: (target) => this.draw(target) }
    this._paneViews = [{ zOrder: () => 'top', renderer: () => (this._tables.size ? this._renderer : null) }]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this._chart = param.chart
    this._series = param.series
    this._requestUpdate = param.requestUpdate
    param.chart.subscribeCrosshairMove(this._onCrosshair)
  }

  detached(): void {
    this._chart?.unsubscribeCrosshairMove(this._onCrosshair)
    this._chart = null
    this._series = null
    this._requestUpdate = null
    this._hovered = null
  }

  /** Replace the tables. Returns what changed; a redraw is asked for only when something did. */
  setTables(tables: readonly StudyTable[] | null | undefined): KeyedSyncResult {
    const result = this._tables.sync(tables)
    if (result.added || result.updated || result.removed) {
      this._hovered = this.findHovered()
      this._requestUpdate?.()
    }
    return result
  }

  get count(): number {
    return this._tables.size
  }

  /** Cells measured for the current version of a table (0 when it was unchanged or is unknown). */
  measuredCells(id: string): number {
    return this._tables.get(id)?.prepared.measured ?? 0
  }

  /** The table's layout in a pane of the given size (cached while table and size stay the same). */
  layoutOf(id: string, pane: { width: number; height: number }): TableLayout | null {
    const entry = this._tables.get(id)
    return entry ? this.layoutFor(entry.item, entry.prepared, pane) : null
  }

  private layoutFor(table: StudyTable, prepared: PreparedTable, pane: { width: number; height: number }): TableLayout | null {
    const key = `${pane.width}x${pane.height}`
    if (prepared.layoutKey !== key) {
      prepared.layout = layoutTable(
        table,
        (cell) => prepared.cells.get(cell) ?? measureTableCell(cell, this._measure),
        pane
      )
      prepared.layoutKey = key
    }
    return prepared.layout
  }

  updateAllViews(): void {
    // Layouts depend on the pane size only, which the renderer learns when it draws.
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this._paneViews
  }

  private findHovered(): { layout: TableLayout; slot: TableSlot } | null {
    const point = this._hoverPoint
    const pane = this._paneSize
    if (!point || !pane) return null
    const entries = this._tables.entries()
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      const entry = entries[index]
      if (!entry) continue
      const layout = this.layoutFor(entry.item, entry.prepared, pane)
      if (!layout) continue
      const slot = tableSlotAt(layout, point.x, point.y)
      if (slot) return slot.cell?.tooltip ? { layout, slot } : null
    }
    return null
  }

  private onCrosshair(param: MouseEventParams<Time>): void {
    let point = param.point ? { x: param.point.x, y: param.point.y } : null
    if (point && param.paneIndex != null && this._series) {
      try {
        if (this._series.getPane().paneIndex() !== param.paneIndex) point = null
      } catch {
        // Series being removed.
      }
    }
    this._hoverPoint = point
    const before = this._hovered?.slot.cell
    const after = this.findHovered()
    this._hovered = after
    if (before !== after?.slot.cell) this._requestUpdate?.()
  }

  private draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const pane = { width: Math.round(mediaSize.width), height: Math.round(mediaSize.height) }
      if (!this._paneSize || this._paneSize.width !== pane.width || this._paneSize.height !== pane.height) {
        this._paneSize = pane
        this._hovered = this.findHovered()
      }
      for (const { item, prepared } of this._tables.entries()) {
        const layout = this.layoutFor(item, prepared, pane)
        if (!layout) continue
        ctx.save()
        drawTable(ctx, item, layout)
        ctx.restore()
      }
      const hovered = this._hovered
      if (hovered?.slot.cell?.tooltip) drawTooltip(ctx, hovered.slot.cell.tooltip, hovered.slot.rect, pane, this._measure)
    })
  }
}

function fill(ctx: CanvasRenderingContext2D, rect: PixelRect): void {
  ctx.fillRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top)
}

/** Paint a laid-out table: background, cells, lines between cells, frame, then the text. */
export function drawTable(ctx: CanvasRenderingContext2D, table: StudyTable, layout: TableLayout): void {
  const { rect, inner, frameWidth } = layout
  if (table.background) {
    ctx.fillStyle = table.background
    fill(ctx, inner)
  }
  for (const slot of layout.slots) {
    const background = slot.cell?.background
    if (!background) continue
    ctx.fillStyle = background
    fill(ctx, slot.rect)
  }
  if (table.borderColor && layout.borderWidth > 0) {
    ctx.fillStyle = table.borderColor
    for (const strip of tableBorderStrips(layout)) fill(ctx, strip)
  }
  if (table.frameColor && frameWidth > 0) {
    ctx.fillStyle = table.frameColor
    fill(ctx, { left: rect.left, top: rect.top, right: rect.right, bottom: inner.top })
    fill(ctx, { left: rect.left, top: inner.bottom, right: rect.right, bottom: rect.bottom })
    fill(ctx, { left: rect.left, top: inner.top, right: inner.left, bottom: inner.bottom })
    fill(ctx, { left: inner.right, top: inner.top, right: rect.right, bottom: inner.bottom })
  }
  ctx.textBaseline = 'middle'
  for (const slot of layout.slots) {
    const cell = slot.cell
    const text = slot.text
    if (!cell || !text || !text.lines.length) continue
    const box = slot.rect
    if (box.right <= box.left || box.bottom <= box.top) continue
    ctx.save()
    ctx.beginPath()
    ctx.rect(box.left, box.top, box.right - box.left, box.bottom - box.top)
    ctx.clip()
    ctx.font = text.font
    ctx.fillStyle = cell.textColor ?? DEFAULT_TEXT_COLOR
    const align = cell.textAlign ?? 'center'
    ctx.textAlign = align
    const x =
      align === 'left' ? box.left + text.padX : align === 'right' ? box.right - text.padX : (box.left + box.right) / 2
    const free = box.bottom - box.top - text.textHeight
    const vertical = cell.textVerticalAlign ?? 'middle'
    const top =
      vertical === 'top' ? box.top + text.padY : vertical === 'bottom' ? box.bottom - text.padY - text.textHeight : box.top + free / 2
    text.lines.forEach((line, index) => ctx.fillText(line, x, top + index * text.lineHeight + text.lineHeight / 2))
    ctx.restore()
  }
}

function drawTooltip(
  ctx: CanvasRenderingContext2D,
  tooltip: string,
  anchor: PixelRect,
  pane: { width: number; height: number },
  measure: TableTextMeasure
): void {
  const font = '12px sans-serif'
  const lines = tooltip.split('\n')
  const lineHeight = 15
  const pad = 6
  let textWidth = 0
  for (const line of lines) textWidth = Math.max(textWidth, measure(line, font))
  const width = textWidth + pad * 2
  const height = lines.length * lineHeight + pad * 2
  let left = (anchor.left + anchor.right) / 2 - width / 2
  let top = anchor.bottom + 6
  if (top + height > pane.height) top = anchor.top - height - 6
  left = Math.max(2, Math.min(pane.width - width - 2, left))
  top = Math.max(2, top)
  ctx.save()
  ctx.fillStyle = 'rgba(19, 23, 34, 0.92)'
  ctx.fillRect(left, top, width, height)
  ctx.fillStyle = '#FFFFFF'
  ctx.font = font
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  lines.forEach((line, index) => ctx.fillText(line, left + pad, top + pad + index * lineHeight + lineHeight / 2))
  ctx.restore()
}
