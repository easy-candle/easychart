import { useCallback, useState } from 'react'
import { ChevronDown, LineChart } from 'lucide-react'
import type { IndicatorGate } from '@easy-candle/easychart-core/indicators'
import IndicatorLibraryDialog from './IndicatorLibraryDialog'
import Tooltip from './Tooltip'

export type IndicatorsDropdownProps = {
  /** Catalog entries the host does not allow show a lock instead of toggling. */
  isIndicatorAllowed?: IndicatorGate
  /** Called after the library closes when the user picks a locked indicator. */
  onLockedIndicator?: (catalogId: string, label: string) => void
}

/** Toolbar button that opens the indicator library. */
export default function IndicatorsDropdown({
  isIndicatorAllowed,
  onLockedIndicator
}: IndicatorsDropdownProps) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])

  return (
    <div className="flex items-center gap-1 border-l border-zinc-800 pl-2">
      <Tooltip text="Indicators" side="bottom">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Indicators"
          aria-haspopup="dialog"
          aria-expanded={open}
          className={`inline-flex h-8 items-center gap-0.5 rounded border px-1.5 transition-colors ${
            open
              ? 'border-amber-500/70 bg-amber-950/40 text-amber-300'
              : 'border-zinc-700 bg-zinc-900/80 text-zinc-300 hover:border-zinc-500 hover:text-zinc-100'
          }`}
        >
          <LineChart className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </button>
      </Tooltip>
      <IndicatorLibraryDialog
        open={open}
        onClose={close}
        isIndicatorAllowed={isIndicatorAllowed}
        onLockedIndicator={(catalogId, label) => {
          setOpen(false)
          onLockedIndicator?.(catalogId, label)
        }}
      />
    </div>
  )
}
