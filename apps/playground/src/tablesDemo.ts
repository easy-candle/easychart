import type {
  Candle,
  StudyCandlePlot,
  StudyOhlcPoint,
  StudyOverlay,
  StudyTable,
  StudyTableCell,
  StudyTablePosition
} from '@easy-candle/easychart-core'

export const TABLE_POSITIONS: StudyTablePosition[] = [
  'topLeft',
  'topCenter',
  'topRight',
  'middleLeft',
  'middleCenter',
  'middleRight',
  'bottomLeft',
  'bottomCenter',
  'bottomRight'
]

/** Heikin-Ashi bars of the sample candles. */
export function heikinAshi(candles: readonly Candle[]): StudyOhlcPoint[] {
  const points: StudyOhlcPoint[] = []
  let previous: StudyOhlcPoint | null = null
  for (const bar of candles) {
    const close = (bar.open + bar.high + bar.low + bar.close) / 4
    const open: number = previous ? (previous.open + previous.close) / 2 : (bar.open + bar.close) / 2
    const point: StudyOhlcPoint = {
      time: bar.time,
      open,
      high: Math.max(bar.high, open, close),
      low: Math.min(bar.low, open, close),
      close
    }
    points.push(point)
    previous = point
  }
  return points
}

const label = (column: number, row: number, text: string): StudyTableCell => ({
  column,
  row,
  text,
  textColor: '#94a3b8',
  textAlign: 'left',
  textSize: 'small'
})

const value = (column: number, row: number, text: string, color = '#e2e8f0'): StudyTableCell => ({
  column,
  row,
  text,
  textColor: color,
  textAlign: 'right',
  textSize: 'small'
})

export type TablesDemoState = {
  position: StudyTablePosition
  style: StudyCandlePlot['style']
  /** Cells of the stats table; a tick replaces one of them only. */
  cells: StudyTableCell[]
  ticks: number
  candles: StudyOhlcPoint[]
}

export function buildTablesDemo(candles: readonly Candle[]): TablesDemoState {
  const last = candles[candles.length - 1] as Candle
  const first = candles[0] as Candle
  const change = ((last.close - first.close) / first.close) * 100
  let high = -Infinity
  let low = Infinity
  for (const bar of candles) {
    high = Math.max(high, bar.high)
    low = Math.min(low, bar.low)
  }
  const cells: StudyTableCell[] = [
    { column: 0, row: 0, text: 'Sample stats', textColor: '#ffffff', background: '#1e3a8a', bold: true, textSize: 'small' },
    label(0, 1, 'Last'),
    value(1, 1, last.close.toFixed(5)),
    label(0, 2, 'Change'),
    value(1, 2, `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`, change >= 0 ? '#26a69a' : '#ef5350'),
    label(0, 3, 'Range'),
    value(1, 3, `${low.toFixed(5)} – ${high.toFixed(5)}`),
    label(0, 4, 'Updates'),
    value(1, 4, '0', '#f59e0b')
  ]
  return { position: 'topRight', style: 'candle', cells, ticks: 0, candles: heikinAshi(candles) }
}

/** One table update as a replay step would make it: only the "Updates" cell is a new object. */
export function tickTablesDemo(state: TablesDemoState): TablesDemoState {
  const ticks = state.ticks + 1
  const cells = state.cells.map((cell) =>
    cell.column === 1 && cell.row === 4 ? value(1, 4, String(ticks), '#f59e0b') : cell
  )
  return { ...state, cells, ticks }
}

/** The candle pane's table: one object, so it is laid out once. */
const LEGEND: StudyTable = {
  id: 'legend',
  position: 'bottomRight',
  columns: 2,
  rows: 1,
  cells: [
    { column: 0, row: 0, text: 'up', background: '#22c55e', textColor: '#052e16', textSize: 'tiny' },
    { column: 1, row: 0, text: 'down', background: '#f43f5e', textColor: '#ffffff', textSize: 'tiny', tooltip: 'Close below open' }
  ]
}

/**
 * A stats table on the price pane (with a merged title row), and a pane with Heikin-Ashi candles or
 * bars and a small table of its own. Built from the state's objects, so unchanged parts stay the same.
 */
export function tablesOverlays(state: TablesDemoState): StudyOverlay[] {
  const stats: StudyTable = {
    id: 'stats',
    position: state.position,
    columns: 2,
    rows: 5,
    cells: state.cells,
    merges: [{ startColumn: 0, startRow: 0, endColumn: 1, endRow: 0 }],
    background: 'rgba(15, 23, 42, 0.85)',
    frameColor: '#334155',
    frameWidth: 1,
    borderColor: 'rgba(51, 65, 85, 0.6)',
    borderWidth: 1
  }
  const price: StudyOverlay = {
    id: 'demo-tables',
    type: 'study',
    pane: 'price',
    label: 'Tables demo',
    plots: [],
    fills: [],
    levels: [],
    tables: [stats]
  }
  const pane: StudyOverlay = {
    id: 'demo-candles-pane',
    type: 'study',
    pane: 'oscillator',
    label: 'Heikin-Ashi',
    plots: [],
    fills: [],
    levels: [],
    candles: [
      {
        id: 'ha',
        style: state.style,
        data: state.candles,
        upColor: '#22c55e',
        downColor: '#f43f5e',
        wickColor: '#94a3b8'
      }
    ],
    tables: [LEGEND]
  }
  return [price, pane]
}
