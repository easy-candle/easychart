# Changelog

All notable changes to `@easy-candle/easychart-core`, `@easy-candle/easychart-react` and the standalone bundle.
Versions follow [Semantic Versioning](https://semver.org): within a major version, changes are additive only.

## [Unreleased]

## [1.7.0]

- `EasyChart` takes `layout.fontSize`, passed to the chart; pane legends scale with it.
- `EasyChart` takes `colors` and `crosshair`, which override the stored chart settings for that chart without saving them. New `chartAppearance` helpers.
- `EasyChart` takes `hidePriceValues`, which hides the price scales and the values in the OHLC legend (for example while viewers are asked where price goes next).
- The OHLC legend ends before the right price scale and wraps, instead of running over the scale at large font sizes.

## [1.6.0]

- Indicator inputs take `inline`: inputs with the same id (in one group) share a row in the settings dialog, at the place of the first, each with its label before its field. New `indicatorInputRows`.
- Pick on the chart: `time` and `number` inputs take `pick`, and the settings dialog shows a button on their row that hides the dialog until the user clicks in the price pane (a time and a price on one row take one click; the bar time is snapped, also past the last bar, and the price rounded to the chart's precision; Escape or Cancel keeps the old values). New store `chartInteraction` in `EasyChartStores` (optional there: `EasyChartProvider` makes one when it is missing; `createChartInteractionStore`, `useChartInteraction()`), with `pickPoint(prompt)` (a promise of the point, or null), `finishPick` and the settings dialog to show (`openSettings`, `claimSettings`, `closeSettings`), so a host can open an instance's settings itself. `EasyChart` answers picks and shows the prompt over the chart.
- Inputs take `confirm`: `confirmIndicatorInputs(stores, instanceId)` asks for them when an instance is added (one pick per inline row of pickable inputs, then the settings dialog for the others; cancelling a pick removes the instance). The indicator library and the legend's "add another" button call it; hosts that add instances themselves call it too. New `hasConfirmInputs`, `confirmPickSteps`, `pickPrompt` and `pickedSettings`.

- Study values at the cursor: `ActiveIndicatorsLegend` takes `showValues`, which writes each study's plot values on the bar under the crosshair (else the last bar) after its name, in the plot colors; candle plots give O, H, L and C. New `studyValuesAt` and `formatStudyValue` (`indicators/studyValues`) for hosts that show the values elsewhere (a data window), and `useStudyCursor()`, which gives the study overlays and the cursor's bar inside an `EasyChart` (legend, pane legend and children) and re-renders only when that bar changes. Plots and candle plots take `legendValue` and `dataWindowValue` (default true); candle plots take a `title`. An overlay may name another instance in `legendOf`, so a host that splits one study across panes shows both parts in one legend row.
- Value formats: plots, candle plots and overlays take `format` (`type` `price`, `percent` or `volume`, and `precision`), used on the price scale and in legends.
- Plots take `lastValueVisible` (a label with the last value on the price scale) and `priceLine` (a line across the pane at it).
- Overlays take `priceScale`: `right` (default), `left` (the chart shows its left scale while such a study is on it) or `none` (a hidden scale of the study's own).
- Overlays take `zOrder`: plot and fill ids, bottom first. Listed plots are drawn above the others in that order, and a listed fill is drawn at its place in it instead of under every plot.
- Fills take a vertical `gradient` (`topValue`, `bottomValue`, `topColor`, `bottomColor`), for the whole fill or per segment, and `breakAtGaps`, which stops the fill where either plot has no value instead of joining across. `alignBandBars` takes these as options; `BandFillPrimitive` takes a z-order (`bottom` or `normal`).

## [1.5.0]

- Study overlays gain `tables`: grids fixed to one of nine positions in the overlay's pane (`topLeft` … `bottomRight`), drawn above everything else in it. Cells have text (lines split on `\n`), text color, background, size, horizontal and vertical align, font, bold and italic, a `width` / `height` in percent of the pane (or fit to the text) and a `tooltip` shown on hover; `merges` join cells into one; the table has a background, a `frameColor` / `frameWidth` around it and a `borderColor` / `borderWidth` between cells. Tables are matched by `id`: a table that is the same object is not laid out again, and in a changed table only cells that are new objects are measured again; an update that changes nothing does not redraw. New `StudyTablePrimitive`, `layoutTable`, `measureTableCell`, `tableBorderStrips`, `tableSlotAt` and `validTableMerges`.
- Study overlays gain `candles`: candle or OHLC bar plots (`style: 'candle' | 'bar'`) with open, high, low and close per bar, up and down colors, wick and border colors per plot or per bar, above or below the host series (`layer`), in the price pane or the overlay's own pane. They widen the price scale, and a pane with candles only scales to them. Points are found by bar time; when the earlier points stay the same objects, an update indexes only the new or changed bars, so replay steps stay cheap. New `StudyCandlePrimitive`, `indexCandlePoints`, `candleBodyWidth` and `candlePlotsAnchorPrice`.
- The playground shows a stats table (with a merged title row) that moves through the nine positions and changes one cell at a time, and a pane of Heikin-Ashi candles or bars with a small table.

## [1.4.0]

- Study overlays gain drawings: `labels` (text in a bubble or next to a shape, at a price or above / below the bar, with size, colors, text align and a `tooltip` shown on hover), `lines` (two points, `extend` none / left / right / both, solid, dotted, dashed or arrow styles, width), `boxes` (border, background, `extend`, text with align, vertical align, wrap, size or `auto` fit), `lineFills` (the area between two lines, extended as they are) and `polylines` (straight or curved, open or closed, with a fill). Points are placed by `time` (between bars and past the last bar too) or by bar `index`. Each drawing sits above or below the candles (`layer`), in the price pane or the overlay's own pane; a pane with drawings only scales to them.
- Drawings are matched by `id` between updates: items that are the same objects as before are not prepared again, so a replay step that changes one label does not rebuild the others. New `StudyDrawingPrimitive`, `KeyedDrawingCache` (incremental add / update / delete by id), `drawingsPriceRange` and geometry helpers (`extendedSegment`, `clipSegment`, `boxRect`, `lineFillPolygon`, `curveSegments`, `wrapText`, `labelLayout`). `drawMarkerShape` is now exported from `studyMarkerPrimitive`.
- The playground shows study drawings, with buttons to move boxes under the candles and to change one label at a time.

## [1.3.0]

- Indicator inputs gain three types: `text` (a single line, or a text area with `multiline`), `color` (`#RRGGBB` or `#RRGGBBAA`, edited with the color and opacity picker) and `time` (UNIX milliseconds, edited as a date and a time in the chart time zone, with its UTC offset shown). `coerceIndicatorInput` and `mergeIndicatorSettings` validate them.
- Every input may have a `tooltip` (a hint on its row) and a `group`: inputs with the same group are listed under one heading in the settings dialog.

## [1.2.1]

- `EasyChart` takes a `paneLegend` prop, rendered at the top-left of each oscillator pane. `ActiveIndicatorsLegend` reads the new `useLegendPane()` there, so a study drawn in its own pane (RSI, MACD, a host script) shows its name, settings and remove buttons in that pane instead of the main chart's legend. Without `paneLegend` nothing changes.

## [1.2.0]

- `externalOverlays` prop on `EasyChart`: the host passes studies it computes itself (for example user scripts) and they draw like built-in indicators, on the price pane or in their own pane.
- Study overlays gain: gaps (a `NaN` value breaks the line), per-point colors on lines, columns and dots, `step` lines, `columns`, `circles` and `cross` plot kinds, a `precision` and a `label`, `markers` (shapes and text above, below or at a price; new `StudyMarkerPrimitive`), `backgrounds` (per-bar background bands; new `BackgroundPrimitive`) and `barColors` (candle colors; new `applyBarColors`).
- Line gaps really break the line: lightweight-charts joins lines across whitespace, so the segment that would bridge a gap is now hidden (`gapAwareRows`). This also removes the joining segments of two-color trend lines such as SuperTrend.
- `setExternalIndicators` registers host-computed studies so they are listed, configured and styled like built-in ones; `useExternalIndicators` re-renders the library, legend and style dialog when they change. `ActiveIndicatorsLegend` takes `statusByInstance` for error or lock badges.
- The indicators button takes optional `label`, `icon` and `divider` props.
- The time axis is labelled in the chart time zone (it always showed UTC).
- The chart stays drawn when study bar colors change, including in append mode, and the time scale is rebuilt when removing overlays leaves it empty (Lightweight Charts 5.2).

## [1.1.1]

- Fib retracement levels now follow TradingView and MetaTrader: ratio 0 sits on the second point and 1 on the first, so 0.618 is a 61.8% pullback from where the move ended. Earlier versions had 0.236/0.382/0.618 mirrored. Saved fibs keep their points; their inner levels redraw at the corrected prices. `fibPriceAtLevel` and `drawingValues` change to match.
- Rectangle corners resize from the opposite corner, which stays fixed. Dragging past an edge flips the box instead of collapsing it. New `rectOppositeCorner` helper.
- Horizontal and vertical lines and position target/stop lines need a 4px drag before they move, so a click no longer magnet-snaps them to a nearby candle.
- Trend line, fib and rectangle can be placed by click, then click, as well as by press-drag-release.
- Fib and position zone fills keep an `rgba(...)` color's transparency instead of painting it solid.
- Drawing toolbar grouped like TradingView's: Lines, Fibonacci, Shapes, Positions and Volume profile. Each group button shows its last picked tool, and a corner arrow opens the group's menu. New `DRAWING_TOOL_GROUPS`, `drawingToolGroupOf` and `shownGroupTool` exports, and redrawn tool icons.

## [1.1.0]

- Volume profile drawing tools, like TradingView's: **Fixed Range** (`vpfixed`, two points) and **Anchored** (`vpanchored`, one anchor running to the latest bar). Each shows a histogram of up/down, total or delta volume by price, the POC, and the value area (VAH/VAL), with per-drawing settings: rows or ticks per row, value area %, width, left/right placement, colors and an extended POC.
- `@easy-candle/easychart-core`: `computeVolumeProfile`, `volumeProfileSourceBars` (lower-timeframe bars and a replay playhead, with no lookahead), `sanitizeVolumeProfileSettings` and `DEFAULT_VOLUME_PROFILE_SETTINGS`. Drawings serialize, move and remap with the other tools.
- `@easy-candle/easychart-react`: `VolumeProfileShape`; a `volumeProfileSource` prop on `DrawingLayer` so a host can supply 1m bars; store actions `addAnchoredVolumeProfile`, `updateVolumeProfileAnchor` and `updateVolumeProfileSettings`; persisted volume profile defaults; `useChartDataVersion()` so layers redraw on new candles.
- UI: toolbar buttons for both tools, a Volume profile section in the drawing settings dialog (`VolumeProfileSettingsEditor`), and a background color in the style widget for the fixed range.

## [1.0.1]

- Drawing tools no longer drop the next click after a drag. A cancelled click was leaving the placement guard set.

## [1.0.0]

First public release, under the MIT license, published to npmjs.com.

- Removed the license key check: the `licenseKey` and `appId` props, `verifyLicense`, and the unlicensed overlay. The chart works on any host without a key.

## [1.0.0-beta.1]

First version, extracted from the Easy Candle desktop app. Published privately to GitHub Packages.

- `@easy-candle/easychart-core`: candles, timeframes, price precision, indicators and studies, drawing geometry and values, SMC, timezones, palettes, replay engine, offline license check.
- `@easy-candle/easychart-react`: `<EasyChart>` with per-instance stores and a storage adapter, `DrawingLayer`, layer coordinates, optional UI (`@easy-candle/easychart-react/ui`), and the ref API (indicators, drawings, coords, save/load, events, replay).
- Canvas-drawn watermark (included in screenshots) and a license overlay for unlicensed hosts.
- Standalone `easychart.min.js` exposing `window.EasyChart.mount(element, options)`.
