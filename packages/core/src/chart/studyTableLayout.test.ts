import { describe, expect, it } from 'vitest'
import type { StudyTable, StudyTableCell } from '../indicators/studyTypes'
import {
  TABLE_MARGIN,
  layoutTable,
  measureTableCell,
  tableBorderStrips,
  tableCellFont,
  tableSlotAt,
  validTableMerges,
  type TableLayout
} from './studyTableLayout'

/** 10px per character, whatever the font. */
const measure = (text: string): number => text.length * 10
const measured = (cell: StudyTableCell) => measureTableCell(cell, measure)
const pane = { width: 800, height: 400 }

const table = (over: Partial<StudyTable> = {}): StudyTable => ({
  id: 't',
  position: 'topLeft',
  columns: 2,
  rows: 2,
  cells: [],
  ...over
})

// Normal text: 12px font, 15px lines, 5px side padding, 2px top and bottom padding.
const cell = (column: number, row: number, text: string, over: Partial<StudyTableCell> = {}): StudyTableCell => ({
  column,
  row,
  text,
  ...over
})

function area(layout: TableLayout, strips = tableBorderStrips(layout)): number {
  return strips.reduce((sum, rect) => sum + (rect.right - rect.left) * (rect.bottom - rect.top), 0)
}

describe('measureTableCell', () => {
  it('measures lines, font and padding', () => {
    const text = measured(cell(0, 0, 'ab\nabcd', { textSize: 'large', bold: true, font: 'monospace' }))
    expect(text.lines).toEqual(['ab', 'abcd'])
    expect(text.textWidth).toBe(40)
    expect(text.lineHeight).toBe(20)
    expect(text.textHeight).toBe(40)
    expect(text.font).toBe('bold 16px monospace')
    expect(tableCellFont(cell(0, 0, '', { italic: true, textSize: 9 }))).toBe('italic 9px sans-serif')
  })
})

describe('layoutTable', () => {
  it('sizes columns and rows to their widest and tallest cells', () => {
    const layout = layoutTable(
      table({ cells: [cell(0, 0, 'a'), cell(1, 0, 'abc'), cell(0, 1, 'abcdef'), cell(1, 1, 'x\ny')] }),
      measured,
      pane
    ) as TableLayout
    expect(layout.columnWidths).toEqual([70, 40])
    expect(layout.rowHeights).toEqual([19, 34])
    expect(layout.rect).toEqual({ left: TABLE_MARGIN, top: TABLE_MARGIN, right: TABLE_MARGIN + 110, bottom: TABLE_MARGIN + 53 })
    expect(layout.slots).toHaveLength(4)
  })

  it('anchors to each of the nine positions', () => {
    const at = (position: StudyTable['position']) =>
      (layoutTable(table({ position, columns: 1, rows: 1, cells: [cell(0, 0, 'abcd')] }), measured, pane) as TableLayout).rect
    // 50 x 19.
    expect(at('topLeft')).toMatchObject({ left: 6, top: 6 })
    expect(at('topCenter')).toMatchObject({ left: 375, top: 6 })
    expect(at('topRight')).toMatchObject({ right: 794, top: 6 })
    expect(at('middleLeft')).toMatchObject({ left: 6, top: 191 })
    expect(at('middleCenter')).toMatchObject({ left: 375, top: 191 })
    expect(at('middleRight')).toMatchObject({ right: 794, top: 191 })
    expect(at('bottomLeft')).toMatchObject({ left: 6, bottom: 394 })
    expect(at('bottomCenter')).toMatchObject({ left: 375, bottom: 394 })
    expect(at('bottomRight')).toMatchObject({ right: 794, bottom: 394 })
  })

  it('takes cell width and height in percent of the pane', () => {
    const layout = layoutTable(
      table({ columns: 1, rows: 1, cells: [cell(0, 0, 'a', { width: 10, height: 5 })] }),
      measured,
      pane
    ) as TableLayout
    expect(layout.columnWidths).toEqual([80])
    expect(layout.rowHeights).toEqual([20])
  })

  it('adds frame and borders around and between cells', () => {
    const layout = layoutTable(
      table({
        cells: [cell(0, 0, 'a'), cell(1, 0, 'b'), cell(0, 1, 'c'), cell(1, 1, 'd')],
        frameColor: '#000',
        frameWidth: 2,
        borderColor: '#888',
        borderWidth: 1
      }),
      measured,
      pane
    ) as TableLayout
    // Columns 20 wide, rows 19 tall.
    expect(layout.rect.right - layout.rect.left).toBe(2 + 20 + 1 + 20 + 2)
    expect(layout.inner).toEqual({ left: 8, top: 8, right: 49, bottom: 47 })
    expect(layout.slots[1]?.rect).toEqual({ left: 29, top: 8, right: 49, bottom: 27 })
    // A vertical line of 39 px and a horizontal one of 41 px; the crossing pixel is painted once.
    expect(area(layout)).toBe(39 + 41 - 1)
  })

  it('a border color alone draws 1px lines', () => {
    const layout = layoutTable(table({ cells: [cell(0, 0, 'a')], borderColor: '#888' }), measured, pane) as TableLayout
    expect(layout.borderWidth).toBe(1)
    expect(layout.frameWidth).toBe(0)
  })

  it('merges cells: the start cell spans the block, and a wide block widens its columns', () => {
    const layout = layoutTable(
      table({
        columns: 3,
        rows: 2,
        cells: [cell(0, 0, 'a long title'), cell(1, 0, 'hidden'), cell(0, 1, 'a'), cell(1, 1, 'b'), cell(2, 1, 'c')],
        merges: [{ startColumn: 0, startRow: 0, endColumn: 2, endRow: 0 }],
        borderWidth: 1,
        borderColor: '#888'
      }),
      measured,
      pane
    ) as TableLayout
    // The title needs 130 px; the columns had 20 each plus 2 borders = 62; 68 more, split 23/23/22.
    expect(layout.columnWidths).toEqual([43, 43, 42])
    const title = layout.slots.find((slot) => slot.row === 0) as TableLayout['slots'][number]
    expect(title.cell?.text).toBe('a long title')
    expect(title.columnSpan).toBe(3)
    expect(title.rect.right - title.rect.left).toBe(130)
    expect(layout.slots.filter((slot) => slot.row === 0)).toHaveLength(1)
    // Title: line below (130 + 0); row 1: two vertical lines and nothing below.
    expect(area(layout)).toBe(130 + 19 * 2)
  })

  it('ignores merges outside the grid, of one cell, or over an earlier merge', () => {
    expect(
      validTableMerges({
        columns: 3,
        rows: 3,
        merges: [
          { startColumn: 0, startRow: 0, endColumn: 1, endRow: 1 },
          { startColumn: 1, startRow: 1, endColumn: 2, endRow: 2 },
          { startColumn: 2, startRow: 2, endColumn: 2, endRow: 2 },
          { startColumn: 2, startRow: 0, endColumn: 5, endRow: 1 }
        ]
      })
    ).toEqual([
      { column: 0, row: 0, columnSpan: 2, rowSpan: 2 },
      { column: 2, row: 0, columnSpan: 1, rowSpan: 2 }
    ])
  })

  it('collapses empty columns and skips cells outside the grid', () => {
    const layout = layoutTable(
      table({ columns: 3, rows: 1, cells: [cell(0, 0, 'ab'), cell(2, 0, 'c'), cell(5, 0, 'out')] }),
      measured,
      pane
    ) as TableLayout
    expect(layout.columnWidths).toEqual([30, 0, 20])
    expect(layoutTable(table({ columns: 0 }), measured, pane)).toBeNull()
  })

  it('finds the slot under a point', () => {
    const layout = layoutTable(table({ cells: [cell(0, 0, 'a'), cell(1, 1, 'b')] }), measured, pane) as TableLayout
    expect(tableSlotAt(layout, 10, 10)?.cell?.text).toBe('a')
    expect(tableSlotAt(layout, 40, 30)?.cell?.text).toBe('b')
    expect(tableSlotAt(layout, 300, 300)).toBeNull()
  })
})
