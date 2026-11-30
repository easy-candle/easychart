import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { EasyChartProvider, useChartSettings, useDrawings } from './EasyChartProvider'
import { createEasyChartStores } from './state/createEasyChartStores'
import { memoryStorage, STORAGE_KEYS } from './storage'

function Probe() {
  const timezone = useChartSettings((s) => s.timezone)
  const count = useDrawings((s) => s.drawings.length)
  return (
    <span>
      {timezone}|{count}
    </span>
  )
}

describe('createEasyChartStores', () => {
  it('gives each chart its own state', () => {
    const a = createEasyChartStores()
    const b = createEasyChartStores()
    a.drawings.getState().addHorizontalLine(1)
    a.chartSettings.getState().setTimezone('America/New_York')
    expect(b.drawings.getState().drawings).toEqual([])
    expect(b.chartSettings.getState().timezone).not.toBe('America/New_York')
  })

  it('reuses stores the host passes in', () => {
    const shared = createEasyChartStores()
    const next = createEasyChartStores({ stores: { chartSettings: shared.chartSettings } })
    expect(next.chartSettings).toBe(shared.chartSettings)
    expect(next.drawings).not.toBe(shared.drawings)
  })

  it('separates charts with key overrides on one storage', () => {
    const storage = memoryStorage()
    const left = createEasyChartStores({ storage, keys: { chartSettings: 'left' } })
    left.chartSettings.getState().setTimezone('Europe/London')
    expect(storage.snapshot().left).toBeTruthy()
    expect(storage.snapshot()[STORAGE_KEYS.chartSettings]).toBeUndefined()
  })
})

describe('EasyChartProvider', () => {
  // Server rendering reads each store's initial state, so seed through storage.
  it('serves hooks from the given stores', () => {
    const storage = memoryStorage({ [STORAGE_KEYS.chartSettings]: { timezone: 'Asia/Tokyo' } })
    const html = renderToString(
      <EasyChartProvider stores={createEasyChartStores({ storage })}>
        <Probe />
      </EasyChartProvider>
    )
    expect(html).toContain('Asia/Tokyo')
  })

  it('creates its own stores from storage when none are given', () => {
    const storage = memoryStorage({ [STORAGE_KEYS.chartSettings]: { timezone: 'Europe/London' } })
    const html = renderToString(
      <EasyChartProvider storage={storage}>
        <Probe />
      </EasyChartProvider>
    )
    expect(html).toContain('Europe/London')
  })

  it('throws a clear error outside a provider', () => {
    expect(() => renderToString(<Probe />)).toThrow(/EasyChartProvider/)
  })
})
