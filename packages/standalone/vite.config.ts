import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

/** Script-tag bundle: React, lightweight-charts and EasyChart inlined, exposed as `window.EasyChart`. */
export default defineConfig({
  plugins: [react()],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production')
  },
  resolve: {
    alias: {
      '@easy-candle/easychart-core': resolve(__dirname, '../core/src'),
      '@easy-candle/easychart-react': resolve(__dirname, '../react/src')
    }
  },
  server: {
    port: 5181
  },
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: false,
    minify: 'esbuild',
    target: 'es2020',
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      name: 'EasyChart',
      formats: ['iife'],
      fileName: () => 'easychart.min.js'
    }
  }
})
