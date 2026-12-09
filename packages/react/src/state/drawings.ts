import { createStore, type StoreApi } from 'zustand/vanilla'
import {
  cloneDrawing,
  drawingToolType,
  isDrawTool,
  isPositionDrawing,
  isPositionTool,
  isTwoPointTool,
  isValidPositionLevel,
  POSITION_SPAN_DEFAULT,
  POSITION_SPAN_MAX,
  POSITION_SPAN_MIN,
  translateDrawing,
  updateFibChannelHandle,
  updateRectHandle,
  updateTwoPointEndpoint,
  type Drawing,
  type DrawingStyle,
  type DrawingToolType,
  type DrawTool,
  type Endpoint,
  type FibChannelHandle,
  type FibLevelConfig,
  type PositionDrawing,
  type PositionLevel,
  type RectHandle,
  type TrendPoint
} from '@easy-candle/easychart-core/chart/drawingGeometry'
import { parseDrawing } from '@easy-candle/easychart-core/chart/drawingSerialize'
import {
  DEFAULT_VOLUME_PROFILE_SETTINGS,
  sanitizeVolumeProfileSettings,
  type VolumeProfileSettings
} from '@easy-candle/easychart-core/chart/volumeProfile'

export type DrawingsState = {
  drawTool: DrawTool
  drawings: Drawing[]
  /** First-click anchor for two-point tools (trendline, fib, rect) and fib channel. */
  pendingTrend: TrendPoint | null
  /** Second-click anchor while placing a fib channel (P1–P2 base). */
  pendingTrendEnd: TrendPoint | null
  /** Drawing selected with the Select tool — target for the Delete shortcut. */
  selectedDrawingId: string | null
}

export type DrawingsActions = {
  setDrawTool: (tool: DrawTool) => void
  addHorizontalLine: (price: number) => void
  updateHorizontalLine: (id: string, price: number) => void
  addVerticalLine: (time: number) => void
  updateVerticalLine: (id: string, time: number) => void
  addTwoPoint: (point: TrendPoint) => void
  updateTwoPointEndpoint: (id: string, end: Endpoint, point: TrendPoint) => void
  addFibChannelPoint: (point: TrendPoint) => void
  updateFibChannelHandle: (id: string, handle: FibChannelHandle, point: TrendPoint) => void
  updateRectHandle: (id: string, handle: RectHandle, point: TrendPoint) => void
  /** Place an anchored volume profile at `point` (the Anchored VP tool). */
  addAnchoredVolumeProfile: (point: TrendPoint) => void
  /** Move an anchored volume profile's anchor. */
  updateVolumeProfileAnchor: (id: string, point: TrendPoint) => void
  /** Patch a volume profile drawing's inputs. */
  updateVolumeProfileSettings: (id: string, patch: Partial<VolumeProfileSettings>) => void
  addPosition: (point: TrendPoint, levels?: { target: number | null; stop: number | null }) => void
  updatePositionLevel: (id: string, level: PositionLevel, price: number) => void
  clearPositionLevel: (id: string, level: PositionLevel) => void
  updatePositionEntry: (id: string, price: number) => void
  updatePositionSpan: (id: string, span: number) => void
  cloneDrawing: (id: string) => string | null
  moveDrawing: (id: string, origin: Drawing, dTime: number, dPrice: number) => void
  replaceDrawing: (next: Drawing) => void
  updateDrawingStyle: (id: string, patch: Partial<DrawingStyle>) => void
  updateDrawingLevels: (id: string, levels: FibLevelConfig[]) => void
  selectDrawing: (id: string | null) => void
  deleteDrawing: (id: string) => void
  clearDrawings: () => void
  /**
   * Add a complete drawing without changing the tool or selection. Missing style and fib
   * levels get the tool defaults; a missing or taken id gets a fresh one.
   * Returns the id, or null when locked or the drawing is invalid.
   */
  insertDrawing: (drawing: DrawingInput) => string | null
  /** Replace every drawing (e.g. when loading a layout). Invalid entries are dropped. */
  setDrawings: (drawings: readonly unknown[]) => void
}

/** A drawing whose id is optional. */
export type DrawingInput = Drawing extends infer D
  ? D extends Drawing
    ? Omit<D, 'id'> & { id?: string }
    : never
  : never

export type DrawingsSlice = DrawingsState & DrawingsActions

export type DrawingsStore = StoreApi<DrawingsSlice>

export type DrawingsSliceOptions = {
  /** Style for a new drawing of `tool`. Must return a fresh object. */
  defaultStyle: (tool: DrawingToolType) => DrawingStyle
  /** Level set for a new fib / fib channel. Must return a fresh array. */
  defaultFibLevels: () => FibLevelConfig[]
  /** Inputs for a new volume profile. Must return a fresh object. Defaults to the built-in set. */
  defaultVolumeProfile?: () => VolumeProfileSettings
  /** When true, edits are ignored (e.g. a finished replay). Selection still works. */
  isLocked?: () => boolean
  /** Id for a new drawing. Defaults to `d-1`, `d-2`, … per slice. */
  nextId?: () => string
}

type SliceSet = (
  partial: Partial<DrawingsState> | ((state: DrawingsSlice) => Partial<DrawingsState>)
) => void

export function emptyDrawingsState(): DrawingsState {
  return {
    drawTool: 'select',
    drawings: [],
    pendingTrend: null,
    pendingTrendEnd: null,
    selectedDrawingId: null
  }
}

function isPoint(point: TrendPoint | null | undefined): point is TrendPoint {
  return !!point && Number.isFinite(point.time) && Number.isFinite(point.price)
}

/**
 * Drawing state and actions as a zustand slice. Spread it into a larger store
 * (a host app that owns other state) or use `createDrawingsStore` for a standalone one.
 */
export function createDrawingsSlice(
  set: SliceSet,
  get: () => DrawingsSlice,
  options: DrawingsSliceOptions
): DrawingsSlice {
  const { defaultStyle, defaultFibLevels } = options
  const defaultVolumeProfile =
    options.defaultVolumeProfile ?? ((): VolumeProfileSettings => ({ ...DEFAULT_VOLUME_PROFILE_SETTINGS }))
  const isLocked = options.isLocked ?? (() => false)
  let seq = 0
  const generateId = options.nextId ?? (() => `d-${(seq += 1)}`)
  // Loaded layouts can already hold ids the generator would produce next.
  const nextId = (): string => {
    const taken = new Set(get().drawings.map((drawing) => drawing.id))
    let id = generateId()
    while (taken.has(id)) id = generateId()
    return id
  }

  const mapDrawings = (fn: (drawing: Drawing) => Drawing): void => {
    set((s) => ({ drawings: s.drawings.map(fn) }))
  }

  return {
    ...emptyDrawingsState(),

    setDrawTool(tool) {
      if (!isDrawTool(tool)) return
      set({ drawTool: tool, pendingTrend: null, pendingTrendEnd: null })
    },

    addHorizontalLine(price) {
      if (isLocked()) return
      if (!Number.isFinite(price)) return
      const id = nextId()
      set((s) => ({
        drawTool: 'select',
        drawings: [...s.drawings, { id, type: 'hline', price, style: defaultStyle('hline') }],
        selectedDrawingId: id
      }))
    },

    updateHorizontalLine(id, price) {
      if (isLocked()) return
      if (!id || !Number.isFinite(price)) return
      mapDrawings((d) => (d.type === 'hline' && d.id === id ? { ...d, price } : d))
    },

    addVerticalLine(time) {
      if (isLocked()) return
      if (!Number.isFinite(time)) return
      const id = nextId()
      set((s) => ({
        drawTool: 'select',
        drawings: [...s.drawings, { id, type: 'vline', time, style: defaultStyle('vline') }],
        selectedDrawingId: id
      }))
    },

    updateVerticalLine(id, time) {
      if (isLocked()) return
      if (!id || !Number.isFinite(time)) return
      mapDrawings((d) => (d.type === 'vline' && d.id === id ? { ...d, time } : d))
    },

    addTwoPoint(point) {
      if (isLocked()) return
      if (!isPoint(point)) return
      const tool = get().drawTool
      if (!isTwoPointTool(tool)) return

      const pending = get().pendingTrend
      if (!pending) {
        set({ pendingTrend: point, pendingTrendEnd: null })
        return
      }

      const id = nextId()
      set((s) => ({
        pendingTrend: null,
        pendingTrendEnd: null,
        drawTool: 'select',
        drawings: [
          ...s.drawings,
          {
            id,
            type: tool,
            t1: pending.time,
            p1: pending.price,
            t2: point.time,
            p2: point.price,
            style: defaultStyle(tool),
            levels: tool === 'fib' ? defaultFibLevels() : undefined,
            vp: tool === 'vpfixed' ? defaultVolumeProfile() : undefined
          }
        ],
        selectedDrawingId: id
      }))
    },

    updateTwoPointEndpoint(id, end, point) {
      if (isLocked()) return
      if (!id || !isPoint(point)) return
      mapDrawings((d) => {
        if ((d.type !== 'trendline' && d.type !== 'fib' && d.type !== 'vpfixed') || d.id !== id) return d
        return updateTwoPointEndpoint(d, end, point)
      })
    },

    addFibChannelPoint(point) {
      if (isLocked()) return
      if (!isPoint(point)) return
      if (get().drawTool !== 'fibchannel') return

      const pending = get().pendingTrend
      if (!pending) {
        set({ pendingTrend: point, pendingTrendEnd: null })
        return
      }
      const pendingEnd = get().pendingTrendEnd
      if (!pendingEnd) {
        set({ pendingTrendEnd: point })
        return
      }

      const id = nextId()
      set((s) => ({
        pendingTrend: null,
        pendingTrendEnd: null,
        drawTool: 'select',
        drawings: [
          ...s.drawings,
          {
            id,
            type: 'fibchannel' as const,
            t1: pending.time,
            p1: pending.price,
            t2: pendingEnd.time,
            p2: pendingEnd.price,
            t3: point.time,
            p3: point.price,
            style: defaultStyle('fibchannel'),
            levels: defaultFibLevels()
          }
        ],
        selectedDrawingId: id
      }))
    },

    updateFibChannelHandle(id, handle, point) {
      if (isLocked()) return
      if (!id || !isPoint(point)) return
      mapDrawings((d) =>
        d.type === 'fibchannel' && d.id === id ? updateFibChannelHandle(d, handle, point) : d
      )
    },

    updateRectHandle(id, handle, point) {
      if (isLocked()) return
      if (!id || !isPoint(point)) return
      mapDrawings((d) => (d.type === 'rect' && d.id === id ? updateRectHandle(d, handle, point) : d))
    },

    addAnchoredVolumeProfile(point) {
      if (isLocked()) return
      if (get().drawTool !== 'vpanchored') return
      if (!isPoint(point)) return
      const id = nextId()
      set((s) => ({
        drawTool: 'select',
        drawings: [
          ...s.drawings,
          {
            id,
            type: 'vpanchored',
            t: point.time,
            price: point.price,
            style: defaultStyle('vpanchored'),
            vp: defaultVolumeProfile()
          }
        ],
        selectedDrawingId: id
      }))
    },

    updateVolumeProfileAnchor(id, point) {
      if (isLocked()) return
      if (!id || !isPoint(point)) return
      mapDrawings((d) =>
        d.type === 'vpanchored' && d.id === id ? { ...d, t: point.time, price: point.price } : d
      )
    },

    updateVolumeProfileSettings(id, patch) {
      if (isLocked()) return
      if (!id || !patch) return
      mapDrawings((d) => {
        if ((d.type !== 'vpfixed' && d.type !== 'vpanchored') || d.id !== id) return d
        const base = d.vp ?? defaultVolumeProfile()
        return { ...d, vp: sanitizeVolumeProfileSettings({ ...base, ...patch }, base) }
      })
    },

    addPosition(point, levels) {
      if (isLocked()) return
      const tool = get().drawTool
      if (!isPositionTool(tool)) return
      if (!isPoint(point)) return
      const id = nextId()
      let target = levels?.target ?? null
      let stop = levels?.stop ?? null
      if (target != null && !isValidPositionLevel(tool, 'target', point.price, target)) {
        target = null
      }
      if (stop != null && !isValidPositionLevel(tool, 'stop', point.price, stop)) {
        stop = null
      }
      set((s) => ({
        drawTool: 'select',
        drawings: [
          ...s.drawings,
          {
            id,
            type: tool,
            t: point.time,
            entry: point.price,
            target,
            stop,
            span: POSITION_SPAN_DEFAULT,
            style: defaultStyle(tool)
          } satisfies PositionDrawing
        ],
        selectedDrawingId: id
      }))
    },

    updatePositionLevel(id, level, price) {
      if (isLocked()) return
      if (!id || !Number.isFinite(price)) return
      mapDrawings((d) => {
        if (!isPositionDrawing(d) || d.id !== id) return d
        if (!isValidPositionLevel(d.type, level, d.entry, price)) return d
        return level === 'target' ? { ...d, target: price } : { ...d, stop: price }
      })
    },

    clearPositionLevel(id, level) {
      if (isLocked()) return
      if (!id) return
      mapDrawings((d) => {
        if (!isPositionDrawing(d) || d.id !== id) return d
        return level === 'target' ? { ...d, target: null } : { ...d, stop: null }
      })
    },

    updatePositionEntry(id, price) {
      if (isLocked()) return
      if (!id || !Number.isFinite(price)) return
      mapDrawings((d) => (isPositionDrawing(d) && d.id === id ? { ...d, entry: price } : d))
    },

    updatePositionSpan(id, span) {
      if (isLocked()) return
      if (!id || !Number.isFinite(span)) return
      const clamped = Math.max(POSITION_SPAN_MIN, Math.min(POSITION_SPAN_MAX, Math.round(span)))
      mapDrawings((d) => (isPositionDrawing(d) && d.id === id ? { ...d, span: clamped } : d))
    },

    cloneDrawing(id) {
      if (isLocked()) return null
      if (!id) return null
      const source = get().drawings.find((d) => d.id === id)
      if (!source) return null
      const copy = cloneDrawing(source, nextId())
      set((s) => ({
        drawings: [...s.drawings, copy],
        selectedDrawingId: copy.id
      }))
      return copy.id
    },

    moveDrawing(id, origin, dTime, dPrice) {
      if (isLocked()) return
      if (!id || origin.id !== id) return
      if (!Number.isFinite(dTime) || !Number.isFinite(dPrice)) return
      const next = translateDrawing(origin, dTime, dPrice)
      mapDrawings((d) => (d.id === id ? next : d))
    },

    replaceDrawing(next) {
      if (isLocked()) return
      if (!next?.id) return
      mapDrawings((d) => (d.id === next.id ? next : d))
    },

    updateDrawingStyle(id, patch) {
      if (isLocked()) return
      if (!id || !patch) return
      mapDrawings((d) => {
        if (d.id !== id) return d
        const base = d.style ?? defaultStyle(drawingToolType(d))
        return { ...d, style: { ...base, ...patch } }
      })
    },

    updateDrawingLevels(id, levels) {
      if (isLocked()) return
      if (!id || !Array.isArray(levels)) return
      mapDrawings((d) =>
        (d.type === 'fib' || d.type === 'fibchannel') && d.id === id
          ? { ...d, levels: levels.map((l) => ({ ...l })) }
          : d
      )
    },

    clearDrawings() {
      set({ drawings: [], pendingTrend: null, pendingTrendEnd: null, selectedDrawingId: null })
    },

    selectDrawing(id) {
      set({ selectedDrawingId: id })
    },

    deleteDrawing(id) {
      if (isLocked()) return
      if (!id) return
      set((s) => ({
        drawings: s.drawings.filter((drawing) => drawing.id !== id),
        selectedDrawingId: s.selectedDrawingId === id ? null : s.selectedDrawingId
      }))
    },

    insertDrawing(input) {
      if (isLocked()) return null
      const taken = input?.id != null && get().drawings.some((d) => d.id === input.id)
      const id = input?.id && !taken ? input.id : nextId()
      const parsed = parseDrawing({ ...input, id })
      if (!parsed) return null
      const tool = drawingToolType(parsed)
      const drawing: Drawing = { ...parsed, style: parsed.style ?? defaultStyle(tool) }
      if ((drawing.type === 'fib' || drawing.type === 'fibchannel') && !drawing.levels) {
        drawing.levels = defaultFibLevels()
      }
      if ((drawing.type === 'vpfixed' || drawing.type === 'vpanchored') && !drawing.vp) {
        drawing.vp = defaultVolumeProfile()
      }
      set((s) => ({ drawings: [...s.drawings, drawing] }))
      return id
    },

    setDrawings(list) {
      const seen = new Set<string>()
      const drawings: Drawing[] = []
      for (const item of Array.isArray(list) ? list : []) {
        const drawing = parseDrawing(item)
        if (!drawing || seen.has(drawing.id)) continue
        seen.add(drawing.id)
        drawings.push(drawing)
      }
      set({ drawings, pendingTrend: null, pendingTrendEnd: null, selectedDrawingId: null })
    }
  }
}

/** A standalone drawings store for one chart. */
export function createDrawingsStore(options: DrawingsSliceOptions): DrawingsStore {
  return createStore<DrawingsSlice>((set, get) => createDrawingsSlice(set, get, options))
}
