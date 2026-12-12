import { describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import type { StudyOverlay } from '@easy-candle/easychart-core/indicators/studyTypes'
import { StudyCursorContext, createCursorTimeStore, useStudyCursor, type StudyCursorValue } from './studyCursor'

describe('createCursorTimeStore', () => {
  it('notifies only when the time changes', () => {
    const store = createCursorTimeStore()
    const listener = vi.fn()
    const stop = store.subscribe(listener)
    store.set(10)
    store.set(10)
    store.set(null)
    expect(listener).toHaveBeenCalledTimes(2)
    expect(store.get()).toBeNull()
    stop()
    store.set(20)
    expect(listener).toHaveBeenCalledTimes(2)
  })
})

function Probe() {
  const cursor = useStudyCursor()
  return <span>{cursor ? `${cursor.time}:${cursor.hovering}:${cursor.overlays.length}` : 'none'}</span>
}

describe('useStudyCursor', () => {
  const overlay: StudyOverlay = { id: 's', type: 'study', pane: 'price', plots: [], fills: [], levels: [] }

  it('is null outside a chart', () => {
    expect(renderToString(<Probe />)).toContain('none')
  })

  it('gives the hovered bar, else the last bar', () => {
    const cursor = createCursorTimeStore()
    const value: StudyCursorValue = { overlays: [overlay], pricePrecision: 2, lastTime: 300, cursor }
    const render = () =>
      renderToString(
        <StudyCursorContext.Provider value={value}>
          <Probe />
        </StudyCursorContext.Provider>
      )
    expect(render()).toContain('300:false:1')
    cursor.set(120)
    expect(render()).toContain('120:true:1')
  })
})
