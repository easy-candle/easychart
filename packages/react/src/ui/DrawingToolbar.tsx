import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Magnet, MousePointer2, Settings2, Trash2 } from 'lucide-react'
import type { DrawingToolType } from '@easy-candle/easychart-core/chart/drawingGeometry'
import DrawingToolIcon from './DrawingToolIcon'
import IconButton from './IconButton'
import { useDrawings, useDrawingSettings } from '../index'
import { DRAWING_TOOL_GROUPS, shownGroupTool, type DrawingToolGroup } from './drawingToolGroups'

export type DrawingToolbarProps = {
  /** Disables every tool except the magnet toggle. */
  disabled?: boolean
}

const LAST_PICKED_KEY = 'easychart.drawingToolbar.lastPicked'

function readLastPicked(): Record<string, string> {
  try {
    const raw = globalThis.localStorage?.getItem(LAST_PICKED_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, string> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') out[key] = value
    }
    return out
  } catch {
    return {}
  }
}

function writeLastPicked(value: Record<string, string>): void {
  try {
    globalThis.localStorage?.setItem(LAST_PICKED_KEY, JSON.stringify(value))
  } catch {
    // Storage full or blocked: the toolbar just forgets.
  }
}

const Divider = (): React.JSX.Element => <div className="my-1 h-px w-7 bg-zinc-800" aria-hidden />

type GroupButtonProps = {
  group: DrawingToolGroup
  drawTool: string
  lastPicked: Record<string, string>
  disabled: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (group: DrawingToolGroup, tool: DrawingToolType) => void
}

/** Rail button for one category: shows its current tool; the corner arrow lists the rest. */
const GroupButton = memo(function GroupButton({
  group,
  drawTool,
  lastPicked,
  disabled,
  open,
  onOpenChange,
  onPick
}: GroupButtonProps) {
  const shown = shownGroupTool(group, drawTool, lastPicked)
  const active = group.items.some((item) => item.tool === drawTool)
  const hasMenu = group.items.length > 1
  const anchorRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  useEffect(() => {
    if (!open) return undefined
    const anchor = anchorRef.current
    if (!anchor) return undefined
    const rail = anchor.closest('[role="toolbar"]') ?? anchor
    const railRect = rail.getBoundingClientRect()
    const rect = anchor.getBoundingClientRect()
    setPos({ left: railRect.right + 4, top: rect.top })

    const close = (): void => onOpenChange(false)
    const onDown = (event: MouseEvent): void => {
      const target = event.target as Node | null
      if (target && (menuRef.current?.contains(target) || anchor.contains(target))) return
      close()
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
    }
  }, [open, onOpenChange])

  // Keep the flyout inside the window once its height is known.
  useEffect(() => {
    const menu = menuRef.current
    if (!open || !pos || !menu) return
    const overflow = menu.getBoundingClientRect().bottom - (window.innerHeight - 8)
    if (overflow > 0) setPos({ left: pos.left, top: Math.max(8, pos.top - overflow) })
  }, [open, pos])

  return (
    <div ref={anchorRef} className="group/tool relative flex w-full justify-center">
      <IconButton
        variant="ghost"
        tooltip={open ? undefined : shown.label}
        tooltipSide="right"
        active={active}
        disabled={disabled}
        onClick={() => onPick(group, shown.tool)}
      >
        <DrawingToolIcon svg={shown.icon} className="w-7 h-7" />
      </IconButton>
      {hasMenu && (
        <button
          type="button"
          aria-label={`${group.label} tools`}
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => onOpenChange(!open)}
          className={`absolute -right-1 bottom-0 flex h-4 w-3 items-end justify-end rounded-sm pb-0.5 pr-0.5 transition-opacity enabled:hover:bg-zinc-800 disabled:cursor-not-allowed ${
            open ? 'text-amber-300 opacity-100' : 'text-zinc-500 opacity-60 group-hover/tool:opacity-100'
          }`}
        >
          <svg viewBox="0 0 6 6" className="h-1.5 w-1.5" aria-hidden>
            <path d="M6 0V6H0Z" fill="currentColor" />
          </svg>
        </button>
      )}
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={group.label}
            style={{ left: pos.left, top: pos.top }}
            className="fixed z-[60] min-w-[220px] rounded-sm border border-zinc-600/50 bg-white py-1 shadow-lg shadow-black/10 dark:bg-zinc-800"
          >
            <div className="px-3 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              {group.label}
            </div>
            {group.items.map((item) => {
              const current = item.tool === drawTool
              return (
                <button
                  key={item.tool}
                  type="button"
                  role="menuitemradio"
                  aria-checked={current}
                  onClick={() => {
                    onPick(group, item.tool)
                    onOpenChange(false)
                  }}
                  className={`flex w-full items-center gap-3 px-3 py-1.5 text-left text-xs transition-colors hover:bg-zinc-700/40 ${
                    current ? 'text-amber-300' : 'text-zinc-200'
                  }`}
                >
                  <DrawingToolIcon svg={item.icon} className="w-6 h-6" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              )
            })}
          </div>,
          document.body
        )}
    </div>
  )
})

/** Vertical rail of drawing tools, grouped by category like TradingView's left toolbar. */
export default memo(function DrawingToolbar({ disabled = false }: DrawingToolbarProps) {
  const drawTool = useDrawings((s) => s.drawTool)
  const drawingsEmpty = useDrawings((s) => s.drawings.length === 0)
  const setDrawTool = useDrawings((s) => s.setDrawTool)
  const clearDrawings = useDrawings((s) => s.clearDrawings)
  const setDrawingDialogOpen = useDrawingSettings((s) => s.setDrawingDialogOpen)
  const magnetMode = useDrawingSettings((s) => s.magnetMode)
  const toggleMagnetMode = useDrawingSettings((s) => s.toggleMagnetMode)
  const [lastPicked, setLastPicked] = useState(readLastPicked)
  const [openGroup, setOpenGroup] = useState<string | null>(null)

  useEffect(() => {
    if (disabled) setOpenGroup(null)
  }, [disabled])

  const onPick = useCallback(
    (group: DrawingToolGroup, tool: DrawingToolType) => {
      setDrawTool(tool)
      setLastPicked((prev) => {
        if (prev[group.id] === tool) return prev
        const next = { ...prev, [group.id]: tool }
        writeLastPicked(next)
        return next
      })
    },
    [setDrawTool]
  )

  // One stable handler per group so the memoized buttons skip unrelated re-renders.
  const [openHandlers] = useState(() =>
    Object.fromEntries(
      DRAWING_TOOL_GROUPS.map((group) => [
        group.id,
        (open: boolean) =>
          setOpenGroup((current) => (open ? group.id : current === group.id ? null : current))
      ])
    )
  )

  return (
    <div
      role="toolbar"
      aria-label="Drawing tools"
      data-tour="drawing-toolbar"
      className="flex h-full w-[49px] rounded-sm shrink-0 flex-col items-center gap-0.5 border border-zinc-800 bg-zinc-900/60 px-1.5 py-2"
    >
      <IconButton
        variant="ghost"
        tooltip="Select / pan"
        tooltipSide="right"
        active={drawTool === 'select'}
        disabled={disabled}
        onClick={() => setDrawTool('select')}
      >
        <MousePointer2 className="w-6 h-6" strokeWidth={1.25} />
      </IconButton>
      <Divider />
      {DRAWING_TOOL_GROUPS.map((group) => (
        <GroupButton
          key={group.id}
          group={group}
          drawTool={drawTool}
          lastPicked={lastPicked}
          disabled={disabled}
          open={openGroup === group.id}
          onOpenChange={openHandlers[group.id]}
          onPick={onPick}
        />
      ))}
      <Divider />
      <IconButton
        variant="ghost"
        tooltip={magnetMode ? 'Magnet on' : 'Magnet'}
        tooltipSide="right"
        active={magnetMode}
        pressed={magnetMode}
        onClick={toggleMagnetMode}
      >
        <Magnet className="w-6 h-6" strokeWidth={1.25} />
      </IconButton>
      <IconButton
        variant="ghost"
        tooltip="Drawing settings"
        tooltipSide="right"
        disabled={disabled}
        onClick={() => setDrawingDialogOpen(true, 'toolbar')}
      >
        <Settings2 className="w-6 h-6" strokeWidth={1.25} />
      </IconButton>
      <Divider />
      <IconButton
        variant="ghost"
        tooltip="Clear drawings"
        tooltipSide="right"
        disabled={disabled || drawingsEmpty}
        onClick={clearDrawings}
        tone="danger"
      >
        <Trash2 className="w-6 h-6" strokeWidth={1.25} />
      </IconButton>
    </div>
  )
})
