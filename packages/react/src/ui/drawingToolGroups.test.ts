import { describe, expect, it } from 'vitest'
import { DRAW_TOOLS } from '@easy-candle/easychart-core/chart/drawingGeometry'
import { DRAWING_TOOL_GROUPS, drawingToolGroupOf, shownGroupTool } from './drawingToolGroups'

describe('drawing tool groups', () => {
  it('lists every drawing tool exactly once', () => {
    const grouped = DRAWING_TOOL_GROUPS.flatMap((group) => group.items.map((item) => item.tool))
    const tools = DRAW_TOOLS.filter((tool) => tool !== 'select')
    expect([...grouped].sort()).toEqual([...tools].sort())
  })

  it('finds a tool’s group, none for select', () => {
    expect(drawingToolGroupOf('fibchannel')?.id).toBe('fibonacci')
    expect(drawingToolGroupOf('hline')?.id).toBe('lines')
    expect(drawingToolGroupOf('select')).toBeNull()
  })

  it('shows the active tool, else the last pick, else the first tool', () => {
    const lines = DRAWING_TOOL_GROUPS.find((group) => group.id === 'lines')!
    expect(shownGroupTool(lines, 'vline', { lines: 'hline' }).tool).toBe('vline')
    expect(shownGroupTool(lines, 'select', { lines: 'hline' }).tool).toBe('hline')
    expect(shownGroupTool(lines, 'select', { lines: 'fib' }).tool).toBe('trendline')
    expect(shownGroupTool(lines, 'select', {}).tool).toBe('trendline')
  })
})
