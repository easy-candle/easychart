import type { TickMarkType, Time } from 'lightweight-charts'
import { tickMarkLabel, unixSecondsFromChartTime } from '@easy-candle/easychart-core/chartTimezone'

/**
 * Time axis labels in the chart's time zone. Lightweight Charts reads this from the `timeScale`
 * options only: under `localization` it is ignored and the axis shows UTC.
 */
export function chartTickMarkFormatter(timezone: string): (time: Time, tickMarkType: TickMarkType) => string {
  return (time, tickMarkType) => {
    const seconds = unixSecondsFromChartTime(time)
    if (seconds == null) return ''
    return tickMarkLabel(seconds, tickMarkType, timezone)
  }
}
