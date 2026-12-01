import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@easy-candle/easychart-core': resolve(__dirname, '../../packages/core/src'),
      '@easy-candle/easychart-react': resolve(__dirname, '../../packages/react/src')
    }
  },
  server: {
    port: 5180
  }
})
