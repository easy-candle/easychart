import { createStore, type StoreApi } from 'zustand/vanilla'
import {
  DEFAULT_TRADING_SESSION_SETTINGS,
  sanitizeTradingSessionSettings,
  type TradingSessionConfig,
  type TradingSessionId,
  type TradingSessionSettings
} from '@easy-candle/easychart-core/tradingSessions'
import { STORAGE_KEYS, type EasyChartStorage } from '../storage'

export type SessionPatch = Partial<Pick<TradingSessionConfig, 'enabled' | 'start' | 'end' | 'color'>>

export type SessionIndicatorState = {
  settings: TradingSessionSettings
  setSession: (id: TradingSessionId, patch: SessionPatch) => void
  setSkipWeekends: (value: boolean) => void
  reset: () => void
}

export type SessionIndicatorStore = StoreApi<SessionIndicatorState>

function loadSettings(storage: EasyChartStorage, key: string): TradingSessionSettings {
  const raw = storage.load(key)
  return raw == null ? DEFAULT_TRADING_SESSION_SETTINGS : sanitizeTradingSessionSettings(raw)
}

/** Trading-session indicator settings (which sessions, their hours and colors). */
export function createSessionIndicatorStore(
  storage: EasyChartStorage,
  key: string = STORAGE_KEYS.sessionIndicator
): SessionIndicatorStore {
  return createStore<SessionIndicatorState>((set, get) => {
    const commit = (settings: TradingSessionSettings): void => {
      const next = sanitizeTradingSessionSettings(settings)
      set({ settings: next })
      storage.save(key, next)
    }

    return {
      settings: loadSettings(storage, key),

      setSession: (id, patch) => {
        const current = get().settings
        commit({
          ...current,
          sessions: current.sessions.map((session) =>
            session.id === id ? { ...session, ...patch } : session
          )
        })
      },

      setSkipWeekends: (value) => {
        commit({ ...get().settings, skipWeekends: value })
      },

      reset: () => {
        commit(DEFAULT_TRADING_SESSION_SETTINGS)
      }
    }
  })
}
