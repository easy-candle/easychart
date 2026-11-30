import type { Candle } from '@easy-candle/easychart-core'

/** Deterministic random walk so every reload shows the same chart. */
export function sampleCandles(count: number, intervalSeconds = 3600): Candle[] {
  let seed = 42
  const random = (): number => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
    return seed / 2_147_483_648
  }
  const start = Date.UTC(2026, 0, 5) / 1000
  const out: Candle[] = []
  let close = 1.1
  for (let i = 0; i < count; i += 1) {
    const open = close
    close = open + (random() - 0.5) * 0.004
    const high = Math.max(open, close) + random() * 0.0015
    const low = Math.min(open, close) - random() * 0.0015
    out.push({ time: start + i * intervalSeconds, open, high, low, close, volume: Math.round(random() * 1000) })
  }
  return out
}
