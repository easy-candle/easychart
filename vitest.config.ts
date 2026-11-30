import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@easy-candle/easychart-core': resolve(__dirname, 'packages/core/src'),
      '@easy-candle/easychart-react': resolve(__dirname, 'packages/react/src')
    }
  },
  test: {
    environment: 'node',
    include: ['packages/*/src/**/*.test.{ts,tsx}']
  }
})
