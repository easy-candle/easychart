import pkg from '../package.json'

export { mount, type ChartOptions, type EasyChartInstance, type MountOptions } from './mount'
export { REPLAY_SPEEDS } from '@easy-candle/easychart-core/replayEngine'

export const version: string = pkg.version
