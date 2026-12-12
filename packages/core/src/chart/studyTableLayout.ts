import type { StudyMarkerSize, StudyTable, StudyTableCell, StudyTablePosition } from '../indicators/studyTypes'
import type { PixelRect } from './studyDrawingGeometry'

/** Gap between a table and the pane edge it is anchored to, in CSS pixels. */
export const TABLE_MARGIN = 6

export const TABLE_FONT_PX: Record<StudyMarkerSize, number> = {
  tiny: 8,
  small: 10,
  normal: 12,
  large: 16,
  huge: 24
}

const LINE_HEIGHT = 1.25

/** Text width in CSS pixels for a CSS font. */
export type TableTextMeasure = (text: string, font: string) => number

/** A cell's text, measured once and kept while the cell is the same object. */
export type MeasuredTableCell = {
  lines: string[]
  font: string
  fontPx: number
  lineHeight: number
  /** Widest line. */
  textWidth: number
  textHeight: number
  padX: number
  padY: number
}

/** One drawn slot of the grid: a cell, a merged block of cells, or an empty position. */
export type TableSlot = {
  column: number
  row: number
  columnSpan: number
  rowSpan: number
  cell: StudyTableCell | null
  text: MeasuredTableCell | null
  rect: PixelRect
}

export type TableLayout = {
  /** Outer edge, frame included. */
  rect: PixelRect
  /** Inside the frame. */
  inner: PixelRect
  columnWidths: number[]
  rowHeights: number[]
  frameWidth: number
  borderWidth: number
  slots: TableSlot[]
}

function fontPxOf(size: StudyTableCell['textSize']): number {
  if (typeof size === 'number') return Number.isFinite(size) && size > 0 ? size : TABLE_FONT_PX.normal
  return (size && TABLE_FONT_PX[size]) || TABLE_FONT_PX.normal
}

/** CSS font of a cell. */
export function tableCellFont(cell: StudyTableCell): string {
  const px = fontPxOf(cell.textSize)
  const family = cell.font === 'monospace' ? 'monospace' : 'sans-serif'
  return `${cell.italic ? 'italic ' : ''}${cell.bold ? 'bold ' : ''}${px}px ${family}`
}

export function measureTableCell(cell: StudyTableCell, measure: TableTextMeasure): MeasuredTableCell {
  const fontPx = fontPxOf(cell.textSize)
  const font = tableCellFont(cell)
  const lines = cell.text ? cell.text.split('\n') : []
  let textWidth = 0
  for (const line of lines) textWidth = Math.max(textWidth, measure(line, font))
  const lineHeight = Math.round(fontPx * LINE_HEIGHT)
  return {
    lines,
    font,
    fontPx,
    lineHeight,
    textWidth: Math.ceil(textWidth),
    textHeight: lines.length * lineHeight,
    padX: Math.max(3, Math.round(fontPx * 0.4)),
    padY: Math.max(2, Math.round(fontPx * 0.2))
  }
}

function whole(value: number | undefined, fallback: number): number {
  return value != null && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback
}

type Block = { column: number; row: number; columnSpan: number; rowSpan: number }

/**
 * Merges inside the grid, start corner first; a merge that overlaps an earlier one is ignored, as
 * is a merge of a single cell.
 */
export function validTableMerges(table: Pick<StudyTable, 'columns' | 'rows' | 'merges'>): Block[] {
  const columns = whole(table.columns, 0)
  const rows = whole(table.rows, 0)
  const taken = new Set<number>()
  const blocks: Block[] = []
  for (const merge of table.merges ?? []) {
    const c0 = Math.max(0, Math.min(whole(merge.startColumn, 0), whole(merge.endColumn, 0)))
    const c1 = Math.min(columns - 1, Math.max(whole(merge.startColumn, 0), whole(merge.endColumn, 0)))
    const r0 = Math.max(0, Math.min(whole(merge.startRow, 0), whole(merge.endRow, 0)))
    const r1 = Math.min(rows - 1, Math.max(whole(merge.startRow, 0), whole(merge.endRow, 0)))
    if (c1 < c0 || r1 < r0 || (c0 === c1 && r0 === r1)) continue
    let free = true
    for (let row = r0; row <= r1 && free; row += 1) {
      for (let column = c0; column <= c1; column += 1) {
        if (taken.has(row * columns + column)) {
          free = false
          break
        }
      }
    }
    if (!free) continue
    for (let row = r0; row <= r1; row += 1) {
      for (let column = c0; column <= c1; column += 1) taken.add(row * columns + column)
    }
    blocks.push({ column: c0, row: r0, columnSpan: c1 - c0 + 1, rowSpan: r1 - r0 + 1 })
  }
  return blocks
}

/** Left or top edge of a table of `size` in a pane of `extent` for one axis of a position. */
function anchorStart(where: 'start' | 'center' | 'end', size: number, extent: number, margin: number): number {
  if (where === 'start') return margin
  if (where === 'end') return extent - size - margin
  return Math.round((extent - size) / 2)
}

function axesOf(position: StudyTablePosition): { x: 'start' | 'center' | 'end'; y: 'start' | 'center' | 'end' } {
  const y = position.startsWith('top') ? 'start' : position.startsWith('bottom') ? 'end' : 'center'
  const x = position.endsWith('Left') ? 'start' : position.endsWith('Right') ? 'end' : 'center'
  return { x, y }
}

/**
 * Size and place a table in a pane. Columns are as wide as their widest cell and rows as tall as
 * their tallest (a cell `width` / `height` in percent of the pane overrides its text); a merged
 * block that needs more room widens the columns (rows) it spans evenly. Columns and rows with no
 * content collapse to nothing. Null when the table has no rows or columns.
 */
export function layoutTable(
  table: StudyTable,
  measured: (cell: StudyTableCell) => MeasuredTableCell,
  pane: { width: number; height: number },
  margin = TABLE_MARGIN
): TableLayout | null {
  const columns = whole(table.columns, 0)
  const rows = whole(table.rows, 0)
  if (columns <= 0 || rows <= 0) return null
  const frameWidth = table.frameColor || table.frameWidth ? whole(table.frameWidth, table.frameColor ? 1 : 0) : 0
  const borderWidth = table.borderColor || table.borderWidth ? whole(table.borderWidth, table.borderColor ? 1 : 0) : 0

  const cells = new Map<number, StudyTableCell>()
  for (const cell of table.cells) {
    const column = whole(cell.column, -1)
    const row = whole(cell.row, -1)
    if (column < 0 || row < 0 || column >= columns || row >= rows) continue
    cells.set(row * columns + column, cell)
  }

  const blocks = validTableMerges(table)
  const covered = new Set<number>()
  const blockAt = new Map<number, Block>()
  for (const block of blocks) {
    blockAt.set(block.row * columns + block.column, block)
    for (let row = block.row; row < block.row + block.rowSpan; row += 1) {
      for (let column = block.column; column < block.column + block.columnSpan; column += 1) {
        if (row !== block.row || column !== block.column) covered.add(row * columns + column)
      }
    }
  }

  const sizeOf = (cell: StudyTableCell | undefined): { text: MeasuredTableCell | null; width: number; height: number } => {
    if (!cell) return { text: null, width: 0, height: 0 }
    const text = measured(cell)
    const fitWidth = text.lines.length ? text.textWidth + text.padX * 2 : 0
    const fitHeight = text.lines.length ? text.textHeight + text.padY * 2 : 0
    const width = cell.width != null && cell.width > 0 ? Math.round((pane.width * cell.width) / 100) : fitWidth
    const height = cell.height != null && cell.height > 0 ? Math.round((pane.height * cell.height) / 100) : fitHeight
    return { text, width, height }
  }

  const columnWidths = new Array<number>(columns).fill(0)
  const rowHeights = new Array<number>(rows).fill(0)
  const slots: Omit<TableSlot, 'rect'>[] = []
  const spanned: { block: Block; width: number; height: number }[] = []
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const key = row * columns + column
      if (covered.has(key)) continue
      const cell = cells.get(key)
      const block = blockAt.get(key)
      const size = sizeOf(cell)
      if (block) {
        spanned.push({ block, width: size.width, height: size.height })
      } else {
        columnWidths[column] = Math.max(columnWidths[column] as number, size.width)
        rowHeights[row] = Math.max(rowHeights[row] as number, size.height)
      }
      slots.push({
        column,
        row,
        columnSpan: block?.columnSpan ?? 1,
        rowSpan: block?.rowSpan ?? 1,
        cell: cell ?? null,
        text: size.text
      })
    }
  }
  const widen = (sizes: number[], start: number, span: number, need: number): void => {
    let have = borderWidth * (span - 1)
    for (let index = start; index < start + span; index += 1) have += sizes[index] as number
    if (need <= have) return
    const extra = need - have
    const each = Math.floor(extra / span)
    let rest = extra - each * span
    for (let index = start; index < start + span; index += 1) {
      sizes[index] = (sizes[index] as number) + each + (rest > 0 ? 1 : 0)
      if (rest > 0) rest -= 1
    }
  }
  for (const { block, width, height } of spanned) {
    widen(columnWidths, block.column, block.columnSpan, width)
    widen(rowHeights, block.row, block.rowSpan, height)
  }

  const innerWidth = columnWidths.reduce((sum, width) => sum + width, 0) + borderWidth * (columns - 1)
  const innerHeight = rowHeights.reduce((sum, height) => sum + height, 0) + borderWidth * (rows - 1)
  const width = innerWidth + frameWidth * 2
  const height = innerHeight + frameWidth * 2
  const axes = axesOf(table.position)
  const left = anchorStart(axes.x, width, pane.width, margin)
  const top = anchorStart(axes.y, height, pane.height, margin)
  const rect: PixelRect = { left, top, right: left + width, bottom: top + height }
  const inner: PixelRect = {
    left: left + frameWidth,
    top: top + frameWidth,
    right: left + frameWidth + innerWidth,
    bottom: top + frameWidth + innerHeight
  }
  const xs: number[] = []
  let x = inner.left
  for (const columnWidth of columnWidths) {
    xs.push(x)
    x += columnWidth + borderWidth
  }
  const ys: number[] = []
  let y = inner.top
  for (const rowHeight of rowHeights) {
    ys.push(y)
    y += rowHeight + borderWidth
  }
  const placed: TableSlot[] = slots.map((slot) => {
    const lastColumn = slot.column + slot.columnSpan - 1
    const lastRow = slot.row + slot.rowSpan - 1
    return {
      ...slot,
      rect: {
        left: xs[slot.column] as number,
        top: ys[slot.row] as number,
        right: (xs[lastColumn] as number) + (columnWidths[lastColumn] as number),
        bottom: (ys[lastRow] as number) + (rowHeights[lastRow] as number)
      }
    }
  })
  return { rect, inner, columnWidths, rowHeights, frameWidth, borderWidth, slots: placed }
}

/**
 * Strips of the lines between cells: each slot owns the line on its right (its own height) and the
 * line below it (its width plus the crossing), so no pixel is painted twice.
 */
export function tableBorderStrips(layout: TableLayout): PixelRect[] {
  const width = layout.borderWidth
  if (width <= 0) return []
  const columns = layout.columnWidths.length
  const rows = layout.rowHeights.length
  const strips: PixelRect[] = []
  for (const slot of layout.slots) {
    const notLastColumn = slot.column + slot.columnSpan < columns
    const notLastRow = slot.row + slot.rowSpan < rows
    const { rect } = slot
    if (notLastColumn) strips.push({ left: rect.right, top: rect.top, right: rect.right + width, bottom: rect.bottom })
    if (notLastRow) {
      strips.push({
        left: rect.left,
        top: rect.bottom,
        right: rect.right + (notLastColumn ? width : 0),
        bottom: rect.bottom + width
      })
    }
  }
  return strips
}

/** The slot under a point, or null. */
export function tableSlotAt(layout: TableLayout, x: number, y: number): TableSlot | null {
  const { rect } = layout
  if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null
  for (const slot of layout.slots) {
    const r = slot.rect
    if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) return slot
  }
  return null
}
