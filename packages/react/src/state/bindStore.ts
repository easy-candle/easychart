import { useStore, type StoreApi } from 'zustand'

/** A vanilla store that is also a React hook, like the result of zustand `create`. */
export type BoundStore<T> = StoreApi<T> & {
  (): T
  <U>(selector: (state: T) => U): U
}

/** Hosts that keep one global chart (a desktop app) can keep `useXStore(selector)` call sites. */
export function bindStore<T>(api: StoreApi<T>): BoundStore<T> {
  const hook = (<U>(selector?: (state: T) => U) =>
    useStore(api, selector ?? ((state: T) => state as unknown as U))) as BoundStore<T>
  return Object.assign(hook, api)
}
