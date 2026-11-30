import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { libBuild } from '../../config/libBuild'

export default defineConfig({
  ...libBuild(__dirname, [
    '@easy-candle/easychart-core',
    'lightweight-charts',
    'lucide-react',
    'react',
    'react-dom',
    'zustand'
  ]),
  plugins: [react()]
})
