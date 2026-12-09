import type { DrawingToolType } from '@easy-candle/easychart-core/chart/drawingGeometry'
import {
  ANCHORED_VOLUME_PROFILE_ICON,
  FIB_CHANNEL_ICON,
  FIBONACCI_ICON,
  FIXED_VOLUME_PROFILE_ICON,
  HLINE_ICON,
  LONG_ICON,
  RECTANGLE_ICON,
  SHORT_ICON,
  TRENDLINE_ICON,
  VLINE_ICON
} from './drawingIcons'

export type DrawingToolItem = {
  tool: DrawingToolType
  label: string
  /** Inline SVG markup (see drawingIcons). */
  icon: string
}

export type DrawingToolGroup = {
  id: string
  label: string
  items: readonly DrawingToolItem[]
}

/** Toolbar categories, TradingView style: one rail button per group, its tools in a flyout. */
export const DRAWING_TOOL_GROUPS: readonly DrawingToolGroup[] = [
  {
    id: 'lines',
    label: 'Lines',
    items: [
      { tool: 'trendline', label: 'Trend line', icon: TRENDLINE_ICON },
      { tool: 'hline', label: 'Horizontal line', icon: HLINE_ICON },
      { tool: 'vline', label: 'Vertical line', icon: VLINE_ICON }
    ]
  },
  {
    id: 'fibonacci',
    label: 'Fibonacci',
    items: [
      { tool: 'fib', label: 'Fib retracement', icon: FIBONACCI_ICON },
      { tool: 'fibchannel', label: 'Fib channel', icon: FIB_CHANNEL_ICON }
    ]
  },
  {
    id: 'shapes',
    label: 'Shapes',
    items: [{ tool: 'rect', label: 'Rectangle', icon: RECTANGLE_ICON }]
  },
  {
    id: 'positions',
    label: 'Positions',
    items: [
      { tool: 'long', label: 'Long position', icon: LONG_ICON },
      { tool: 'short', label: 'Short position', icon: SHORT_ICON }
    ]
  },
  {
    id: 'volume',
    label: 'Volume profile',
    items: [
      { tool: 'vpfixed', label: 'Fixed range volume profile', icon: FIXED_VOLUME_PROFILE_ICON },
      { tool: 'vpanchored', label: 'Anchored volume profile', icon: ANCHORED_VOLUME_PROFILE_ICON }
    ]
  }
]

/** The group a tool belongs to, or null for Select. */
export function drawingToolGroupOf(tool: string): DrawingToolGroup | null {
  return DRAWING_TOOL_GROUPS.find((group) => group.items.some((item) => item.tool === tool)) ?? null
}

/**
 * Tool each group button shows: the active tool when it is in the group, else the last one
 * picked there, else the group's first tool. Unknown ids in `lastPicked` are ignored.
 */
export function shownGroupTool(
  group: DrawingToolGroup,
  activeTool: string,
  lastPicked: Readonly<Record<string, string>>
): DrawingToolItem {
  return (
    group.items.find((item) => item.tool === activeTool) ??
    group.items.find((item) => item.tool === lastPicked[group.id]) ??
    group.items[0]
  )
}
