# EasyChart

Candlestick charts with indicators, drawings and bar replay, built on [Lightweight Charts](https://github.com/tradingview/lightweight-charts).

| Package | Use it for |
| --- | --- |
| [`@easy-candle/easychart-react`](packages/react) | The `<EasyChart>` React component and its ref API |
| [`@easy-candle/easychart-core`](packages/core) | Framework-free chart math: candles, timeframes, indicators, drawing geometry, replay engine |
| `easychart.min.js` | Script-tag bundle with React inlined: `EasyChart.mount(element, options)` |

## React

```bash
yarn add @easy-candle/easychart-react lightweight-charts react react-dom
```

```tsx
import { DrawingLayer, EasyChart } from '@easy-candle/easychart-react'

<div style={{ position: 'relative', height: 500 }}>
  <EasyChart candles={candles} symbol="BTCUSDT" timeframe="1h" theme="dark">
    <DrawingLayer />
  </EasyChart>
</div>
```

`candles` is an array of `{ time, open, high, low, close, volume? }` with `time` in UTC seconds.

## Script tag

```html
<div id="chart" style="height: 500px"></div>
<script src="easychart.min.js"></script>
<script>
  const chart = EasyChart.mount('#chart', { candles, symbol: 'BTCUSDT', timeframe: '1h' })
  chart.indicators.add('rsi')
</script>
```

## Development

```bash
yarn install
yarn dev        # playground on http://localhost:5180
yarn test
yarn build
```

Releases: `yarn release:version X.Y.Z`, add a `## [X.Y.Z]` section to `CHANGELOG.md`, commit, then push tag `vX.Y.Z`.

## License

[MIT](LICENSE)
