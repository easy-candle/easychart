import type {
  Candle,
  DrawingLayer,
  StudyBox,
  StudyLabel,
  StudyLine,
  StudyOverlay,
  StudyPolyline
} from '@easy-candle/easychart-core'

/** Pivot highs and lows: bars higher (lower) than `span` bars on each side. */
function pivots(candles: readonly Candle[], span: number): { index: number; high: boolean }[] {
  const found: { index: number; high: boolean }[] = []
  for (let index = span; index < candles.length - span; index += 1) {
    const bar = candles[index] as Candle
    let high = true
    let low = true
    for (let offset = 1; offset <= span; offset += 1) {
      const left = candles[index - offset] as Candle
      const right = candles[index + offset] as Candle
      if (left.high >= bar.high || right.high > bar.high) high = false
      if (left.low <= bar.low || right.low < bar.low) low = false
    }
    if (high) found.push({ index, high: true })
    else if (low) found.push({ index, high: false })
  }
  return found
}

export type DrawingsDemoState = {
  labels: StudyLabel[]
  lines: StudyLine[]
  boxes: StudyBox[]
  polylines: StudyPolyline[]
}

/** Drawings on the price pane built from the sample candles. */
export function buildDrawingsDemo(candles: readonly Candle[]): DrawingsDemoState {
  const last = candles.length - 1
  const turns = pivots(candles, 6)
  const labels: StudyLabel[] = turns.map(({ index, high }) => {
    const bar = candles[index] as Candle
    return {
      id: `pivot:${index}`,
      point: { time: bar.time, price: high ? bar.high : bar.low },
      anchor: high ? 'aboveBar' : 'belowBar',
      text: high ? 'H' : 'L',
      color: high ? '#ef5350' : '#26a69a',
      size: 'small',
      tooltip: `${high ? 'Pivot high' : 'Pivot low'} ${(high ? bar.high : bar.low).toFixed(5)}`
    }
  })
  const recent = turns.filter((turn) => turn.index > last - 160)
  const highs = recent.filter((turn) => turn.high).slice(-2)
  const lows = recent.filter((turn) => !turn.high).slice(-2)
  const lines: StudyLine[] = []
  const [h1, h2] = highs
  if (h1 && h2) {
    const [a, b] = [h1, h2]
    lines.push({
      id: 'resistance',
      from: { index: a.index, price: (candles[a.index] as Candle).high },
      to: { index: b.index, price: (candles[b.index] as Candle).high },
      extend: 'right',
      color: '#ef5350',
      width: 2
    })
  }
  const [l1, l2] = lows
  if (l1 && l2) {
    const [a, b] = [l1, l2]
    lines.push({
      id: 'support',
      from: { index: a.index, price: (candles[a.index] as Candle).low },
      to: { index: b.index, price: (candles[b.index] as Candle).low },
      extend: 'right',
      color: '#26a69a',
      width: 2
    })
  }
  const lastBar = candles[last] as Candle
  lines.push({
    id: 'target',
    from: { index: last, price: lastBar.close },
    to: { index: last + 15, price: lastBar.close * 1.004 },
    style: 'arrowRight',
    color: '#f59e0b',
    width: 2
  })
  lines.push({
    id: 'close',
    from: { index: last - 40, price: lastBar.close },
    to: { index: last, price: lastBar.close },
    extend: 'both',
    style: 'dotted',
    color: '#a1a1aa'
  })

  const rangeStart = last - 90
  let top = -Infinity
  let bottom = Infinity
  for (let index = rangeStart; index <= rangeStart + 30; index += 1) {
    const bar = candles[index] as Candle
    top = Math.max(top, bar.high)
    bottom = Math.min(bottom, bar.low)
  }
  const boxes: StudyBox[] = [
    {
      id: 'range',
      from: { index: rangeStart, price: top },
      to: { index: rangeStart + 30, price: bottom },
      background: 'rgba(56, 189, 248, 0.12)',
      borderColor: '#38bdf8',
      borderStyle: 'dashed',
      text: 'Range of 30 bars, wrapped to the box width',
      textWrap: true,
      textColor: '#7dd3fc',
      textSize: 'small',
      textVerticalAlign: 'top'
    },
    {
      id: 'zone',
      from: { index: last - 20, price: lastBar.close * 1.001 },
      to: { index: last - 10, price: lastBar.close * 0.999 },
      extend: 'right',
      background: 'rgba(245, 158, 11, 0.15)',
      borderWidth: 0,
      text: 'Zone',
      textSize: 'auto',
      textColor: 'rgba(245, 158, 11, 0.6)',
      textAlign: 'right'
    }
  ]

  const zig = turns.filter((turn) => turn.index > last - 220 && turn.index < last - 100)
  const polylines: StudyPolyline[] = [
    {
      id: 'zigzag',
      points: zig.map(({ index, high }) => ({
        index,
        price: high ? (candles[index] as Candle).high : (candles[index] as Candle).low
      })),
      color: '#c084fc',
      width: 2
    },
    {
      id: 'cloud',
      points: [0, 1, 2, 3, 4].map((step) => ({
        index: last - 150 + step * 8,
        price: (candles[last - 150] as Candle).close * (1 + 0.0025 * Math.sin(step * 1.4))
      })),
      curved: true,
      closed: true,
      color: '#22c55e',
      fillColor: 'rgba(34, 197, 94, 0.15)'
    }
  ]
  return { labels, lines, boxes, polylines }
}

/** Overlays for the chart: drawings on the price pane, and a pane with drawings only. */
export function drawingsOverlays(state: DrawingsDemoState, layer: DrawingLayer): StudyOverlay[] {
  const price: StudyOverlay = {
    id: 'demo-drawings',
    type: 'study',
    pane: 'price',
    label: 'Drawings demo',
    plots: [],
    fills: [],
    levels: [],
    labels: state.labels,
    lines: state.lines,
    // Boxes follow the layer toggle; the rest stay above the candles.
    boxes: state.boxes.map((box) => (box.layer === layer ? box : { ...box, layer })),
    lineFills: [{ id: 'channel', line1: 'resistance', line2: 'support', color: 'rgba(148, 163, 184, 0.12)' }],
    polylines: state.polylines
  }
  const pane: StudyOverlay = {
    id: 'demo-drawings-pane',
    type: 'study',
    pane: 'oscillator',
    label: 'Drawings pane',
    precision: 0,
    plots: [],
    fills: [],
    levels: [],
    polylines: [
      {
        id: 'wave',
        points: Array.from({ length: 60 }, (_, step) => ({
          index: step * 8,
          price: 50 + 40 * Math.sin(step / 4)
        })),
        curved: true,
        color: '#38bdf8',
        width: 2
      }
    ],
    boxes: [
      {
        id: 'band',
        from: { index: 0, price: 70 },
        to: { index: 1, price: 30 },
        extend: 'both',
        background: 'rgba(148, 163, 184, 0.08)',
        borderColor: 'rgba(148, 163, 184, 0.4)',
        borderStyle: 'dotted',
        layer: 'below'
      }
    ],
    labels: [
      {
        id: 'peak',
        point: { index: 8 * 6, price: 90 },
        text: 'Peak',
        shape: 'labelDown',
        color: '#0ea5e9',
        size: 'small'
      }
    ]
  }
  return [price, pane]
}

/** Move one pivot label to the next bar and recolor it: the other labels stay the same objects. */
export function nudgeOneLabel(state: DrawingsDemoState, candles: readonly Candle[], step: number): DrawingsDemoState {
  if (!state.labels.length) return state
  // Cycle through the ten most recent labels, which are on screen at first.
  const recent = Math.min(10, state.labels.length)
  const at = state.labels.length - recent + (step % recent)
  const labels = state.labels.slice()
  const label = labels[at] as StudyLabel
  const index = candles.findIndex((bar) => bar.time === label.point.time)
  const next = candles[Math.min(candles.length - 1, index + 1)] as Candle
  labels[at] = {
    ...label,
    point: { time: next.time, price: label.anchor === 'aboveBar' ? next.high : next.low },
    text: `${label.text?.charAt(0) ?? ''}${step}`,
    color: '#f59e0b'
  }
  return { ...state, labels }
}
