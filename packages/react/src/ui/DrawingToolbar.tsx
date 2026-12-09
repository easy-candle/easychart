import { memo } from 'react'
import { Magnet, MousePointer2, Settings2, Trash2 } from 'lucide-react'
import DrawingToolIcon from './DrawingToolIcon'
import IconButton from './IconButton'
import { useDrawings, useDrawingSettings } from '../index'
import {
  ANCHORED_VOLUME_PROFILE_ICON,
  FIB_CHANNEL_ICON,
  FIXED_VOLUME_PROFILE_ICON,
  FIBONACCI_ICON,
  HLINE_ICON,
  LONG_ICON,
  RECTANGLE_ICON,
  SHORT_ICON,
  TRENDLINE_ICON,
  VLINE_ICON
} from './drawingIcons'

export type DrawingToolbarProps = {
  /** Disables every tool except the magnet toggle. */
  disabled?: boolean
}

/** Vertical rail of drawing tools. */
export default memo(function DrawingToolbar({ disabled = false }: DrawingToolbarProps) {
  const drawTool = useDrawings((s) => s.drawTool)
  const drawingsEmpty = useDrawings((s) => s.drawings.length === 0)
  const setDrawTool = useDrawings((s) => s.setDrawTool)
  const clearDrawings = useDrawings((s) => s.clearDrawings)
  const setDrawingDialogOpen = useDrawingSettings((s) => s.setDrawingDialogOpen)
  const magnetMode = useDrawingSettings((s) => s.magnetMode)
  const toggleMagnetMode = useDrawingSettings((s) => s.toggleMagnetMode)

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
      <div className="my-1 h-px w-7 bg-zinc-800" aria-hidden />
      <IconButton
        variant="ghost"
        tooltip="Horizontal line"
        tooltipSide="right"
        active={drawTool === 'hline'}
        disabled={disabled}
        onClick={() => setDrawTool('hline')}
      >
        <DrawingToolIcon svg={HLINE_ICON} className="w-6 h-6" />
      </IconButton>
      <IconButton
        variant="ghost"
        tooltip="Vertical line"
        tooltipSide="right"
        active={drawTool === 'vline'}
        disabled={disabled}
        onClick={() => setDrawTool('vline')}
      >
        <DrawingToolIcon svg={VLINE_ICON} className="w-6 h-6" />
      </IconButton>
      <IconButton
        variant="ghost"
        tooltip="Trend line"
        tooltipSide="right"
        active={drawTool === 'trendline'}
        disabled={disabled}
        onClick={() => setDrawTool('trendline')}
      >
        <DrawingToolIcon svg={TRENDLINE_ICON} className="w-6 h-6" />
      </IconButton>
      <IconButton
        variant="ghost"
        tooltip="Fibonacci retracement"
        tooltipSide="right"
        active={drawTool === 'fib'}
        disabled={disabled}
        onClick={() => setDrawTool('fib')}
      >
        <DrawingToolIcon svg={FIBONACCI_ICON} className="w-6 h-6" />
      </IconButton>
      <IconButton
        variant="ghost"
        tooltip="Fibonacci channel"
        tooltipSide="right"
        active={drawTool === 'fibchannel'}
        disabled={disabled}
        onClick={() => setDrawTool('fibchannel')}
      >
        <DrawingToolIcon svg={FIB_CHANNEL_ICON} className="w-6 h-6" />
      </IconButton>
      <IconButton
        variant="ghost"
        tooltip="Rectangle"
        tooltipSide="right"
        active={drawTool === 'rect'}
        disabled={disabled}
        onClick={() => setDrawTool('rect')}
      >
        <DrawingToolIcon svg={RECTANGLE_ICON} className="w-6 h-6" />
      </IconButton>
      <div className="my-1 h-px w-7 bg-zinc-800" aria-hidden />
      <IconButton
        variant="ghost"
        tooltip="Long position"
        tooltipSide="right"
        active={drawTool === 'long'}
        disabled={disabled}
        onClick={() => setDrawTool('long')}
      >
        <DrawingToolIcon svg={LONG_ICON} className="w-6 h-6" />
      </IconButton>
      <IconButton
        variant="ghost"
        tooltip="Short position"
        tooltipSide="right"
        active={drawTool === 'short'}
        disabled={disabled}
        onClick={() => setDrawTool('short')}
      >
        <DrawingToolIcon svg={SHORT_ICON} className="w-6 h-6" />
      </IconButton>
      <div className="my-1 h-px w-7 bg-zinc-800" aria-hidden />
      <IconButton
        variant="ghost"
        tooltip="Fixed range volume profile"
        tooltipSide="right"
        active={drawTool === 'vpfixed'}
        disabled={disabled}
        onClick={() => setDrawTool('vpfixed')}
      >
        <DrawingToolIcon svg={FIXED_VOLUME_PROFILE_ICON} className="w-6 h-6" />
      </IconButton>
      <IconButton
        variant="ghost"
        tooltip="Anchored volume profile"
        tooltipSide="right"
        active={drawTool === 'vpanchored'}
        disabled={disabled}
        onClick={() => setDrawTool('vpanchored')}
      >
        <DrawingToolIcon svg={ANCHORED_VOLUME_PROFILE_ICON} className="w-6 h-6" />
      </IconButton>
      <div className="my-1 h-px w-7 bg-zinc-800" aria-hidden />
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
      <div className="my-1 h-px w-7 bg-zinc-800" aria-hidden />
      <IconButton
        variant="ghost"
        tooltip="Drawing settings"
        tooltipSide="right"
        disabled={disabled}
        onClick={() => setDrawingDialogOpen(true, 'toolbar')}
      >
        <Settings2 className="w-6 h-6" strokeWidth={1.25} />
      </IconButton>
      <div className="my-1 h-px w-7 bg-zinc-800" aria-hidden />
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
    </div>
  )
})
