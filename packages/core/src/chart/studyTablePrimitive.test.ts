import { describe, expect, it } from 'vitest'
import type { StudyTable, StudyTableCell } from '../indicators/studyTypes'
import { StudyTablePrimitive, drawTable } from './studyTablePrimitive'
import { layoutTable, measureTableCell, type TableLayout } from './studyTableLayout'

function setup() {
  let measures = 0
  const primitive = new StudyTablePrimitive({
    measure: (text) => {
      measures += 1
      return text.length * 10
    }
  })
  let updates = 0
  primitive.attached({
    chart: { subscribeCrosshairMove: () => undefined, unsubscribeCrosshairMove: () => undefined },
    series: { getPane: () => ({ paneIndex: () => 0 }) },
    requestUpdate: () => (updates += 1)
  } as never)
  return { primitive, updates: () => updates, measures: () => measures }
}

const cells = (count: number): StudyTableCell[] =>
  Array.from({ length: count }, (_, row) => ({ column: 0, row, text: `row ${row}` }))

const table = (over: Partial<StudyTable> = {}): StudyTable => ({
  id: 'stats',
  position: 'topRight',
  columns: 1,
  rows: 4,
  cells: cells(4),
  ...over
})

describe('StudyTablePrimitive', () => {
  it('measures a new table once and keeps an unchanged one without a redraw', () => {
    const { primitive, updates, measures } = setup()
    const first = table()
    expect(primitive.setTables([first])).toMatchObject({ added: 1 })
    expect(primitive.measuredCells('stats')).toBe(4)
    expect(updates()).toBe(1)
    const before = measures()
    expect(primitive.setTables([first])).toMatchObject({ kept: 1, added: 0, updated: 0 })
    expect(updates()).toBe(1)
    expect(measures()).toBe(before)
  })

  it('measures only the cells that are new objects in a changed table', () => {
    const { primitive, updates } = setup()
    const first = table()
    primitive.setTables([first])
    const nextCells = first.cells.slice()
    nextCells[3] = { column: 0, row: 3, text: 'changed' }
    expect(primitive.setTables([{ ...first, cells: nextCells }])).toMatchObject({ updated: 1 })
    expect(primitive.measuredCells('stats')).toBe(1)
    expect(updates()).toBe(2)
  })

  it('lays out again only when the table or the pane size changes', () => {
    const { primitive } = setup()
    const first = table()
    primitive.setTables([first])
    const a = primitive.layoutOf('stats', { width: 500, height: 300 })
    expect(primitive.layoutOf('stats', { width: 500, height: 300 })).toBe(a)
    const b = primitive.layoutOf('stats', { width: 600, height: 300 })
    expect(b).not.toBe(a)
    expect(b?.rect.right).toBe(594)
    primitive.setTables([{ ...first, position: 'bottomLeft' }])
    expect(primitive.layoutOf('stats', { width: 600, height: 300 })?.rect.left).toBe(6)
  })

  it('drops removed tables', () => {
    const { primitive, updates } = setup()
    primitive.setTables([table(), table({ id: 'other', position: 'bottomLeft' })])
    expect(primitive.count).toBe(2)
    expect(primitive.setTables([table()])).toMatchObject({ removed: 1 })
    expect(primitive.count).toBe(1)
    expect(updates()).toBe(2)
    primitive.setTables(undefined)
    expect(primitive.count).toBe(0)
    expect(primitive.paneViews()[0]?.renderer()).toBeNull()
  })
})

describe('drawTable', () => {
  it('paints background, cell colors, borders, frame and text', () => {
    const calls: string[] = []
    const ctx = new Proxy(
      { fillStyle: '' } as Record<string, unknown>,
      {
        get(target, key) {
          if (key in target) return target[key as string]
          return (...args: unknown[]) => calls.push(`${String(key)}${key === 'fillRect' ? `:${String(target.fillStyle)}` : ''}${key === 'fillText' ? `:${String(args[0])}` : ''}`)
        },
        set(target, key, value) {
          target[key as string] = value
          return true
        }
      }
    ) as unknown as CanvasRenderingContext2D
    const item: StudyTable = {
      id: 't',
      position: 'topLeft',
      columns: 2,
      rows: 1,
      background: '#fff',
      frameColor: '#000',
      borderColor: '#888',
      cells: [
        { column: 0, row: 0, text: 'A', background: '#f00' },
        { column: 1, row: 0, text: 'B\nC' }
      ]
    }
    const measure = (text: string): number => text.length * 10
    const layout = layoutTable(item, (cell) => measureTableCell(cell, measure), { width: 300, height: 200 }) as TableLayout
    drawTable(ctx, item, layout)
    const fills = calls.filter((call) => call.startsWith('fillRect'))
    expect(fills).toEqual([
      'fillRect:#fff',
      'fillRect:#f00',
      'fillRect:#888',
      'fillRect:#000',
      'fillRect:#000',
      'fillRect:#000',
      'fillRect:#000'
    ])
    expect(calls.filter((call) => call.startsWith('fillText'))).toEqual(['fillText:A', 'fillText:B', 'fillText:C'])
  })
})
