import type { ReactElement, ReactNode } from 'react'
import {
  VOLUME_PROFILE_ROWS_MAX,
  VOLUME_PROFILE_TICKS_MAX,
  type VolumeProfileSettings
} from '@easy-candle/easychart-core/chart/volumeProfile'
import { ColorPickerPopup } from './OpacityColorField'

const FIELD =
  'h-6 w-full rounded border border-zinc-700 bg-zinc-900 px-1.5 text-xs text-zinc-200 focus:border-amber-500/70 focus:outline-none'

function Field({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <label className="flex min-w-[6rem] flex-1 flex-col gap-0.5">
      <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-zinc-500">{label}</span>
      {children}
    </label>
  )
}

function NumberInput({
  label,
  value,
  min,
  max,
  onChange
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}): ReactElement {
  return (
    <Field label={label}>
      <input
        type="number"
        min={min}
        max={max}
        step={1}
        value={String(value)}
        aria-label={label}
        onChange={(event) => {
          const next = event.target.valueAsNumber
          if (Number.isFinite(next)) onChange(next)
        }}
        className={FIELD}
      />
    </Field>
  )
}

function Toggle({
  label,
  checked,
  onChange
}: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}): ReactElement {
  return (
    <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-3.5 w-3.5 accent-amber-500"
      />
      {label}
    </label>
  )
}

/** Inputs of a volume profile: rows, volume mode, value area, layout and colors. */
export function VolumeProfileSettingsEditor({
  settings,
  onChange
}: {
  settings: VolumeProfileSettings
  onChange: (patch: Partial<VolumeProfileSettings>) => void
}): ReactElement {
  const byRows = settings.rowsLayout === 'rows'
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Rows layout">
          <select
            value={settings.rowsLayout}
            aria-label="Rows layout"
            onChange={(event) =>
              onChange({
                rowsLayout: event.target.value === 'ticks' ? 'ticks' : 'rows',
                rowSize: event.target.value === 'ticks' ? 1 : 24
              })
            }
            className={FIELD}
          >
            <option value="rows">Number of rows</option>
            <option value="ticks">Ticks per row</option>
          </select>
        </Field>
        <NumberInput
          label={byRows ? 'Row count' : 'Ticks per row'}
          value={settings.rowSize}
          min={1}
          max={byRows ? VOLUME_PROFILE_ROWS_MAX : VOLUME_PROFILE_TICKS_MAX}
          onChange={(rowSize) => onChange({ rowSize })}
        />
        <Field label="Volume">
          <select
            value={settings.volumeMode}
            aria-label="Volume"
            onChange={(event) =>
              onChange({ volumeMode: event.target.value as VolumeProfileSettings['volumeMode'] })
            }
            className={FIELD}
          >
            <option value="updown">Up/Down</option>
            <option value="total">Total</option>
            <option value="delta">Delta</option>
          </select>
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <NumberInput
          label="Value area %"
          value={settings.valueAreaPct}
          min={1}
          max={100}
          onChange={(valueAreaPct) => onChange({ valueAreaPct })}
        />
        <NumberInput
          label="Width %"
          value={settings.widthPct}
          min={5}
          max={100}
          onChange={(widthPct) => onChange({ widthPct })}
        />
        <Field label="Placement">
          <select
            value={settings.placement}
            aria-label="Placement"
            onChange={(event) => onChange({ placement: event.target.value === 'right' ? 'right' : 'left' })}
            className={FIELD}
          >
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </Field>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        <Toggle label="Histogram" checked={settings.showHistogram} onChange={(showHistogram) => onChange({ showHistogram })} />
        <Toggle label="POC" checked={settings.showPoc} onChange={(showPoc) => onChange({ showPoc })} />
        <Toggle label="Extend POC" checked={settings.extendPoc} onChange={(extendPoc) => onChange({ extendPoc })} />
        <Toggle
          label="VAH / VAL"
          checked={settings.showValueArea}
          onChange={(showValueArea) => onChange({ showValueArea })}
        />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <ColorPickerPopup label="Up" value={settings.upColor} onChange={(upColor) => onChange({ upColor })} />
        <ColorPickerPopup label="Down" value={settings.downColor} onChange={(downColor) => onChange({ downColor })} />
        <ColorPickerPopup
          label="VA up"
          value={settings.valueAreaUpColor}
          onChange={(valueAreaUpColor) => onChange({ valueAreaUpColor })}
        />
        <ColorPickerPopup
          label="VA down"
          value={settings.valueAreaDownColor}
          onChange={(valueAreaDownColor) => onChange({ valueAreaDownColor })}
        />
        <ColorPickerPopup
          label="VAH / VAL"
          value={settings.valueAreaLineColor}
          onChange={(valueAreaLineColor) => onChange({ valueAreaLineColor })}
        />
      </div>
    </div>
  )
}
