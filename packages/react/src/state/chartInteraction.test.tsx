import { afterEach, describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { setExternalIndicators } from '@easy-candle/easychart-core/indicators'
import type { IndicatorInput, StudyIndicatorDefinition } from '@easy-candle/easychart-core/indicators/studyTypes'
import {
  confirmIndicatorInputs,
  confirmPickSteps,
  createChartInteractionStore,
  hasConfirmInputs,
  indicatorInputRows,
  pickPrompt,
  pickedSettings
} from './chartInteraction'
import { createEasyChartStores } from './createEasyChartStores'
import { EasyChartProvider, useEasyChartStores } from '../EasyChartProvider'
import { pickedPointAt } from '../chart/pointPick'
import { InputsPanel } from '../ui/IndicatorStyleDialog'

const time = (key: string, extra: Partial<IndicatorInput> = {}): IndicatorInput =>
  ({ key, label: key, type: 'time', defaultValue: 0, pick: true, ...extra }) as IndicatorInput
const price = (key: string, extra: Partial<IndicatorInput> = {}): IndicatorInput =>
  ({ key, label: key, type: 'number', defaultValue: 0, pick: true, ...extra }) as IndicatorInput
const flag = (key: string, extra: Partial<IndicatorInput> = {}): IndicatorInput =>
  ({ key, label: key, type: 'boolean', defaultValue: false, ...extra }) as IndicatorInput

function study(id: string, inputs: IndicatorInput[]): StudyIndicatorDefinition {
  return {
    id,
    label: id,
    group: 'Test',
    color: '#fff',
    kind: 'study',
    pane: 'price',
    plots: [],
    fills: [],
    levels: [],
    inputs,
    external: true,
    compute: () => ({ id, type: 'study', pane: 'price', plots: [], fills: [], levels: [] })
  }
}

afterEach(() => setExternalIndicators([]))

describe('createChartInteractionStore', () => {
  it('resolves a pick with the point and clears it', async () => {
    const store = createChartInteractionStore()
    const pending = store.getState().pickPoint('Click')
    expect(store.getState().pick?.prompt).toBe('Click')
    store.getState().finishPick({ time: 60, price: 1.5 })
    await expect(pending).resolves.toEqual({ time: 60, price: 1.5 })
    expect(store.getState().pick).toBeNull()
  })

  it('cancels a pick that a new one replaces', async () => {
    const store = createChartInteractionStore()
    const first = store.getState().pickPoint('A')
    const firstId = store.getState().pick?.id
    const second = store.getState().pickPoint('B')
    await expect(first).resolves.toBeNull()
    expect(store.getState().pick?.id).not.toBe(firstId)
    store.getState().finishPick(null)
    await expect(second).resolves.toBeNull()
  })

  it('lets one legend claim a settings request', () => {
    const store = createChartInteractionStore()
    expect(store.getState().claimSettings('a')).toBe(false)
    store.getState().openSettings('rsi')
    expect(store.getState().claimSettings('a')).toBe(true)
    expect(store.getState().claimSettings('b')).toBe(false)
    expect(store.getState().settingsDialog).toEqual({ indicatorId: 'rsi', owner: 'a' })
    store.getState().openSettings('macd', 'b')
    expect(store.getState().claimSettings('a')).toBe(false)
    store.getState().closeSettings()
    expect(store.getState().settingsDialog).toBeNull()
  })

  it('is part of the stores and filled in by the provider when missing', () => {
    expect(createEasyChartStores().chartInteraction).toBeDefined()
    const { chartInteraction: _omit, ...given } = createEasyChartStores()
    let seen: unknown = null
    function Probe() {
      seen = useEasyChartStores().chartInteraction
      return null
    }
    renderToString(
      <EasyChartProvider stores={given}>
        <Probe />
      </EasyChartProvider>
    )
    expect(seen).not.toBeNull()
  })
})

describe('indicatorInputRows', () => {
  it('puts inputs with one inline id on the row of the first, per group', () => {
    const rows = indicatorInputRows([
      time('t', { inline: 'p' }),
      flag('x'),
      price('p', { inline: 'p' }),
      flag('g1', { group: 'G', inline: 'p' }),
      flag('g2', { group: 'G', inline: 'p' })
    ])
    expect(rows.map((row) => row.inputs.map((input) => input.key))).toEqual([['t', 'p'], ['x'], ['g1', 'g2']])
    expect(rows[2].group).toBe('G')
  })
})

describe('picking helpers', () => {
  it('words the prompt and maps the point to values', () => {
    expect(pickPrompt([time('Entry time'), price('Entry price')])).toBe('Click on the chart to set Entry time and Entry price')
    expect(pickPrompt([price('Level')])).toBe('Click on the chart to set Level')
    expect(pickedSettings([time('t'), price('p'), flag('f')], { time: 120, price: 2.25 })).toEqual({ t: 120_000, p: 2.25 })
  })

  it('asks one click per inline row of confirm inputs', () => {
    const steps = confirmPickSteps([
      time('t1', { confirm: true, inline: 'a' }),
      price('p1', { confirm: true, inline: 'a' }),
      time('t2', { confirm: true }),
      price('p3'),
      flag('f', { confirm: true })
    ])
    expect(steps.map((step) => step.map((input) => input.key))).toEqual([['t1', 'p1'], ['t2']])
  })

  it('snaps a click to a bar time, past the last bar too, and rounds the price', () => {
    const candles = [0, 60, 120].map((t) => ({ time: t, open: 1, high: 1, low: 1, close: 1 }))
    expect(pickedPointAt(1.4, 1.234567, candles, 60, 2)).toEqual({ time: 60, price: 1.23 })
    expect(pickedPointAt(4.2, 5, candles, 60, 2)).toEqual({ time: 240, price: 5 })
    expect(pickedPointAt(undefined, 5, candles, 60, 2)).toBeNull()
    expect(pickedPointAt(1, null, candles, 60, 2)).toBeNull()
  })
})

describe('confirmIndicatorInputs', () => {
  function setup(inputs: IndicatorInput[]) {
    setExternalIndicators([study('demo', inputs)])
    const stores = createEasyChartStores()
    stores.indicators.getState().toggleIndicator('demo')
    return {
      stores,
      deps: { interaction: stores.chartInteraction!, indicators: stores.indicators, indicatorInputs: stores.indicatorInputs }
    }
  }

  it('picks each step, then opens the dialog for other confirm inputs', async () => {
    const { stores, deps } = setup([
      time('t', { confirm: true, inline: 'a' }),
      price('p', { confirm: true, inline: 'a' }),
      flag('f', { confirm: true })
    ])
    expect(hasConfirmInputs('demo')).toBe(true)
    const done = confirmIndicatorInputs(deps, 'demo')
    await Promise.resolve()
    expect(stores.chartInteraction!.getState().pick?.prompt).toBe('Click on the chart to set t and p')
    stores.chartInteraction!.getState().finishPick({ time: 300, price: 9.5 })
    await expect(done).resolves.toBe(true)
    expect(stores.indicatorInputs.getState().byId.demo).toEqual({ t: 300_000, p: 9.5 })
    expect(stores.chartInteraction!.getState().settingsDialog?.indicatorId).toBe('demo')
  })

  it('removes the instance when a pick is cancelled', async () => {
    const { stores, deps } = setup([price('p', { confirm: true })])
    const done = confirmIndicatorInputs(deps, 'demo')
    await Promise.resolve()
    stores.chartInteraction!.getState().finishPick(null)
    await expect(done).resolves.toBe(false)
    expect(stores.indicators.getState().activeIndicators).toEqual([])
    expect(stores.chartInteraction!.getState().settingsDialog).toBeNull()
  })

  it('does nothing without confirm inputs', async () => {
    const { stores, deps } = setup([price('p')])
    expect(hasConfirmInputs('demo')).toBe(false)
    await expect(confirmIndicatorInputs(deps, 'demo')).resolves.toBe(true)
    expect(stores.chartInteraction!.getState().pick).toBeNull()
  })
})

describe('InputsPanel', () => {
  it('draws inline rows with labels before fields and a pick button', () => {
    const html = renderToString(
      <EasyChartProvider>
        <InputsPanel
          inputs={[time('Entry time', { inline: 'e' }), price('Entry price', { inline: 'e' }), flag('Show')]}
          values={{}}
          onChange={() => {}}
          onPick={() => {}}
        />
      </EasyChartProvider>
    )
    expect(html.match(/data-testid="inline-row"/g)?.length).toBe(1)
    expect(html).toContain('aria-label="Pick Entry time and Entry price on the chart"')
    expect(html).not.toContain('aria-label="Pick Show')
  })
})
