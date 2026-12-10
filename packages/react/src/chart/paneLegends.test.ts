import { describe, expect, it } from 'vitest'
import { legendListsId, type LegendPane } from './paneLegends'

const paneOf = (id: string): number => ({ rsi: 1, 'pine:my-rsi::1': 2 })[id] ?? 0

describe('legendListsId', () => {
  it('lists every study without a legend pane context', () => {
    expect(legendListsId(null, 'rsi')).toBe(true)
    expect(legendListsId(null, 'ema')).toBe(true)
  })

  it('lists every study in the main legend when panes are not split', () => {
    const ctx: LegendPane = { pane: 0, split: false, paneOf }
    expect(legendListsId(ctx, 'rsi')).toBe(true)
    expect(legendListsId(ctx, 'ema')).toBe(true)
  })

  it('keeps price-pane studies in the main legend and moves oscillators to their pane', () => {
    const main: LegendPane = { pane: 0, split: true, paneOf }
    expect(legendListsId(main, 'ema')).toBe(true)
    expect(legendListsId(main, 'rsi')).toBe(false)
    expect(legendListsId(main, 'pine:my-rsi::1')).toBe(false)

    const second: LegendPane = { pane: 2, split: true, paneOf }
    expect(legendListsId(second, 'pine:my-rsi::1')).toBe(true)
    expect(legendListsId(second, 'rsi')).toBe(false)
    expect(legendListsId(second, 'ema')).toBe(false)
  })
})
