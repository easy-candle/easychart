import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Lock, X } from 'lucide-react'
import {
  catalogIndicators,
  catalogIdOf,
  migrateActiveIndicatorIds,
  type IndicatorGate
} from '@easy-candle/easychart-core/indicators'
import {
  confirmIndicatorInputs,
  hasConfirmInputs,
  toggleCatalogIndicator,
  useEasyChartStores,
  useExternalIndicators,
  useIndicators
} from '../index'

export type IndicatorLibraryDialogProps = {
  open: boolean
  onClose: () => void
  /** Catalog entries the host does not allow show a lock instead of toggling. */
  isIndicatorAllowed?: IndicatorGate
  onLockedIndicator?: (catalogId: string, label: string) => void
}

export default function IndicatorLibraryDialog({
  open,
  onClose,
  isIndicatorAllowed,
  onLockedIndicator
}: IndicatorLibraryDialogProps) {
  const stores = useEasyChartStores()
  const activeIndicators = useIndicators((s) => s.activeIndicators)
  const listedIds = useMemo(() => migrateActiveIndicatorIds(activeIndicators).ids, [activeIndicators])
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('All')
  const searchRef = useRef<HTMLInputElement>(null)

  const external = useExternalIndicators()
  const catalog = useMemo(() => catalogIndicators(), [external])
  const groups = ['All']
  for (const indicator of catalog) {
    if (!groups.includes(indicator.group)) groups.push(indicator.group)
  }

  const needle = query.trim().toLowerCase()
  const rows = catalog.filter((indicator) => {
    if (group !== 'All' && indicator.group !== group) return false
    if (!needle) return true
    return indicator.label.toLowerCase().includes(needle)
  })

  useEffect(() => {
    if (!open) return undefined
    setQuery('')
    setGroup('All')
    const frame = requestAnimationFrame(() => searchRef.current?.focus())
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="indicator-library-title"
        className="flex h-[min(32rem,80vh)] w-full max-w-3xl flex-col overflow-hidden rounded border border-zinc-700 bg-zinc-950 shadow-2xl shadow-black/50"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
          <h2 id="indicator-library-title" className="text-sm font-semibold text-zinc-100">
            Indicators
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-100"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="border-b border-zinc-800 px-4 py-3">
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            aria-label="Search indicators"
            className="h-8 w-full rounded border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/70 focus:outline-none"
          />
        </div>
        <div className="flex min-h-0 flex-1">
          <nav className="w-40 shrink-0 overflow-y-auto border-r border-zinc-800 py-1" aria-label="Indicator groups">
            {groups.map((name) => {
              const selected = name === group
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setGroup(name)}
                  className={`block w-full px-3 py-2 text-left text-xs ${
                    selected
                      ? 'bg-zinc-800 text-amber-300'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                  }`}
                >
                  {name}
                </button>
              )
            })}
          </nav>
          <div className="min-w-0 flex-1 overflow-y-auto">
            {rows.length === 0 ? (
              <p className="px-3 py-6 text-xs text-zinc-500">No matching indicators.</p>
            ) : (
              rows.map((indicator) => {
                const active = listedIds.some((id) => catalogIdOf(id) === indicator.id)
                const gated = isIndicatorAllowed ? !isIndicatorAllowed(indicator.id, indicator.id) : false
                return (
                  <button
                    key={indicator.id}
                    type="button"
                    role="checkbox"
                    aria-checked={active}
                    onClick={() => {
                      if (gated) {
                        onLockedIndicator?.(indicator.id, indicator.label)
                        return
                      }
                      toggleCatalogIndicator(stores.indicators, stores.indicatorInputs, indicator.id)
                      if (!active && hasConfirmInputs(indicator.id)) {
                        // Ask for the confirm inputs on the chart, which this dialog would cover.
                        onClose()
                        void confirmIndicatorInputs(
                          { interaction: stores.chartInteraction, indicators: stores.indicators, indicatorInputs: stores.indicatorInputs },
                          indicator.id
                        )
                      }
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100"
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">{indicator.label}</span>
                    {gated ? (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden />
                    ) : (
                      active && <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden />
                    )}
                  </button>
                )
              })
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
