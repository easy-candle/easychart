import { describe, expect, it } from 'vitest'
import { KeyedDrawingCache } from './keyedDrawingCache'

type Item = { id: string; text: string }

function cache() {
  const prepared: string[] = []
  const store = new KeyedDrawingCache<Item, string>((item) => {
    prepared.push(item.id)
    return item.text.toUpperCase()
  })
  return { store, prepared }
}

describe('KeyedDrawingCache', () => {
  it('prepares new items once and keeps unchanged objects', () => {
    const { store, prepared } = cache()
    const a = { id: 'a', text: 'one' }
    const b = { id: 'b', text: 'two' }
    expect(store.sync([a, b])).toEqual({ added: 2, updated: 0, removed: 0, kept: 0 })
    expect(store.sync([a, b])).toEqual({ added: 0, updated: 0, removed: 0, kept: 2 })
    expect(prepared).toEqual(['a', 'b'])
  })

  it('prepares only the changed item of a large list', () => {
    const { store, prepared } = cache()
    const items = Array.from({ length: 1000 }, (_, index) => ({ id: `l${index}`, text: `t${index}` }))
    store.sync(items)
    prepared.length = 0
    const next = items.slice()
    next[500] = { id: 'l500', text: 'changed' }
    expect(store.sync(next)).toEqual({ added: 0, updated: 1, removed: 0, kept: 999 })
    expect(prepared).toEqual(['l500'])
    expect(store.get('l500')?.prepared).toBe('CHANGED')
  })

  it('drops ids that are gone and adds new ones', () => {
    const { store } = cache()
    const a = { id: 'a', text: 'one' }
    store.sync([a, { id: 'b', text: 'two' }])
    expect(store.sync([a, { id: 'c', text: 'three' }])).toEqual({ added: 1, updated: 0, removed: 1, kept: 1 })
    expect(store.entries().map((entry) => entry.item.id)).toEqual(['a', 'c'])
    expect(store.sync(undefined).removed).toBe(2)
    expect(store.size).toBe(0)
  })

  it('follows the order of the list and lets the last duplicate win', () => {
    const { store } = cache()
    const a = { id: 'a', text: 'one' }
    const b = { id: 'b', text: 'two' }
    store.sync([a, b])
    store.sync([b, a])
    expect(store.entries().map((entry) => entry.item.id)).toEqual(['b', 'a'])
    store.sync([a, b, { id: 'a', text: 'again' }])
    expect(store.entries().map((entry) => entry.prepared)).toEqual(['TWO', 'AGAIN'])
  })

  it('adds, updates and removes single items', () => {
    const { store, prepared } = cache()
    const a = { id: 'a', text: 'one' }
    expect(store.upsert(a)).toBe('added')
    expect(store.upsert(a)).toBe('kept')
    expect(store.upsert({ id: 'b', text: 'two' })).toBe('added')
    expect(store.upsert({ id: 'a', text: 'uno' })).toBe('updated')
    expect(store.entries().map((entry) => entry.prepared)).toEqual(['UNO', 'TWO'])
    expect(store.remove('a')).toBe(true)
    expect(store.remove('a')).toBe(false)
    expect(store.entries().map((entry) => entry.item.id)).toEqual(['b'])
    expect(prepared).toEqual(['a', 'b', 'a'])
  })

  it('hands the previous prepared value to an update', () => {
    const seen: (string | undefined)[] = []
    const store = new KeyedDrawingCache<Item, string>((item, previous) => {
      seen.push(previous)
      return item.text
    })
    store.sync([{ id: 'a', text: 'one' }])
    store.sync([{ id: 'a', text: 'two' }])
    expect(seen).toEqual([undefined, 'one'])
  })
})
