# Changelog

All notable changes to `@easy-candle/easychart-core`, `@easy-candle/easychart-react` and the standalone bundle.
Versions follow [Semantic Versioning](https://semver.org): within a major version, changes are additive only.

## [Unreleased]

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
