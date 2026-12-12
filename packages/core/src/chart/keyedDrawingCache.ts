/** What one `sync` changed. */
export type KeyedSyncResult = {
  added: number
  updated: number
  removed: number
  /** Items found unchanged (the same object as before): nothing was prepared for them. */
  kept: number
}

export type KeyedEntry<T, P> = { item: T; prepared: P }

/**
 * Items keyed by `id`, each with work prepared from it (measured text, parsed points). A new list
 * is matched against the previous one by id: an item that is the same object as before keeps its
 * prepared work, a changed one is prepared again, and ids that are gone are dropped. So a host
 * that changes one item out of thousands pays for one.
 */
export class KeyedDrawingCache<T extends { id: string }, P> {
  private readonly _entries = new Map<string, KeyedEntry<T, P>>()
  private _order: KeyedEntry<T, P>[] = []
  private _orderDirty = false

  constructor(private readonly _prepare: (item: T, previous: P | undefined) => P) {}

  get size(): number {
    return this._entries.size
  }

  get(id: string): KeyedEntry<T, P> | undefined {
    return this._entries.get(id)
  }

  /** Entries in list order (a later item draws on top). */
  entries(): readonly KeyedEntry<T, P>[] {
    if (this._orderDirty) {
      this._order = [...this._entries.values()]
      this._orderDirty = false
    }
    return this._order
  }

  /**
   * Make the cache hold exactly `items`. With duplicate ids the last one wins and takes the
   * position of its last occurrence.
   */
  sync(items: readonly T[] | null | undefined): KeyedSyncResult {
    const list = items ?? []
    const result: KeyedSyncResult = { added: 0, updated: 0, removed: 0, kept: 0 }
    const latest = new Map<string, T>()
    for (const item of list) {
      if (latest.has(item.id)) latest.delete(item.id)
      latest.set(item.id, item)
    }
    for (const id of this._entries.keys()) {
      if (!latest.has(id)) result.removed += 1
    }
    const order: KeyedEntry<T, P>[] = []
    const next = new Map<string, KeyedEntry<T, P>>()
    for (const [id, item] of latest) {
      const previous = this._entries.get(id)
      let entry: KeyedEntry<T, P>
      if (previous && previous.item === item) {
        entry = previous
        result.kept += 1
      } else {
        entry = { item, prepared: this._prepare(item, previous?.prepared) }
        if (previous) result.updated += 1
        else result.added += 1
      }
      next.set(id, entry)
      order.push(entry)
    }
    this._entries.clear()
    for (const [id, entry] of next) this._entries.set(id, entry)
    this._order = order
    this._orderDirty = false
    return result
  }

  /** Add or replace one item; a new id goes on top. */
  upsert(item: T): 'added' | 'updated' | 'kept' {
    const previous = this._entries.get(item.id)
    if (previous && previous.item === item) return 'kept'
    const prepared = this._prepare(item, previous?.prepared)
    if (previous) {
      previous.item = item
      previous.prepared = prepared
      return 'updated'
    }
    this._entries.set(item.id, { item, prepared })
    this._orderDirty = true
    return 'added'
  }

  remove(id: string): boolean {
    const removed = this._entries.delete(id)
    if (removed) this._orderDirty = true
    return removed
  }

  clear(): void {
    this._entries.clear()
    this._order = []
    this._orderDirty = false
  }
}
