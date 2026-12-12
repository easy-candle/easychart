import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  DrawingLayer,
  EasyChart,
  EasyChartProvider,
  localStorageAdapter,
  themedWordmarkUrl,
  useDrawings,
  type EasyChartEventType,
  type EasyChartHandle
} from '@easy-candle/easychart-react'
import type { DrawTool } from '@easy-candle/easychart-core/chart/drawingGeometry'
import { sampleCandles } from './sampleCandles'
import { buildDrawingsDemo, drawingsOverlays, nudgeOneLabel } from './drawingsDemo'
import { TABLE_POSITIONS, buildTablesDemo, tablesOverlays, tickTablesDemo } from './tablesDemo'

const EVENT_TYPES: EasyChartEventType[] = [
  'indicatorAdded',
  'indicatorChanged',
  'indicatorRemoved',
  'drawingCreated',
  'drawingChanged',
  'drawingRemoved',
  'click',
  'visibleRangeChange',
  'replayBar'
]

const TOOLS: DrawTool[] = [
  'select',
  'hline',
  'trendline',
  'fib',
  'rect',
  'long',
  'short',
  'vpfixed',
  'vpanchored'
]

const storage = localStorageAdapter('easychart-playground:')

const button: CSSProperties = {
  background: '#27272a',
  color: '#e4e4e7',
  border: '1px solid #3f3f46',
  borderRadius: 4,
  padding: '3px 8px',
  margin: '0 4px 4px 0',
  fontSize: 12,
  cursor: 'pointer'
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 12 }}>
      <h4 style={{ margin: '0 0 6px', fontSize: 12, textTransform: 'uppercase', opacity: 0.6 }}>{title}</h4>
      {children}
    </section>
  )
}

/** Draw-tool buttons. Drawings made here are reported with `source: 'user'`. */
function ToolRow() {
  const drawTool = useDrawings((s) => s.drawTool)
  const setDrawTool = useDrawings((s) => s.setDrawTool)
  return (
    <div style={{ padding: '6px 8px', borderBottom: '1px solid #27272a' }}>
      {TOOLS.map((tool) => (
        <button
          key={tool}
          type="button"
          style={{ ...button, ...(drawTool === tool ? { borderColor: '#f59e0b', color: '#fbbf24' } : {}) }}
          onClick={() => setDrawTool(tool)}
        >
          {tool}
        </button>
      ))}
    </div>
  )
}

/** Playground: every `EasyChartHandle` call and event. */
export function App(): React.JSX.Element {
  const candles = useMemo(() => sampleCandles(500), [])
  const chartRef = useRef<EasyChartHandle>(null)
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [result, setResult] = useState<unknown>(null)
  const [log, setLog] = useState<string[]>([])
  const [logCrosshair, setLogCrosshair] = useState(false)
  const [layoutText, setLayoutText] = useState('')
  const [watermark, setWatermark] = useState(true)
  const [screenshot, setScreenshot] = useState<string | null>(null)
  const [studyDrawings, setStudyDrawings] = useState(true)
  const [boxLayer, setBoxLayer] = useState<'above' | 'below'>('above')
  const [drawingsState, setDrawingsState] = useState(() => buildDrawingsDemo(candles))
  const [nudges, setNudges] = useState(0)
  const [autoNudge, setAutoNudge] = useState(false)
  const [tablesOn, setTablesOn] = useState(true)
  const [tablesState, setTablesState] = useState(() => buildTablesDemo(candles))
  const [autoTick, setAutoTick] = useState(false)
  const drawingOverlayList = useMemo(
    () => (studyDrawings ? drawingsOverlays(drawingsState, boxLayer) : []),
    [studyDrawings, drawingsState, boxLayer]
  )
  const tableOverlayList = useMemo(() => (tablesOn ? tablesOverlays(tablesState) : []), [tablesOn, tablesState])
  const externalOverlays = useMemo(() => {
    const list = [...drawingOverlayList, ...tableOverlayList]
    return list.length ? list : undefined
  }, [drawingOverlayList, tableOverlayList])

  // Replay-like table updates: one cell changes per tick.
  useEffect(() => {
    if (!autoTick) return undefined
    const timer = window.setInterval(() => setTablesState((state) => tickTablesDemo(state)), 200)
    return () => window.clearInterval(timer)
  }, [autoTick])

  // Replay-like updates: one label changes per tick, the rest keep their objects.
  useEffect(() => {
    if (!autoNudge) return undefined
    const timer = window.setInterval(() => {
      setNudges((count) => {
        const next = count + 1
        setDrawingsState((state) => nudgeOneLabel(state, candles, next))
        return next
      })
    }, 200)
    return () => window.clearInterval(timer)
  }, [autoNudge, candles])

  const lastBar = candles[candles.length - 1]
  const firstDrawingId = (): string | undefined => chartRef.current?.drawings.list()[0]?.drawing.id
  const firstIndicatorId = (): string | undefined => chartRef.current?.indicators.list()[0]?.id

  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return undefined
    const types: EasyChartEventType[] = logCrosshair ? [...EVENT_TYPES, 'crosshair'] : EVENT_TYPES
    const offs = types.map((type) =>
      chart.on(type, (event) => {
        const { source, ...rest } = event as { source: string }
        const line = `${type} [${source}] ${JSON.stringify(rest).slice(0, 160)}`
        setLog((prev) => [line, ...prev].slice(0, 40))
      })
    )
    return () => offs.forEach((off) => off())
  }, [logCrosshair])

  function run(fn: (chart: EasyChartHandle) => unknown): void {
    const chart = chartRef.current
    if (!chart) return
    setResult(fn(chart) ?? '(undefined)')
  }

  const act = (label: string, fn: (chart: EasyChartHandle) => unknown) => (
    <button type="button" style={button} onClick={() => run(fn)}>
      {label}
    </button>
  )

  return (
    <EasyChartProvider storage={storage}>
      <div style={{ display: 'flex', height: '100%' }}>
        <aside
          style={{ width: 340, padding: 12, overflowY: 'auto', fontSize: 12, borderRight: '1px solid #27272a' }}
        >
          <Section title="Indicators">
            {act('add RSI(9)', (c) => c.indicators.add('rsi', { period: 9 }))}
            {act('add MA', (c) => c.indicators.add('ma'))}
            {act('add Bollinger', (c) => c.indicators.add('bbands'))}
            {act('update first', (c) => {
              const id = firstIndicatorId()
              return id ? c.indicators.update(id, { period: 30 }) : 'no indicators'
            })}
            {act('remove first', (c) => {
              const id = firstIndicatorId()
              return id ? c.indicators.remove(id) : 'no indicators'
            })}
            {act('list', (c) => c.indicators.list())}
            {act('valueAt(last bar)', (c) =>
              c.indicators.list().map((info) => ({ id: info.id, values: c.indicators.valueAt(info.id, lastBar.time) }))
            )}
            {act('series sizes', (c) =>
              c.indicators.list().map((info) => {
                const series = c.indicators.series(info.id) ?? {}
                return { id: info.id, plots: Object.fromEntries(Object.entries(series).map(([k, v]) => [k, v.length])) }
              })
            )}
          </Section>

          <Section title="Drawings">
            {act('add trendline', (c) =>
              c.drawings.add({
                type: 'trendline',
                t1: candles[candles.length - 80].time,
                p1: candles[candles.length - 80].low,
                t2: candles[candles.length - 20].time,
                p2: candles[candles.length - 20].high
              })
            )}
            {act('add fib', (c) =>
              c.drawings.add({
                type: 'fib',
                t1: candles[candles.length - 120].time,
                p1: candles[candles.length - 120].low,
                t2: candles[candles.length - 60].time,
                p2: candles[candles.length - 60].high
              })
            )}
            {act('add long', (c) =>
              c.drawings.add({
                type: 'long',
                t: candles[candles.length - 30].time,
                entry: candles[candles.length - 30].close,
                stop: candles[candles.length - 30].close * 0.99,
                target: candles[candles.length - 30].close * 1.03,
                span: 20
              })
            )}
            {act('add hline (red)', (c) =>
              c.drawings.add({
                type: 'hline',
                price: lastBar.close,
                style: { color: '#ef4444', lineWidth: 2, lineStyle: 2 }
              })
            )}
            {act('update first (+1%)', (c) => {
              const info = c.drawings.list()[0]
              if (!info) return 'no drawings'
              const d = info.drawing
              if (d.type === 'hline') return c.drawings.update(d.id, { price: d.price * 1.01 })
              if (d.type === 'long' || d.type === 'short') return c.drawings.update(d.id, { entry: d.entry * 1.01 })
              if ('p2' in d) return c.drawings.update(d.id, { p2: d.p2 * 1.01 })
              return false
            })}
            {act('remove first', (c) => {
              const id = firstDrawingId()
              return id ? c.drawings.remove(id) : 'no drawings'
            })}
            {act('clear', (c) => c.drawings.clear())}
            {act('list (with values)', (c) => c.drawings.list())}
            {act('priceAt(last bar)', (c) =>
              c.drawings.list().map((info) => ({ id: info.drawing.id, price: c.drawings.priceAt(info.drawing.id, lastBar.time) }))
            )}
          </Section>

          <Section title="Study drawings (overlay)">
            <button type="button" style={button} onClick={() => setStudyDrawings((on) => !on)}>
              drawings: {studyDrawings ? 'on' : 'off'}
            </button>
            <button
              type="button"
              style={button}
              onClick={() => setBoxLayer((layer) => (layer === 'above' ? 'below' : 'above'))}
            >
              boxes: {boxLayer} candles
            </button>
            <button
              type="button"
              style={button}
              onClick={() => {
                const next = nudges + 1
                setNudges(next)
                setDrawingsState((state) => nudgeOneLabel(state, candles, next))
                setResult(`changed 1 of ${drawingsState.labels.length} labels`)
              }}
            >
              change one label
            </button>
            <button type="button" style={button} onClick={() => setAutoNudge((on) => !on)}>
              auto change: {autoNudge ? 'on' : 'off'}
            </button>
            <button
              type="button"
              style={button}
              onClick={() => {
                setDrawingsState((state) => ({ ...state, labels: state.labels.slice(0, -1) }))
                setResult('removed the last label')
              }}
            >
              remove last label
            </button>
            <button
              type="button"
              style={button}
              onClick={() => {
                setNudges(0)
                setDrawingsState(buildDrawingsDemo(candles))
              }}
            >
              reset
            </button>
          </Section>

          <Section title="Tables and candles (overlay)">
            <button type="button" style={button} onClick={() => setTablesOn((on) => !on)}>
              tables + candles: {tablesOn ? 'on' : 'off'}
            </button>
            <button
              type="button"
              style={button}
              onClick={() =>
                setTablesState((state) => ({
                  ...state,
                  position: TABLE_POSITIONS[(TABLE_POSITIONS.indexOf(state.position) + 1) % TABLE_POSITIONS.length] ?? 'topRight'
                }))
              }
            >
              table: {tablesState.position}
            </button>
            <button
              type="button"
              style={button}
              onClick={() => setTablesState((state) => ({ ...state, style: state.style === 'candle' ? 'bar' : 'candle' }))}
            >
              pane style: {tablesState.style}
            </button>
            <button type="button" style={button} onClick={() => setTablesState((state) => tickTablesDemo(state))}>
              change one cell
            </button>
            <button type="button" style={button} onClick={() => setAutoTick((on) => !on)}>
              auto change: {autoTick ? 'on' : 'off'}
            </button>
          </Section>

          <Section title="Replay">
            {act('start (200 bars back)', (c) => c.replay.start({ from: candles[candles.length - 200].time }))}
            {act('play', (c) => c.replay.play())}
            {act('pause', (c) => c.replay.pause())}
            {act('step', (c) => c.replay.step())}
            {act('step 10', (c) => c.replay.step(10))}
            {act('stepBack', (c) => c.replay.stepBack())}
            {[0.5, 1, 2, 4].map((speed) => (
              <span key={speed}>{act(`${speed}x`, (c) => c.replay.setSpeed(speed))}</span>
            ))}
            {act('seek 100 bars back', (c) => c.replay.seek(candles[candles.length - 100].time))}
            {act('stop', (c) => c.replay.stop())}
            {act('state', (c) => c.replay.state())}
          </Section>

          <Section title="Coords">
            {act('last close → y, last bar → x', (c) => ({
              y: c.coords.priceToY(lastBar.close),
              x: c.coords.timeToX(lastBar.time)
            }))}
            {act('x=200,y=200 → time/price', (c) => ({ time: c.coords.xToTime(200), price: c.coords.yToPrice(200) }))}
          </Section>

          <Section title="Save / load">
            {act('save', (c) => {
              const layout = c.save()
              setLayoutText(JSON.stringify(layout, null, 2))
              return layout
            })}
            {act('load (text below)', (c) => {
              try {
                return c.load(JSON.parse(layoutText))
              } catch {
                return 'invalid JSON'
              }
            })}
            <textarea
              value={layoutText}
              onChange={(event) => setLayoutText(event.target.value)}
              rows={5}
              style={{ width: '100%', background: '#18181b', color: '#e4e4e7', fontSize: 11 }}
            />
          </Section>

          <Section title="Chart">
            <button type="button" style={button} onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}>
              theme: {theme}
            </button>
            <button type="button" style={button} onClick={() => setWatermark((on) => !on)}>
              watermark: {watermark ? 'on' : 'off'}
            </button>
            {act('chart() timeScale width', (c) => c.chart()?.timeScale().width() ?? null)}
            {act('screenshot', (c) => {
              const canvas = c.chart()?.takeScreenshot()
              setScreenshot(canvas ? canvas.toDataURL('image/png') : null)
              return canvas ? `${canvas.width}×${canvas.height}` : null
            })}
            {screenshot && <img src={screenshot} alt="Chart screenshot" style={{ width: '100%', marginTop: 4 }} />}
          </Section>

          <Section title="Result">
            <pre style={{ whiteSpace: 'pre-wrap', margin: 0, maxHeight: 220, overflow: 'auto', fontSize: 11 }}>
              {JSON.stringify(result, null, 2)}
            </pre>
          </Section>

          <Section title="Events">
            <label style={{ display: 'block', marginBottom: 4 }}>
              <input type="checkbox" checked={logCrosshair} onChange={(e) => setLogCrosshair(e.target.checked)} /> log
              crosshair
            </label>
            <button type="button" style={button} onClick={() => setLog([])}>
              clear log
            </button>
            <div style={{ fontFamily: 'monospace', fontSize: 10.5, lineHeight: 1.4 }}>
              {log.map((line, index) => (
                <div key={index} style={{ borderBottom: '1px solid #27272a', padding: '2px 0' }}>
                  {line}
                </div>
              ))}
            </div>
          </Section>
        </aside>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <ToolRow />
          <div style={{ position: 'relative', flex: 1 }}>
            <EasyChart
              ref={chartRef}
              candles={candles}
              symbol="DEMO"
              timeframe="1h"
              theme={theme}
              pricePrecision={5}
              watermarkUrl={watermark ? themedWordmarkUrl(theme) : null}
              externalOverlays={externalOverlays}
            >
              <DrawingLayer />
            </EasyChart>
          </div>
        </div>
      </div>
    </EasyChartProvider>
  )
}
