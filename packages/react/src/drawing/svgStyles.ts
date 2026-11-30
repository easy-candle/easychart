import type { CSSProperties } from 'react'

export const UI_FONT_STACK = 'Inter, ui-sans-serif, system-ui, sans-serif'

export const PASSIVE: CSSProperties = { pointerEvents: 'none' }

export const PASSIVE_TEXT: CSSProperties = { pointerEvents: 'none', userSelect: 'none' }

/** `cursor` accepts either a CSS cursor (`move`) or the legacy `cursor-move` form. */
export function interactive(cursor: string): CSSProperties {
  return { pointerEvents: 'auto', cursor: cursor.replace(/^cursor-/, '') }
}
