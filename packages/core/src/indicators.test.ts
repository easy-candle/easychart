import { describe, expect, it } from "vitest";
import {
  allowedIndicatorIds,
  buildOverlays,
  computeEma,
  computeSma,
  getIndicator,
} from './indicators';

/** @param {number[]} closes */
function candlesFromCloses(closes) {
  return closes.map((close, i) => ({
    time: 1_700_000_000 + i * 60,
    open: close,
    high: close,
    low: close,
    close,
  }));
}

describe("computeSma", () => {
  it("returns empty when fewer candles than period", () => {
    expect(computeSma(candlesFromCloses([1, 2, 3]), { period: 5 })).toEqual([]);
  });

  it("computes period-3 SMA", () => {
    const data = computeSma(candlesFromCloses([1, 2, 3, 4, 5]), { period: 3 });
    expect(data).toHaveLength(3);
    expect(data[0].value).toBeCloseTo(2);
    expect(data[1].value).toBeCloseTo(3);
    expect(data[2].value).toBeCloseTo(4);
    expect(data[0].time).toBe(1_700_000_000 + 2 * 60);
  });
});

describe("computeEma", () => {
  it("returns empty when fewer candles than period", () => {
    expect(computeEma(candlesFromCloses([1, 2]), { period: 3 })).toEqual([]);
  });

  it("seeds with SMA then applies EMA", () => {
    const closes = [1, 2, 3, 4, 5];
    const data = computeEma(candlesFromCloses(closes), { period: 3 });
    expect(data).toHaveLength(3);
    // First value = SMA(1,2,3) = 2
    expect(data[0].value).toBeCloseTo(2);
    const k = 2 / (3 + 1);
    const second = 4 * k + 2 * (1 - k);
    expect(data[1].value).toBeCloseTo(second);
    const third = 5 * k + second * (1 - k);
    expect(data[2].value).toBeCloseTo(third);
  });
});

describe("buildOverlays / getIndicator", () => {
  it("resolves registered indicators", () => {
    expect(getIndicator("sma20")?.label).toBe("Simple moving average 20");
    expect(getIndicator("smc")?.label).toBe("Smart money concepts");
    expect(getIndicator("sessions")).toMatchObject({
      id: "sessions",
      label: "Trading sessions",
      color: "#94a3b8",
      kind: "sessions",
    });
    expect(getIndicator("missing")).toBeNull();
  });

  it("builds overlays only for active ids with enough data", () => {
    const candles = candlesFromCloses(Array.from({ length: 25 }, (_, i) => i + 1));
    const overlays = buildOverlays(candles, ["sma20", "ema20", "nope"]);
    expect(overlays.map((o) => o.id)).toEqual(["sma20", "ema20"]);
    expect(overlays[0].type).toBe("line");
    if (overlays[0].type === "line") {
      expect(overlays[0].data.length).toBeGreaterThan(0);
    }
  });

  it("does not build a sessions overlay", () => {
    const candles = candlesFromCloses(Array.from({ length: 25 }, (_, i) => i + 1));
    const overlays = buildOverlays(candles, ["sessions"]);
    expect(overlays.some((overlay) => overlay.id === "sessions")).toBe(false);
    expect(overlays).toEqual([]);
  });

  it("builds an smc overlay when the indicator is active", () => {
    const candles = candlesFromCloses(Array.from({ length: 110 }, () => 100));
    candles[0] = { ...candles[0], high: 101, low: 90, close: 100 };
    for (let i = 1; i <= 50; i += 1) {
      candles[i] = { ...candles[i], high: 101, low: 99.5, close: 100 };
    }
    candles[51] = { ...candles[51], high: 120, low: 99, close: 110 };
    for (let i = 52; i <= 101; i += 1) {
      candles[i] = { ...candles[i], high: 111, low: 109, close: 110 };
    }
    candles[102] = { ...candles[102], high: 125, low: 110, close: 122 };
    const overlays = buildOverlays(candles, ["smc"]);
    expect(overlays).toHaveLength(1);
    expect(overlays[0]?.type).toBe("smc");
    if (overlays[0]?.type === "smc") {
      expect(overlays[0].scene.segments.length).toBeGreaterThan(0);
    }
  });

});

describe("allowedIndicatorIds", () => {
  it("keeps every id when no gate is given", () => {
    const ids = ["sma20", "smc"];
    expect(allowedIndicatorIds(ids)).toBe(ids);
  });

  it("passes the catalog id with the instance suffix stripped", () => {
    const ids = ["rsi", "rsi::2", "macd"];
    expect(allowedIndicatorIds(ids, (catalogId) => catalogId !== "rsi")).toEqual(["macd"]);
  });

  it("returns the same array when the gate drops nothing", () => {
    const ids = ["ma", "smc"];
    expect(allowedIndicatorIds(ids, () => true)).toBe(ids);
  });

  it("returns an empty list for empty input", () => {
    expect(allowedIndicatorIds([], () => false)).toEqual([]);
  });
});

describe('external indicators', () => {
  const definition = {
    id: 'script:abc',
    label: 'My script',
    group: 'Scripts',
    color: '#2962FF',
    kind: 'study' as const,
    pane: 'price' as const,
    plots: [],
    fills: [],
    levels: [],
    inputs: [{ key: 'Length', label: 'Length', type: 'number' as const, defaultValue: 14 }],
    compute: () => {
      throw new Error('the host computes external studies')
    }
  }

  it('are found by instance id, listed in the catalog and skipped by buildOverlays', async () => {
    const core = await import('./indicators')
    let calls = 0
    const unsubscribe = core.subscribeExternalIndicators(() => (calls += 1))
    core.setExternalIndicators([definition])
    expect(calls).toBe(1)
    expect(core.getIndicator('script:abc::2')).toMatchObject({ label: 'My script', external: true })
    expect(core.catalogIndicators().map((entry) => entry.id)).toContain('script:abc')
    const candles = [{ time: 1, open: 1, high: 1, low: 1, close: 1 }]
    expect(core.buildOverlays(candles, ['script:abc'])).toEqual([])
    expect(core.mergeIndicatorSettings(core.getIndicator('script:abc')!, { Length: 20 })).toEqual({ Length: 20 })
    core.setExternalIndicators([])
    expect(core.getIndicator('script:abc')).toBeNull()
    unsubscribe()
    core.setExternalIndicators([])
    expect(calls).toBe(2)
  })
})

describe('coerceIndicatorInput: text, color and time inputs', async () => {
  const { coerceIndicatorInput } = await import('./indicators')
  it('keeps text, normalizes colors, rounds times', () => {
    expect(coerceIndicatorInput({ key: 't', label: 't', type: 'text', defaultValue: '' }, 'abc')).toBe('abc')
    expect(coerceIndicatorInput({ key: 't', label: 't', type: 'text', defaultValue: '' }, 3)).toBeUndefined()
    const color = { key: 'c', label: 'c', type: 'color', defaultValue: '#000000' } as const
    expect(coerceIndicatorInput(color, '#ff8800')).toBe('#FF8800')
    expect(coerceIndicatorInput(color, '#ff880080')).toBe('#FF880080')
    expect(coerceIndicatorInput(color, 'red')).toBeUndefined()
    const time = { key: 'd', label: 'd', type: 'time', defaultValue: 0 } as const
    expect(coerceIndicatorInput(time, 1700000000000.4)).toBe(1700000000000)
    expect(coerceIndicatorInput(time, '1700000000000')).toBe(1700000000000)
    expect(coerceIndicatorInput(time, '')).toBeUndefined()
  })
})
