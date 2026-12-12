import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Crosshair, X } from 'lucide-react'
import { ColorPickerPopup } from './OpacityColorField'
import type { DrawingLineStyle } from '@easy-candle/easychart-core/chart/drawingGeometry'
import { coerceIndicatorInput, getIndicator, mergeIndicatorSettings } from '@easy-candle/easychart-core/indicators'
import { parseSessionParts, sessionUtcOffsetLabel, toSessionParts } from '@easy-candle/easychart-core/chartTimezone'
import { useChartSettings } from '../EasyChartProvider'
import { parseColor, type Rgba } from '@easy-candle/easychart-core/cssColor'
import type {
  HistogramPalette,
  IndicatorInput,
  StudyFill,
  StudyLevel,
  StudyPlot,
  StudyStyle
} from '@easy-candle/easychart-core/indicators/studyTypes'
import {
  indicatorInputRows,
  isPickableInput,
  pickPrompt,
  pickedSettings,
  useEasyChartStores,
  mergedFillStyle,
  mergedLevelStyle,
  mergedPlotStyle,
  useExternalIndicators,
  useIndicatorInputs,
  useIndicatorStyles,
  type IndicatorStyleState
} from '../index'

const WIDTH_OPTIONS = [1, 2, 3, 4]
const STYLE_OPTIONS: Array<{ value: DrawingLineStyle; label: string }> = [
  { value: 0, label: 'Solid' },
  { value: 1, label: 'Dotted' },
  { value: 2, label: 'Dashed' },
  { value: 3, label: 'Large dashed' },
  { value: 4, label: 'Sparse dotted' }
]

const selectClass =
  'h-6 w-full min-w-0 rounded border border-zinc-700 bg-zinc-900 px-1 text-[11px] text-zinc-200 focus:border-amber-500/70 focus:outline-none'

const tabClass = (active: boolean): string =>
  `inline-flex h-7 flex-1 items-center justify-center rounded border text-xs font-medium transition-colors ${
    active
      ? 'border-amber-500/70 bg-amber-950/40 text-amber-300'
      : 'border-zinc-700 bg-zinc-900/80 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
  }`

const PALETTE_ROWS: Array<{ key: keyof HistogramPalette; label: string }> = [
  { key: 'growAbove', label: 'Grow above' },
  { key: 'fallAbove', label: 'Fall above' },
  { key: 'growBelow', label: 'Grow below' },
  { key: 'fallBelow', label: 'Fall below' }
]

type IndicatorStyleDialogProps = {
  indicatorId: string | null
  open: boolean
  onClose: () => void
}

function visibleOf(style: { visible?: boolean }): boolean {
  return style.visible !== false
}

function LineControls({
  style,
  onChange
}: {
  style: StudyStyle
  onChange: (patch: Partial<StudyStyle>) => void
}) {
  return (
    <div className="mt-2 flex items-end gap-2">
      <ColorPickerPopup label="Color" value={style.color} onChange={(color) => onChange({ color })} />
      <label className="flex w-16 shrink-0 flex-col gap-0.5">
        <span className="text-[9px] font-medium uppercase tracking-[0.08em] text-zinc-500">Width</span>
        <select
          aria-label="Line width"
          value={String(style.lineWidth)}
          onChange={(event) => onChange({ lineWidth: Number(event.target.value) })}
          className={selectClass}
        >
          {WIDTH_OPTIONS.map((width) => (
            <option key={width} value={String(width)}>
              {width}px
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[9px] font-medium uppercase tracking-[0.08em] text-zinc-500">Line</span>
        <select
          aria-label="Line style"
          value={String(style.lineStyle)}
          onChange={(event) => onChange({ lineStyle: Number(event.target.value) as DrawingLineStyle })}
          className={selectClass}
        >
          {STYLE_OPTIONS.map((option) => (
            <option key={option.value} value={String(option.value)}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

export default function IndicatorStyleDialog({ indicatorId, open, onClose }: IndicatorStyleDialogProps) {
  const styles = useIndicatorStyles((s) => s.byId)
  const setPlot = useIndicatorStyles((s) => s.setPlot)
  const setFill = useIndicatorStyles((s) => s.setFill)
  const setLevel = useIndicatorStyles((s) => s.setLevel)
  const resetStyles = useIndicatorStyles((s) => s.reset)
  const inputOverrides = useIndicatorInputs((s) => s.byId)
  const setInput = useIndicatorInputs((s) => s.setValue)
  const resetInputs = useIndicatorInputs((s) => s.reset)
  // Re-render when the host's catalog entries change.
  useExternalIndicators()
  const definition = indicatorId ? getIndicator(indicatorId) : null
  const study = definition?.kind === 'study' ? definition : null
  const inputs = definition?.inputs ?? []
  const hasInputs = inputs.length > 0
  const hasStyle = study != null && (study.plots.length > 0 || study.fills.length > 0 || study.levels.length > 0)
  const interaction = useEasyChartStores().chartInteraction
  // While the user picks a point on the chart the dialog steps aside, then comes back.
  const [picking, setPicking] = useState(false)
  const [tab, setTab] = useState<'inputs' | 'style'>('inputs')
  const [tabIndicatorId, setTabIndicatorId] = useState(indicatorId)
  if (indicatorId !== tabIndicatorId) {
    setTabIndicatorId(indicatorId)
    setTab(hasInputs ? 'inputs' : 'style')
  }

  useEffect(() => {
    if (!open || picking) return undefined
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose, picking])

  if (!open || !definition || !indicatorId || (!hasInputs && !hasStyle) || picking) return null

  function pickOnChart(pickable: IndicatorInput[]): void {
    const instanceId = indicatorId!
    setPicking(true)
    void interaction
      .getState()
      .pickPoint(pickPrompt(pickable))
      .then((point) => {
        setPicking(false)
        if (!point) return
        for (const [key, value] of Object.entries(pickedSettings(pickable, point))) setInput(instanceId, key, value)
      })
  }

  const showTabs = hasInputs && hasStyle
  const showInputs = hasInputs && (!showTabs || tab === 'inputs')
  const showStyle = hasStyle && (!showTabs || tab === 'style')

  function resetActive(): void {
    if (showInputs) resetInputs(indicatorId!)
    else resetStyles(indicatorId!)
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-3 sm:p-6"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="indicator-style-title"
        className="flex max-h-[calc(100vh-3rem)] w-full max-w-lg flex-col overflow-hidden rounded border border-zinc-700 bg-zinc-950 shadow-2xl shadow-black/50"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
          <h2 id="indicator-style-title" className="truncate text-sm font-semibold text-zinc-100">
            {definition.label}
          </h2>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={resetActive}
              className="inline-flex h-8 items-center rounded border border-zinc-700 px-2 text-xs text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
            >
              Reset
            </button>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-100"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
        {showTabs && (
          <div className="flex gap-1 border-b border-zinc-800 px-4 py-2" role="tablist" aria-label="Indicator settings">
            <button type="button" role="tab" aria-selected={tab === 'inputs'} onClick={() => setTab('inputs')} className={tabClass(tab === 'inputs')}>
              Inputs
            </button>
            <button type="button" role="tab" aria-selected={tab === 'style'} onClick={() => setTab('style')} className={tabClass(tab === 'style')}>
              Style
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {showInputs && (
            <InputsPanel
              inputs={inputs}
              values={mergeIndicatorSettings(definition, inputOverrides[indicatorId])}
              onChange={(key, value) => setInput(indicatorId, key, value)}
              onPick={pickOnChart}
            />
          )}
          {showStyle &&
            study?.plots.map((plot) => (
              <PlotRow key={plot.id} indicatorId={indicatorId} plot={plot} styles={styles} onPlot={setPlot} />
            ))}
          {showStyle &&
            study?.fills.map((fill) => (
              <FillRow key={fill.id} indicatorId={indicatorId} fill={fill} styles={styles} onFill={setFill} />
            ))}
          {showStyle &&
            study?.levels.map((level) => (
              <LevelRow key={level.id} indicatorId={indicatorId} level={level} styles={styles} onLevel={setLevel} />
            ))}
        </div>
      </div>
    </div>,
    document.body
  )
}

export function InputsPanel({
  inputs,
  values,
  onChange,
  onPick
}: {
  inputs: IndicatorInput[]
  values: Record<string, number | string | boolean>
  onChange: (key: string, value: number | string | boolean) => void
  /** Pick these inputs (a time and / or a price) on the chart. */
  onPick: (inputs: IndicatorInput[]) => void
}) {
  const timezone = useChartSettings((s) => s.timezone)
  const rows = indicatorInputRows(inputs)
  return (
    <div>
      {rows.map((row, index) => {
        const heading = row.group && row.group !== rows[index - 1]?.group ? row.group : null
        const pickable = row.inputs.filter(isPickableInput)
        const inline = row.inputs.length > 1
        return (
          <div key={row.inputs[0].key}>
            {heading ? (
              <h3 className="border-b border-zinc-800/80 bg-zinc-900/60 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                {heading}
              </h3>
            ) : null}
            <section
              className="flex items-end gap-2 border-b border-zinc-800/80 px-4 py-3"
              title={inline ? undefined : row.inputs[0].tooltip}
              data-testid={inline ? 'inline-row' : undefined}
            >
              <div className={inline ? 'flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2' : 'min-w-0 flex-1'}>
                {row.inputs.map((input) => (
                  <InputField
                    key={input.key}
                    input={input}
                    value={values[input.key]}
                    timezone={timezone}
                    inline={inline}
                    onChange={onChange}
                  />
                ))}
              </div>
              {pickable.length > 0 ? (
                <button
                  type="button"
                  aria-label={`Pick ${pickable.map((input) => input.label).join(' and ')} on the chart`}
                  title="Pick on the chart"
                  onClick={() => onPick(pickable)}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-zinc-700 text-zinc-400 hover:border-amber-500/70 hover:text-amber-300"
                >
                  <Crosshair className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
            </section>
          </div>
        )
      })}
    </div>
  )
}

/** One input: its label above the field, or before it in an inline row. */
function InputField({
  input,
  value,
  timezone,
  inline,
  onChange
}: {
  input: IndicatorInput
  value: number | string | boolean | undefined
  timezone: string
  inline: boolean
  onChange: (key: string, value: number | string | boolean) => void
}) {
  const set = (raw: unknown) => {
    const next = coerceIndicatorInput(input, raw)
    if (next !== undefined) onChange(input.key, next)
  }
  if (input.type === 'boolean') {
    return (
      <label className="flex items-center gap-2 text-xs text-zinc-200" title={inline ? input.tooltip : undefined}>
        <input type="checkbox" checked={value === true} onChange={(event) => onChange(input.key, event.target.checked)} />
        <span className="font-medium">{input.label}</span>
      </label>
    )
  }
  if (input.type === 'color') {
    const picker = (
      <ColorPickerPopup
        label={input.label}
        hideLabel={inline}
        value={typeof value === 'string' ? value : input.defaultValue}
        onChange={(color) => set(toHex8(parseColor(color)))}
      />
    )
    if (!inline) return picker
    return (
      <div className="flex min-w-0 flex-1 basis-32 items-center gap-2" title={input.tooltip}>
        {input.label ? <span className="shrink-0 text-[11px] text-zinc-400">{input.label}</span> : null}
        <div className="min-w-[5rem] flex-1">{picker}</div>
      </div>
    )
  }
  const control =
    input.type === 'select' ? (
      <select
        aria-label={input.label}
        value={typeof value === 'string' ? value : input.defaultValue}
        onChange={(event) => set(event.target.value)}
        className={selectClass}
      >
        {input.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    ) : input.type === 'text' ? (
      input.multiline ? (
        <textarea
          aria-label={input.label}
          rows={4}
          value={typeof value === 'string' ? value : input.defaultValue}
          onChange={(event) => set(event.target.value)}
          className={`${selectClass} h-auto py-1 font-mono`}
        />
      ) : (
        <input
          aria-label={input.label}
          type="text"
          value={typeof value === 'string' ? value : input.defaultValue}
          onChange={(event) => set(event.target.value)}
          className={selectClass}
        />
      )
    ) : input.type === 'time' ? (
      <TimeField label={input.label} value={typeof value === 'number' ? value : input.defaultValue} timezone={timezone} onChange={set} />
    ) : (
      <input
        aria-label={input.label}
        type="number"
        inputMode="decimal"
        min={input.min}
        max={input.max}
        step={input.step ?? (input.pick ? 'any' : undefined)}
        value={typeof value === 'number' ? value : input.defaultValue}
        onChange={(event) => {
          if (event.target.value.trim() === '') return
          set(event.target.value)
        }}
        className={selectClass}
      />
    )
  if (inline) {
    return (
      <label className={`flex min-w-0 flex-1 items-center gap-2 ${input.type === 'time' ? 'basis-72' : 'basis-32'}`} title={input.tooltip}>
        {input.label ? <span className="shrink-0 text-[11px] text-zinc-400">{input.label}</span> : null}
        <span className="min-w-0 flex-1">{control}</span>
      </label>
    )
  }
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[9px] font-medium uppercase tracking-[0.08em] text-zinc-500">{input.label}</span>
      {control}
    </label>
  )
}

/** A date and a time, in the chart time zone; the value is UNIX milliseconds. */
function TimeField({
  label,
  value,
  timezone,
  onChange
}: {
  label: string
  value: number
  timezone: string
  onChange: (ms: number) => void
}) {
  const parts = toSessionParts(Math.floor(value / 1000), timezone)
  const update = (date: string, time: string) => {
    const seconds = parseSessionParts(date, time, timezone)
    if (seconds != null) onChange(seconds * 1000)
  }
  return (
    <div className="flex items-center gap-1">
      <input
        aria-label={`${label} date`}
        type="date"
        value={parts.date}
        onChange={(event) => update(event.target.value, parts.time)}
        className={`${selectClass} min-w-[7.5rem]`}
      />
      <input
        aria-label={`${label} time`}
        type="time"
        value={parts.time}
        onChange={(event) => update(parts.date, event.target.value)}
        className={`${selectClass} min-w-[5rem]`}
      />
      <span className="shrink-0 text-[10px] text-zinc-500">{sessionUtcOffsetLabel(timezone, Math.floor(value / 1000))}</span>
    </div>
  )
}

function PlotRow({
  indicatorId,
  plot,
  styles,
  onPlot
}: {
  indicatorId: string
  plot: Omit<StudyPlot, 'data'>
  styles: IndicatorStyleState['byId']
  onPlot: (indicatorId: string, plotId: string, patch: Parameters<IndicatorStyleStateSetPlot>[2]) => void
}) {
  const merged = mergedPlotStyle(styles, indicatorId, plot)
  const visible = visibleOf(merged.style)
  return (
    <section className="border-b border-zinc-800/80 px-4 py-3">
      <label className="flex items-center gap-2 text-xs text-zinc-200">
        <input
          type="checkbox"
          checked={visible}
          onChange={(event) => onPlot(indicatorId, plot.id, { visible: event.target.checked })}
        />
        <span className="font-medium">{plot.title}</span>
      </label>
      {plot.kind === 'histogram' && merged.palette ? (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {PALETTE_ROWS.map((row) => (
            <ColorPickerPopup
              key={row.key}
              label={row.label}
              value={merged.palette?.[row.key] ?? '#787B86'}
              onChange={(next) =>
                onPlot(indicatorId, plot.id, { palette: { [row.key]: next } })
              }
            />
          ))}
        </div>
      ) : (
        <>
          <LineControls
            style={merged.style}
            onChange={(patch) => onPlot(indicatorId, plot.id, patch)}
          />
          {plot.downColor ? (
            <div className="mt-2 max-w-[8rem]">
              <ColorPickerPopup
                label="Down"
                value={merged.downColor ?? plot.downColor}
                onChange={(downColor) => onPlot(indicatorId, plot.id, { downColor })}
              />
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}

function FillRow({
  indicatorId,
  fill,
  styles,
  onFill
}: {
  indicatorId: string
  fill: StudyFill
  styles: IndicatorStyleState['byId']
  onFill: (indicatorId: string, fillId: string, patch: { visible?: boolean; color?: string }) => void
}) {
  const merged = mergedFillStyle(styles, indicatorId, fill)
  return (
    <section className="border-b border-zinc-800/80 px-4 py-3">
      <label className="flex items-center gap-2 text-xs text-zinc-200">
        <input
          type="checkbox"
          checked={visibleOf(merged)}
          onChange={(event) => onFill(indicatorId, fill.id, { visible: event.target.checked })}
        />
        <span className="font-medium">{fill.title}</span>
      </label>
      <div className="mt-2 max-w-[8rem]">
        <ColorPickerPopup
          label="Color"
          value={merged.color}
          onChange={(color) => onFill(indicatorId, fill.id, { color })}
        />
      </div>
    </section>
  )
}

function LevelRow({
  indicatorId,
  level,
  styles,
  onLevel
}: {
  indicatorId: string
  level: StudyLevel
  styles: IndicatorStyleState['byId']
  onLevel: (
    indicatorId: string,
    levelId: string,
    patch: { visible?: boolean; color?: string; lineWidth?: number; lineStyle?: DrawingLineStyle }
  ) => void
}) {
  const merged = mergedLevelStyle(styles, indicatorId, level)
  return (
    <section className="border-b border-zinc-800/80 px-4 py-3">
      <label className="flex items-center gap-2 text-xs text-zinc-200">
        <input
          type="checkbox"
          checked={visibleOf(merged)}
          onChange={(event) => onLevel(indicatorId, level.id, { visible: event.target.checked })}
        />
        <span className="font-medium">{level.title ?? level.value}</span>
      </label>
      <LineControls
        style={merged.style}
        onChange={(patch) => onLevel(indicatorId, level.id, patch)}
      />
    </section>
  )
}

type IndicatorStyleStateSetPlot = IndicatorStyleState['setPlot']

/** `#RRGGBBAA`, the form color inputs keep (the picker gives `rgba()` for translucent colors). */
function toHex8({ r, g, b, a }: Rgba): string {
  const byte = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')
  return `#${byte(r)}${byte(g)}${byte(b)}${byte(a * 255)}`.toUpperCase()
}
