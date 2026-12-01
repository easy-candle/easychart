# @easy-candle/easychart-react

React candlestick chart with indicators, drawings and bar replay, built on [Lightweight Charts](https://github.com/tradingview/lightweight-charts).

```bash
yarn add @easy-candle/easychart-react lightweight-charts react react-dom
```

```tsx
import { useRef } from 'react'
import { DrawingLayer, EasyChart, type EasyChartHandle } from '@easy-candle/easychart-react'

export function Chart({ candles }) {
  const chart = useRef<EasyChartHandle>(null)
  return (
    <div style={{ position: 'relative', height: 500 }}>
      <EasyChart ref={chart} candles={candles} symbol="BTCUSDT" timeframe="1h" theme="dark">
        <DrawingLayer />
      </EasyChart>
    </div>
  )
}
```

`candles` is an array of `{ time, open, high, low, close, volume? }` with `time` in UTC seconds.

The ref exposes `indicators`, `drawings`, `replay`, `coords`, `save()`, `load()` and `on(event, listener)`.
Wrap several charts in `<EasyChartProvider storage={localStorageAdapter('my-app:')}>` to share and persist their settings.

Optional toolbar and dialog components live in `@easy-candle/easychart-react/ui` and need `lucide-react`.

## License

[MIT](https://github.com/easy-candle/easychart/blob/main/LICENSE)
