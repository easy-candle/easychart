import { useCallback, useMemo, useState } from 'react'
import { Plus, Settings, X } from 'lucide-react'
import IndicatorStyleDialog from './IndicatorStyleDialog'
import SessionIndicatorSettings from './SessionIndicatorSettings'
import { catalogIdOf, getIndicator, migrateActiveIndicatorIds, nextInstanceId } from '@easy-candle/easychart-core/indicators'
import { sessionsActiveAt } from '@easy-candle/easychart-core/tradingSessions'
import {
  commitIndicatorMigration,
  removeIndicator,
  useChartSettings,
  useEasyChartStores,
  useIndicators,
  useSessionIndicator
} from '../index'

export type ActiveIndicatorsLegendProps = {
  /** Bar time (UTC seconds) the session readout describes, usually the last or replay bar. */
  playheadTime: number | null
}

export default function ActiveIndicatorsLegend({ playheadTime }: ActiveIndicatorsLegendProps) {
  const stores = useEasyChartStores()
  const activeIndicators = useIndicators((s) => s.activeIndicators)
  const toggleIndicator = useIndicators((s) => s.toggleIndicator)
  const sessionSettings = useSessionIndicator((s) => s.settings)
  const chartTimeZone = useChartSettings((s) => s.timezone)
  const [sessionSettingsOpen, setSessionSettingsOpen] = useState(false)
  const [styleId, setStyleId] = useState<string | null>(null)
  const closeSessionSettings = useCallback(() => setSessionSettingsOpen(false), [])
  const closeStyle = useCallback(() => setStyleId(null), [])
  const listedIds = useMemo(() => migrateActiveIndicatorIds(activeIndicators).ids, [activeIndicators])

  const rows = listedIds.flatMap((instanceId) => {
    const definition = getIndicator(instanceId)
    return definition ? [{ instanceId, definition }] : []
  })

  if (rows.length === 0) return null

  const openSessions =
    rows.some((row) => row.definition.id === 'sessions') &&
    typeof playheadTime === 'number' &&
    Number.isFinite(playheadTime)
      ? sessionsActiveAt(playheadTime, sessionSettings, chartTimeZone)
      : []

  function addAnother(catalogId: string): void {
    commitIndicatorMigration(stores.indicators, stores.indicatorInputs)
    const current = stores.indicators.getState().activeIndicators
    toggleIndicator(nextInstanceId(catalogId, current))
  }

  return (
    <div className="flex flex-col items-start gap-0.5">
      {rows.map(({ instanceId, definition }) => {
        const hasInputs = (definition.inputs?.length ?? 0) > 0
        const configurable = definition.kind === 'study' || hasInputs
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
                setStyleId(instanceId)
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
      <IndicatorStyleDialog indicatorId={styleId} open={styleId != null} onClose={closeStyle} />
    </div>
  )
}
