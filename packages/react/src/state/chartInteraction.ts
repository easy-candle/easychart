import { createStore, type StoreApi } from 'zustand/vanilla'
import { getIndicator } from '@easy-candle/easychart-core/indicators'
import type { IndicatorInput, IndicatorSettings } from '@easy-candle/easychart-core/indicators/studyTypes'
import type { IndicatorInputState } from './indicatorInputs'
import type { IndicatorsSlice } from './indicators'

/** A point the user clicked in the price pane: the bar time (UTC seconds) and the price. */
export type PickedPoint = { time: number; price: number }

export type PointPickRequest = {
  /** Grows with each request, so a chart can tell a new request from the one it handled. */
  id: number
  /** Shown on the chart while it waits for the click, e.g. `Click on the chart to set Entry`. */
  prompt: string
}

export type SettingsDialogRequest = {
  indicatorId: string
  /** The legend that shows the dialog; null until one claims it. */
  owner: string | null
}

/**
 * What the chart is waiting for from the user: an indicator settings dialog to show, a point to
 * pick on the chart. Charts that share stores share this too: any of them answers a pick.
 */
export type ChartInteractionState = {
  settingsDialog: SettingsDialogRequest | null
  /** Open the settings dialog of an instance; `owner` names the legend that shows it. */
  openSettings: (indicatorId: string, owner?: string) => void
  /** A legend takes an unclaimed dialog request; true when it is (now) that legend's. */
  claimSettings: (owner: string) => boolean
  closeSettings: () => void
  pick: PointPickRequest | null
  /**
   * Wait for a click in the price pane of a chart. Resolves with the point, or null when the user
   * cancels (Escape) or another pick replaces this one.
   */
  pickPoint: (prompt: string) => Promise<PickedPoint | null>
  /** Answer the current pick (a chart calls this): a point, or null to cancel. */
  finishPick: (point: PickedPoint | null) => void
}

export type ChartInteractionStore = StoreApi<ChartInteractionState>

export function createChartInteractionStore(): ChartInteractionStore {
  let nextId = 1
  let resolvePick: ((point: PickedPoint | null) => void) | null = null
  return createStore<ChartInteractionState>((set, get) => ({
    settingsDialog: null,
    openSettings: (indicatorId, owner) => set({ settingsDialog: { indicatorId, owner: owner ?? null } }),
    claimSettings: (owner) => {
      const request = get().settingsDialog
      if (!request) return false
      if (request.owner === owner) return true
      if (request.owner !== null) return false
      set({ settingsDialog: { ...request, owner } })
      return true
    },
    closeSettings: () => set({ settingsDialog: null }),
    pick: null,
    pickPoint: (prompt) => {
      const previous = resolvePick
      resolvePick = null
      previous?.(null)
      return new Promise<PickedPoint | null>((resolve) => {
        resolvePick = resolve
        set({ pick: { id: nextId++, prompt } })
      })
    },
    finishPick: (point) => {
      const resolve = resolvePick
      resolvePick = null
      if (get().pick) set({ pick: null })
      resolve?.(point)
    }
  }))
}

/** Inputs the user can pick on the chart: times and prices with `pick`. */
export function isPickableInput(input: IndicatorInput): boolean {
  return (input.type === 'time' || input.type === 'number') && input.pick === true
}

export type InputRow = {
  group: string | undefined
  inputs: IndicatorInput[]
}

/**
 * Inputs as settings-dialog rows: inputs with the same `inline` id in the same group share the
 * row of the first of them; the others have a row each. Rows keep the order of their first input.
 */
export function indicatorInputRows(inputs: readonly IndicatorInput[]): InputRow[] {
  const rows: InputRow[] = []
  const byInline = new Map<string, InputRow>()
  for (const input of inputs) {
    if (input.inline) {
      const key = `${input.group ?? ''}\u0000${input.inline}`
      const row = byInline.get(key)
      if (row) {
        row.inputs.push(input)
        continue
      }
      const next = { group: input.group, inputs: [input] }
      byInline.set(key, next)
      rows.push(next)
      continue
    }
    rows.push({ group: input.group, inputs: [input] })
  }
  return rows
}

/** The prompt for picking these inputs: `Click on the chart to set Entry time and Entry price`. */
export function pickPrompt(inputs: readonly IndicatorInput[]): string {
  const labels = inputs.map((input) => input.label)
  const text = labels.length > 1 ? `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}` : (labels[0] ?? '')
  return `Click on the chart to set ${text}`
}

/** Setting values from a picked point: a time input takes the bar time (ms), a number the price. */
export function pickedSettings(inputs: readonly IndicatorInput[], point: PickedPoint): IndicatorSettings {
  const out: IndicatorSettings = {}
  for (const input of inputs) {
    if (!isPickableInput(input)) continue
    if (input.type === 'time') out[input.key] = Math.round(point.time * 1000)
    else if (input.type === 'number') out[input.key] = point.price
  }
  return out
}

/**
 * The clicks `confirm` inputs ask for: pickable inputs with `confirm`, one click per inline row
 * (a time and a price on one row take one click).
 */
export function confirmPickSteps(inputs: readonly IndicatorInput[]): IndicatorInput[][] {
  return indicatorInputRows(inputs)
    .map((row) => row.inputs.filter((input) => input.confirm === true && isPickableInput(input)))
    .filter((step) => step.length > 0)
}

/** True when an indicator (catalog or instance id) has inputs with `confirm`. */
export function hasConfirmInputs(indicatorId: string): boolean {
  return (getIndicator(indicatorId)?.inputs ?? []).some((input) => input.confirm === true)
}

export type ConfirmStores = {
  interaction: ChartInteractionStore
  indicators: StoreApi<IndicatorsSlice>
  indicatorInputs: StoreApi<IndicatorInputState>
}

/**
 * Ask for the `confirm` inputs of an instance just added: pick each pickable one on the chart
 * (one click per inline row), then open the settings dialog when other inputs ask to be
 * confirmed. Cancelling a pick removes the instance. Resolves true when the instance stays.
 * Instances without `confirm` inputs resolve true at once.
 */
export async function confirmIndicatorInputs(stores: ConfirmStores, instanceId: string): Promise<boolean> {
  const inputs = getIndicator(instanceId)?.inputs ?? []
  for (const step of confirmPickSteps(inputs)) {
    const point = await stores.interaction.getState().pickPoint(pickPrompt(step))
    if (!stores.indicators.getState().activeIndicators.includes(instanceId)) return false
    if (!point) {
      const { activeIndicators, setActiveIndicators } = stores.indicators.getState()
      setActiveIndicators(activeIndicators.filter((id) => id !== instanceId))
      return false
    }
    const setValue = stores.indicatorInputs.getState().setValue
    for (const [key, value] of Object.entries(pickedSettings(step, point))) setValue(instanceId, key, value)
  }
  if (inputs.some((input) => input.confirm === true && !isPickableInput(input))) {
    stores.interaction.getState().openSettings(instanceId)
  }
  return true
}
