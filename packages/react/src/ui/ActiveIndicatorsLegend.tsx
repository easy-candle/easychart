import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { Plus, Settings, X } from 'lucide-react'
import IndicatorStyleDialog from './IndicatorStyleDialog'
import SessionIndicatorSettings from './SessionIndicatorSettings'
import { catalogIdOf, getIndicator, migrateActiveIndicatorIds, nextInstanceId } from '@easy-candle/easychart-core/indicators'
import { sessionsActiveAt } from '@easy-candle/easychart-core/tradingSessions'
import { studyValuesAt, type StudyValueRow } from '@easy-candle/easychart-core/indicators/studyValues'
import { useStudyCursor } from '../chart/studyCursor'
import {
  commitIndicatorMigration,
  confirmIndicatorInputs,
  legendListsId,
  removeIndicator,
  useLegendPane,
  useChartInteraction,
  useChartSettings,
  useEasyChartStores,
  useExternalIndicators,
  useIndicators,
  useSessionIndicator
} from '../index'

/** A short note the host shows after an indicator's name, such as an error or a lock. */
export type IndicatorStatus = {
  text: string
  tone: 'error' | 'info'
  /** Longer text for the tooltip. */
  detail?: string
}

export type ActiveIndicatorsLegendProps = {
  /** Bar time (UTC seconds) the session readout describes, usually the last or replay bar. */
  playheadTime: number | null
  /** Notes by instance id. */
  statusByInstance?: Readonly<Record<string, IndicatorStatus>>
  /**
   * After each study's name, its plot values on the bar under the crosshair (else the last bar),
   * as plots without `legendValue: false` give them. Inside an `EasyChart` only.
   */
  showValues?: boolean
}

/** A study's values at the cursor: its own overlay and those that name it in `legendOf`. */
function LegendValues({ instanceId }: { instanceId: string }) {
  const cursor = useStudyCursor()
  if (!cursor || cursor.time == null) return null
  const time = cursor.time
  const rows: StudyValueRow[] = []
  for (const overlay of cursor.overlays) {
    if (overlay.id !== instanceId && overlay.legendOf !== instanceId) continue
    rows.push(...studyValuesAt(overlay, time, 'legend', cursor.pricePrecision))
  }
  if (rows.length === 0) return null
  return (
    <span className="ml-1.5 tabular-nums" data-testid="legend-values">
      {rows.map((row, index) => (
        <span key={`${row.id}:${row.label ?? ''}:${index}`} className="ml-1" title={row.title || undefined}>
          {row.label ? <span className="text-zinc-500">{row.label} </span> : null}
          <span style={{ color: row.color }}>{row.text}</span>
        </span>
      ))}
    </span>
  )
}

export default function ActiveIndicatorsLegend({ playheadTime, statusByInstance, showValues = false }: ActiveIndicatorsLegendProps) {
  const stores = useEasyChartStores()
  const activeIndicators = useIndicators((s) => s.activeIndicators)
  // Re-render when the host's catalog entries change.
  useExternalIndicators()
  const toggleIndicator = useIndicators((s) => s.toggleIndicator)
  const sessionSettings = useSessionIndicator((s) => s.settings)
  const chartTimeZone = useChartSettings((s) => s.timezone)
  const [sessionSettingsOpen, setSessionSettingsOpen] = useState(false)
  const closeSessionSettings = useCallback(() => setSessionSettingsOpen(false), [])
  const listedIds = useMemo(() => migrateActiveIndicatorIds(activeIndicators).ids, [activeIndicators])
  // Inside an EasyChart that also renders this as `paneLegend`, each pane lists its own studies.
  const legendPane = useLegendPane()
  // The settings dialog: this legend shows it when its gear opened it, and a main legend (not a
  // pane legend) claims one opened from elsewhere (`openSettings`, `confirmIndicatorInputs`).
  const owner = useId()
  const settingsDialog = useChartInteraction((s) => s.settingsDialog)
  const isMainLegend = legendPane == null || legendPane.pane === 0
  useEffect(() => {
    if (settingsDialog && settingsDialog.owner === null && isMainLegend) stores.chartInteraction.getState().claimSettings(owner)
  }, [settingsDialog, isMainLegend, owner, stores.chartInteraction])
  const styleId = settingsDialog && settingsDialog.owner === owner ? settingsDialog.indicatorId : null
  const closeStyle = useCallback(() => stores.chartInteraction.getState().closeSettings(), [stores.chartInteraction])
  const dialog = <IndicatorStyleDialog indicatorId={styleId} open={styleId != null} onClose={closeStyle} />

  const rows = listedIds.flatMap((instanceId) => {
    if (!legendListsId(legendPane, instanceId)) return []
    const definition = getIndicator(instanceId)
    return definition ? [{ instanceId, definition }] : []
  })

  if (rows.length === 0) return dialog

  const openSessions =
    rows.some((row) => row.definition.id === 'sessions') &&
    typeof playheadTime === 'number' &&
    Number.isFinite(playheadTime)
      ? sessionsActiveAt(playheadTime, sessionSettings, chartTimeZone)
      : []

  function addAnother(catalogId: string): void {
    commitIndicatorMigration(stores.indicators, stores.indicatorInputs)
    const current = stores.indicators.getState().activeIndicators
    const id = nextInstanceId(catalogId, current)
    toggleIndicator(id)
    void confirmIndicatorInputs({ interaction: stores.chartInteraction, indicators: stores.indicators, indicatorInputs: stores.indicatorInputs }, id)
  }

  return (
    <div className="flex flex-col items-start gap-0.5">
      {rows.map(({ instanceId, definition }) => {
        const hasInputs = (definition.inputs?.length ?? 0) > 0
        const configurable = definition.kind === 'study' || hasInputs
        const status = statusByInstance?.[instanceId]
        return (
        <div
          key={instanceId}
          className="pointer-events-auto flex items-center gap-1 rounded border border-zinc-800/80 bg-zinc-950/80 px-1.5 py-0.5 text-[11px] font-medium backdrop-blur-sm"
        >
          <span className="leading-4">
            <span style={{ color: definition.color }}>{definition.label}</span>
            {definition.id === 'sessions'
              ? openSessions.map((session) => (
                  <span key={session.id}>
                    <span className="text-zinc-500" aria-hidden>
                      {' · '}
                    </span>
                    <span style={{ color: session.color }}>
                      {session.label} {session.windowLabel}
                    </span>
                  </span>
                ))
              : null}
            {showValues && definition.kind === 'study' ? <LegendValues instanceId={instanceId} /> : null}
            {status ? (
              <span
                title={status.detail ?? status.text}
                className={status.tone === 'error' ? 'ml-1 text-red-400' : 'ml-1 text-amber-400'}
              >
                {status.text}
              </span>
            ) : null}
          </span>
          {hasInputs && definition.kind === 'study' && (
            <button
              type="button"
              aria-label={`Add another ${definition.label}`}
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                addAnother(catalogIdOf(instanceId))
              }}
              className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            >
              <Plus className="h-3 w-3" aria-hidden />
            </button>
          )}
          {configurable && (
            <button
              type="button"
              aria-label={`${definition.label} settings`}
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                stores.chartInteraction.getState().openSettings(instanceId, owner)
              }}
              className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            >
              <Settings className="h-3 w-3" aria-hidden />
            </button>
          )}
          {definition.id === 'sessions' && (
            <button
              type="button"
              aria-label="Trading session settings"
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                setSessionSettingsOpen(true)
              }}
              className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            >
              <Settings className="h-3 w-3" aria-hidden />
            </button>
          )}
          <button
            type="button"
            aria-label={`Remove ${definition.label}`}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              removeIndicator(stores.indicators, stores.indicatorInputs, instanceId)
            }}
            className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X className="h-3 w-3" aria-hidden />
          </button>
        </div>
        )
      })}
      <SessionIndicatorSettings open={sessionSettingsOpen} onClose={closeSessionSettings} />
      {dialog}
    </div>
  )
}
