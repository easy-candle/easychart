import type { ChartTheme } from '@easy-candle/easychart-core/palettes'

const WORDMARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 220" role="img" aria-labelledby="title desc">
  <title id="title">EasyCandle wordmark</title>
  <desc id="desc">EasyCandle wordmark in white and orange.</desc>
  <text x="20" y="150"
        font-family="Inter, Segoe UI, Arial, sans-serif"
        font-size="128"
        font-weight="500"
        letter-spacing="-5">
    <tspan fill="#F7F7F5">Easy</tspan><tspan fill="#F39A16">Candle</tspan>
  </text>
</svg>`

const DARK_EASY_FILL = '#F7F7F5'
const LIGHT_EASY_FILL = '#18181B'
const EASY_TSPAN = /(<tspan fill=")#[A-Fa-f0-9]{6}(">Easy<\/tspan>)/

/** Wordmark SVG with Easy recolored so it stays visible on the chart background. */
export function themedWordmarkUrl(theme: ChartTheme): string {
  const fill = theme === 'light' ? LIGHT_EASY_FILL : DARK_EASY_FILL
  const svg = WORDMARK_SVG.replace(EASY_TSPAN, `$1${fill}$2`)
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
