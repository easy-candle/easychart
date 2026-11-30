import { useEffect } from 'react'
import { RotateCcw, X } from 'lucide-react'
import { useSessionIndicator } from '../index'

function toHhMm(value: string): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim())
  if (!match) return ''
  return `${match[1].padStart(2, '0')}:${match[2]}`
}

export default function SessionIndicatorSettings({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}): React.JSX.Element | null {
  const sessions = useSessionIndicator((s) => s.settings.sessions)
  const skipWeekends = useSessionIndicator((s) => s.settings.skipWeekends)
  const setSession = useSessionIndicator((s) => s.setSession)
  const setSkipWeekends = useSessionIndicator((s) => s.setSkipWeekends)
  const reset = useSessionIndicator((s) => s.reset)

  useEffect(() => {
    if (!open) return

    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-indicator-settings-title"
        className="flex max-h-[calc(100vh-3rem)] w-full max-w-xl flex-col overflow-hidden rounded border border-zinc-700 bg-zinc-950 shadow-2xl shadow-black/50"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
          <h2 id="session-indicator-settings-title" className="text-sm font-semibold text-amber-400">
            Trading sessions
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-8 items-center gap-1.5 rounded border border-zinc-700 px-2 text-xs text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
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

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3">
          {sessions.map((session) => (
            <div
              key={session.id}
              className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded border border-zinc-800 bg-zinc-900/40 px-2.5 py-2"
            >
              <label className="flex w-28 shrink-0 items-center gap-2 text-xs text-zinc-200">
                <input
                  type="checkbox"
                  checked={session.enabled}
                  aria-label={`${session.label} enabled`}
                  onChange={(event) => setSession(session.id, { enabled: event.target.checked })}
                  className="rounded border-zinc-600 bg-zinc-900 text-amber-400 focus:ring-amber-500/50"
                />
                <span className="truncate font-medium">{session.label}</span>
              </label>
              <span className="w-[8.5rem] shrink-0 truncate text-[11px] text-zinc-500">
                {session.timeZone}
              </span>
              <input
                type="time"
                step={60}
                value={toHhMm(session.start)}
                aria-label={`${session.label} start`}
                onChange={(event) => {
                  const start = toHhMm(event.target.value)
                  if (start) setSession(session.id, { start })
                }}
                className="h-7 w-[6.5rem] rounded border border-zinc-700 bg-zinc-900 px-1.5 text-xs text-zinc-200 outline-none focus:border-amber-500/60"
              />
              <input
                type="time"
                step={60}
                value={toHhMm(session.end)}
                aria-label={`${session.label} end`}
                onChange={(event) => {
                  const end = toHhMm(event.target.value)
                  if (end) setSession(session.id, { end })
                }}
                className="h-7 w-[6.5rem] rounded border border-zinc-700 bg-zinc-900 px-1.5 text-xs text-zinc-200 outline-none focus:border-amber-500/60"
              />
              <input
                type="color"
                value={session.color}
                aria-label={`${session.label} color`}
                onChange={(event) => setSession(session.id, { color: event.target.value })}
                className="h-7 w-8 shrink-0 cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
              />
            </div>
          ))}

          <label className="flex items-center gap-2 pt-1 text-[11px] text-zinc-400">
            <input
              type="checkbox"
              checked={skipWeekends}
              onChange={(event) => setSkipWeekends(event.target.checked)}
              className="rounded border-zinc-600 bg-zinc-900 text-amber-400 focus:ring-amber-500/50"
            />
            Skip weekends
          </label>
          <p className="text-[11px] leading-relaxed text-zinc-500">
            Times are that market&apos;s local clock, including summer and winter time. The chart
            draws them in the chart timezone.
          </p>
        </div>
      </div>
    </div>
  )
}
