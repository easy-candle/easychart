import { defineConfig } from 'vite'
import { libBuild } from '../../config/libBuild'

export default defineConfig(libBuild(__dirname, ['lightweight-charts', 'trading-signals']))
